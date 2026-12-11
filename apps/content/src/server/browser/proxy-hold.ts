import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm"

import { aOrAn, proxyKindWords } from "@/lib/browser/wording"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { promoAccounts } from "@/server/social/schema"

import { recordProfileEvent } from "./events"
import { promoProfiles, promoProxies } from "./schema"

/**
 * What a Bad proxy does to the accounts going out through it
 * (`workspace/docs/browser/proxy-quality.md`): their jobs wait (part 33) until
 * a person presses Release or the grade gets better, and Replace it moves
 * every profile on it to a Good spare (parts 40 and 41).
 *
 * Kept apart from `./proxy-quality`, which reaches outside services, so the
 * job runner can ask without loading any of that.
 */

/** A proxy holds its accounts' jobs while it is Bad and not released since it turned Bad. */
export const holdsJobs = sql`(${promoProxies.grade} = 'bad' and (${promoProxies.releasedAt} is null or ${promoProxies.releasedAt} < ${promoProxies.badSince}))`

/**
 * The proxy an account goes out through, in a query that joins its profile and
 * its phone: the profile's proxy, or its phone's when the phone is on Wi-Fi.
 */
export const proxyThrough = sql<string | null>`coalesce(${promoProfiles.proxyId}, case when ${promoPhones.connection} = 'wifi' then ${promoPhones.proxyId} end)`

/** The proxy holding this account's jobs, or null. Through its profile, or its Wi-Fi phone. */
export async function heldBy(
  account: { profileId: string | null; phoneId: string | null },
  db: CustomShellDb = defaultDb
): Promise<{ id: string; name: string } | null> {
  const ids: string[] = []
  if (account.profileId) {
    const [profile] = await db.select({ proxyId: promoProfiles.proxyId }).from(promoProfiles).where(eq(promoProfiles.id, account.profileId)).limit(1)
    if (profile?.proxyId) ids.push(profile.proxyId)
  }
  if (account.phoneId) {
    const [phone] = await db
      .select({ proxyId: promoPhones.proxyId, connection: promoPhones.connection })
      .from(promoPhones)
      .where(eq(promoPhones.id, account.phoneId))
      .limit(1)
    if (phone?.proxyId && phone.connection === "wifi") ids.push(phone.proxyId)
  }
  if (!ids.length) return null
  const [held] = await db
    .select({ id: promoProxies.id, label: promoProxies.label, host: promoProxies.host })
    .from(promoProxies)
    .where(and(inArray(promoProxies.id, ids), holdsJobs))
    .limit(1)
  return held ? { id: held.id, name: held.label || held.host } : null
}

/** Release: the proxy's accounts run again while it stays Bad, until it next turns Bad. */
export async function releaseProxy(userId: string, proxyId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const rows = await db
    .update(promoProxies)
    .set({ releasedAt: now })
    .where(and(eq(promoProxies.id, proxyId), eq(promoProxies.userId, userId)))
    .returning({ id: promoProxies.id })
  if (!rows.length) throw new Error("That proxy does not exist.")
}

/** Bad proxies still carrying accounts, for Waiting on you (parts 33 and 34). */
export async function badProxiesWithAccounts(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<Array<{ id: string; name: string; reasons: string[]; accounts: number; holding: boolean }>> {
  const through = proxyThrough
  const counts = await db
    .select({ proxyId: through, count: sql<number>`count(*)::int` })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .where(and(eq(promoAccounts.userId, userId), isNull(promoAccounts.retiredAt)))
    .groupBy(through)
  const carrying = new Map(counts.filter((row) => row.proxyId).map((row) => [row.proxyId as string, row.count]))
  if (!carrying.size) return []
  const rows = await db
    .select({
      id: promoProxies.id,
      label: promoProxies.label,
      host: promoProxies.host,
      reasons: promoProxies.gradeReasons,
      holding: sql<boolean>`${holdsJobs}`,
    })
    .from(promoProxies)
    .where(and(eq(promoProxies.userId, userId), eq(promoProxies.grade, "bad"), inArray(promoProxies.id, [...carrying.keys()])))
  return rows.map((row) => ({
    id: row.id,
    name: row.label || row.host,
    reasons: row.reasons,
    accounts: carrying.get(row.id) ?? 0,
    holding: row.holding,
  }))
}

export type ReplaceOutcome = { proxy: string; moved: Array<{ profile: string; to: string }>; gap: string | null }

/**
 * Replace it (part 40): every profile on the proxy moves to a Good proxy
 * nobody uses, of the same kind and, when it has one, the same country. One
 * spare per profile, so two profiles never end up sharing. A profile with no
 * spare left stays, and the outcome says so. An open browser picks the new
 * proxy up the next time it starts, as any proxy change does.
 */
export async function replaceProxy(
  userId: string,
  proxyId: string,
  db: CustomShellDb = defaultDb,
  taken: Set<string> = new Set()
): Promise<ReplaceOutcome> {
  const [proxy] = await db
    .select()
    .from(promoProxies)
    .where(and(eq(promoProxies.id, proxyId), eq(promoProxies.userId, userId)))
    .limit(1)
  if (!proxy) throw new Error("That proxy does not exist.")
  const name = proxy.label || proxy.host
  const profiles = await db
    .select({ id: promoProfiles.id, name: promoProfiles.name })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.userId, userId), eq(promoProfiles.proxyId, proxyId)))
  if (!profiles.length) return { proxy: name, moved: [], gap: "No profile goes out through it." }

  const spares = await spareProxies(userId, db)
  const fitting = spares
    .filter((spare) => spare.id !== proxyId && !taken.has(spare.id) && spare.kind === proxy.kind)
    .sort((a, b) => Number(b.country === proxy.country) - Number(a.country === proxy.country))
  const moved: ReplaceOutcome["moved"] = []
  for (const profile of profiles) {
    const spare = fitting.shift()
    if (!spare) break
    taken.add(spare.id)
    await db.update(promoProfiles).set({ proxyId: spare.id, updatedAt: new Date() }).where(eq(promoProfiles.id, profile.id))
    await recordProfileEvent(userId, profile.id, "proxy_changed", `${name} to ${spare.name} (Replace it)`, db)
    moved.push({ profile: profile.name, to: spare.name })
  }
  const left = profiles.length - moved.length
  const kind = proxyKindWords(proxy.kind)
  const wanted = proxy.country ? `${proxy.country} ${kind}` : kind
  return {
    proxy: name,
    moved,
    gap: left
      ? `No Good ${kind} proxy nobody uses was left for ${left} ${left === 1 ? "profile" : "profiles"}. Add ${aOrAn(wanted)} proxy, then press Replace it again.`
      : null,
  }
}

/** Replace every Bad proxy (part 41), each with spares the others have not taken. */
export async function replaceEveryBad(userId: string, db: CustomShellDb = defaultDb): Promise<ReplaceOutcome[]> {
  const bad = await db
    .select({ id: promoProxies.id })
    .from(promoProxies)
    .where(and(eq(promoProxies.userId, userId), eq(promoProxies.grade, "bad")))
  const taken = new Set<string>()
  const outcomes: ReplaceOutcome[] = []
  for (const row of bad) outcomes.push(await replaceProxy(userId, row.id, db, taken))
  return outcomes.filter((outcome) => outcome.moved.length || outcome.gap !== "No profile goes out through it.")
}

/**
 * Good proxies nobody uses: on no profile and no phone, and not past their
 * renewal day. Good means the last test answered.
 */
export async function spareProxies(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<Array<{ id: string; name: string; kind: string; country: string }>> {
  const usedByProfiles = db.select({ id: promoProfiles.proxyId }).from(promoProfiles).where(sql`${promoProfiles.proxyId} is not null`)
  const usedByPhones = db.select({ id: promoPhones.proxyId }).from(promoPhones).where(sql`${promoPhones.proxyId} is not null`)
  const today = new Date().toISOString().slice(0, 10)
  const rows = await db
    .select({ id: promoProxies.id, label: promoProxies.label, host: promoProxies.host, kind: promoProxies.kind, country: promoProxies.country })
    .from(promoProxies)
    .where(
      and(
        eq(promoProxies.userId, userId),
        eq(promoProxies.grade, "good"),
        sql`${promoProxies.id} not in (${usedByProfiles})`,
        sql`${promoProxies.id} not in (${usedByPhones})`,
        or(isNull(promoProxies.renewsOn), gt(promoProxies.renewsOn, today))
      )
    )
  return rows.map((row) => ({ id: row.id, name: row.label || row.host, kind: row.kind, country: row.country }))
}

/** The proxy an account would go out through on this profile or Wi-Fi phone. */
async function proxyOfPlace(place: { profileId: string | null; phoneId: string | null }, db: CustomShellDb): Promise<string | null> {
  if (place.profileId) {
    const [profile] = await db.select({ proxyId: promoProfiles.proxyId }).from(promoProfiles).where(eq(promoProfiles.id, place.profileId)).limit(1)
    return profile?.proxyId ?? null
  }
  if (place.phoneId) {
    const [phone] = await db.select({ proxyId: promoPhones.proxyId, connection: promoPhones.connection }).from(promoPhones).where(eq(promoPhones.id, place.phoneId)).limit(1)
    return phone?.connection === "wifi" ? phone.proxyId : null
  }
  return null
}

/**
 * One project per proxy (part 38): a proxy carrying one project's accounts
 * takes no account of another project's, so a ban on one project's address
 * never reaches the other. Kept when an account is placed and when it joins
 * a project. Proxies two projects already shared keep running and show in
 * Waiting on you (Tyler, 9 Dec 2026: "Warn, keep running").
 */
export async function refuseProxyOtherProject(
  userId: string,
  account: { id: string | null; projectId: string | null },
  place: { profileId: string | null; phoneId: string | null },
  db: CustomShellDb = defaultDb
): Promise<void> {
  if (!account.projectId) return
  const proxyId = await proxyOfPlace(place, db)
  if (!proxyId) return
  const through = proxyThrough
  const { promoProjects } = await import("@/server/social/schema")
  const [other] = await db
    .select({ project: promoProjects.name, proxy: promoProxies.label, host: promoProxies.host })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .innerJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
    .innerJoin(promoProxies, eq(promoProxies.id, through))
    .where(
      and(
        eq(promoAccounts.userId, userId),
        isNull(promoAccounts.retiredAt),
        eq(through, proxyId),
        sql`${promoAccounts.projectId} <> ${account.projectId}`,
        ...(account.id ? [sql`${promoAccounts.id} <> ${account.id}`] : [])
      )
    )
    .limit(1)
  if (!other) return
  const [mine] = await db.select({ name: promoProjects.name }).from(promoProjects).where(eq(promoProjects.id, account.projectId)).limit(1)
  throw new Error(
    `The proxy ${other.proxy || other.host} already carries accounts of the project ${other.project}, and this account is in ${mine?.name ?? "another project"}. One project per proxy, so a ban on one never reaches the other. Pick a profile or phone on another proxy.`
  )
}

/** Proxies carrying accounts of more than one project, for Waiting on you (part 38). */
export async function proxiesSharedByProjects(
  userId: string,
  db: CustomShellDb = defaultDb
): Promise<Array<{ id: string; name: string; projects: string[] }>> {
  const through = proxyThrough
  const { promoProjects } = await import("@/server/social/schema")
  const rows = await db
    .selectDistinct({ proxyId: promoProxies.id, label: promoProxies.label, host: promoProxies.host, project: promoProjects.name })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .innerJoin(promoProjects, eq(promoProjects.id, promoAccounts.projectId))
    .innerJoin(promoProxies, eq(promoProxies.id, through))
    .where(and(eq(promoAccounts.userId, userId), isNull(promoAccounts.retiredAt)))
  const byProxy = new Map<string, { id: string; name: string; projects: string[] }>()
  for (const row of rows) {
    const entry = byProxy.get(row.proxyId) ?? { id: row.proxyId, name: row.label || row.host, projects: [] }
    entry.projects.push(row.project)
    byProxy.set(row.proxyId, entry)
  }
  return [...byProxy.values()].filter((entry) => entry.projects.length > 1)
}
