import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import {
  gradeProxy,
  joinWords,
  qualityLines,
  type GradeFacts,
  type ProxyGrade,
  type ProxyQuality,
  type QualityLine,
  type QualityLimits,
} from "@/lib/browser/proxy-quality"
import { handleWords } from "@/lib/social/networks"
import { NOTICE_HEADINGS } from "@/lib/social/notice-words"
import type { ProxyTestResult, SiteCheckResult } from "@/lib/social/options"
import { decryptSecret } from "@/server/auth/encryption"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoPhones } from "@/server/phones/schema"
import { promoAccounts } from "@/server/social/schema"
import { ringBell } from "@/server/social/notices"

import {
  checkConnection,
  checkGoogle,
  checkHeaders,
  checkPool,
  checkSites,
  checkUpload,
  lookUpIpqs,
  lookUpNetwork,
  lookUpSpamLists,
  type CheckTarget,
} from "./proxy-checks"
import { proxyThrough } from "./proxy-hold"
import { publicAddresses } from "./proxy-probe"
import { readProxySettings, takeIpqsLookup } from "./proxy-settings"
import { promoProfiles, promoProxies, promoProxyAddresses, promoProxyCaptchas } from "./schema"

/**
 * A proxy's quality: running the checks, working out the grade from them and
 * storing it, and ringing the bell when it drops
 * (`workspace/docs/browser/proxy-quality.md`). The checks are
 * `./proxy-checks`; the verdicts and the grade are
 * `src/lib/browser/proxy-quality.ts`.
 */

type ProxyRow = typeof promoProxies.$inferSelect

/**
 * Which checks a run does.
 *
 * - `full`: every check, for Test, a new proxy and Full check on ticked rows.
 *   The only run with the upload test and the rotating pool count, since
 *   those spend a seller's data.
 * - `open`: every check but those two, before a browser opens on a proxy not
 *   fully checked in a day, so opening waits seconds, not a minute.
 * - `daily`: the Google and site reach tests, once a day per proxy.
 * - `weekly`: the blacklists, once a week for an address that has not changed.
 * - `address`: the network and blacklists, when the outside address changed.
 */
export type CheckScope = "full" | "open" | "daily" | "weekly" | "address"

const DAY_MS = 24 * 60 * 60_000

/** What the grade needs beyond the proxy's own row, for many proxies at once. */
export type GradeExtras = {
  changesToday: number
  heldMinutes: number | null
  sharedWith: string[]
  leaks: string[]
  captchasThisWeek: number
  /** The accounts going out through it, for the one-per-network and one-project rules. */
  accounts: Array<{ id: string; platform: string; name: string; projectId: string | null }>
}

/**
 * The typical minutes an address held before changing, from the newest ten
 * changes. Null with fewer than two addresses on record.
 */
function typicalHold(seen: Date[]): number | null {
  const times = seen.map((when) => when.getTime()).sort((a, b) => b - a).slice(0, 11)
  if (times.length < 2) return null
  const gaps = times.slice(0, -1).map((time, index) => (time - times[index + 1]) / 60_000).sort((a, b) => a - b)
  return Math.round(gaps[Math.floor(gaps.length / 2)])
}

/** Two addresses on the same block of 256 (IPv4), or the same address. */
export function neighbours(a: string, b: string): boolean {
  if (a === b) return true
  const left = a.split(".")
  const right = b.split(".")
  return left.length === 4 && right.length === 4 && left.slice(0, 3).join(".") === right.slice(0, 3).join(".")
}

/** The address each of a person's proxies last came out on, with the proxy's name. */
async function latestAddresses(userId: string, db: CustomShellDb): Promise<Array<{ id: string; ip: string; name: string; badPending: boolean }>> {
  const rows = await db
    .selectDistinctOn([promoProxyAddresses.proxyId], {
      id: promoProxyAddresses.proxyId,
      ip: promoProxyAddresses.ip,
      label: promoProxies.label,
      host: promoProxies.host,
      badPendingSince: promoProxies.badPendingSince,
    })
    .from(promoProxyAddresses)
    .innerJoin(promoProxies, eq(promoProxies.id, promoProxyAddresses.proxyId))
    .where(eq(promoProxies.userId, userId))
    .orderBy(promoProxyAddresses.proxyId, desc(promoProxyAddresses.seenAt))
  return rows
    .map((row) => ({ id: row.id, ip: row.ip, name: row.label || row.host, badPending: Boolean(row.badPendingSince) }))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
}

/** The site-check lines that count as a leak: an address offered outside the proxy. */
const LEAK_LABELS = new Set(["Video-call addresses", "DNS servers", "IPv6"])

export async function loadGradeExtras(userId: string, rows: ProxyRow[], db: CustomShellDb = defaultDb): Promise<Map<string, GradeExtras>> {
  const ids = rows.map((row) => row.id)
  const extras = new Map<string, GradeExtras>(
    ids.map((id) => [id, { changesToday: 0, heldMinutes: null, sharedWith: [], leaks: [], captchasThisWeek: 0, accounts: [] }])
  )
  if (!ids.length) return extras
  const now = Date.now()

  const seen = await db
    .select({ proxyId: promoProxyAddresses.proxyId, ip: promoProxyAddresses.ip, seenAt: promoProxyAddresses.seenAt })
    .from(promoProxyAddresses)
    .where(inArray(promoProxyAddresses.proxyId, ids))
    .orderBy(desc(promoProxyAddresses.seenAt))
  const latest = new Map<string, string>()
  for (const id of ids) {
    const mine = seen.filter((row) => row.proxyId === id)
    const entry = extras.get(id)!
    const firstSeen = mine.at(-1)?.seenAt
    const today = mine.filter((row) => now - row.seenAt.getTime() < DAY_MS).length
    // The first address ever seen is not a change.
    entry.changesToday = Math.max(0, today - (firstSeen && now - firstSeen.getTime() < DAY_MS ? 1 : 0))
    entry.heldMinutes = typicalHold(mine.map((row) => row.seenAt))
    if (mine[0]) latest.set(id, mine[0].ip)
  }
  // Set against every saved proxy, not just `rows`: grading one proxy passes
  // only that one, and it would never find a neighbour.
  const everyone = await latestAddresses(userId, db)
  for (const [id, ip] of latest) {
    extras.get(id)!.sharedWith = everyone.filter((other) => other.id !== id && neighbours(ip, other.ip)).map((other) => other.name)
  }

  const profiles = await db
    .select({ proxyId: promoProfiles.proxyId, name: promoProfiles.name, siteCheck: promoProfiles.siteCheck, siteCheckedAt: promoProfiles.siteCheckedAt })
    .from(promoProfiles)
    .where(and(eq(promoProfiles.userId, userId), inArray(promoProfiles.proxyId, ids)))
  for (const profile of profiles) {
    const check = profile.siteCheck as SiteCheckResult | null
    if (!profile.proxyId || !check || !profile.siteCheckedAt || now - profile.siteCheckedAt.getTime() > 2 * DAY_MS) continue
    for (const line of check.lines) {
      if (line.verdict === "differs" && LEAK_LABELS.has(line.label)) extras.get(profile.proxyId)?.leaks.push(`${profile.name}: ${line.text}`)
    }
  }

  const captchas = await db
    .select({ proxyId: promoProxyCaptchas.proxyId, count: sql<number>`count(*)::int` })
    .from(promoProxyCaptchas)
    .where(and(inArray(promoProxyCaptchas.proxyId, ids), gte(promoProxyCaptchas.seenAt, new Date(now - 7 * DAY_MS))))
    .groupBy(promoProxyCaptchas.proxyId)
  for (const row of captchas) extras.get(row.proxyId)!.captchasThisWeek = row.count

  // An account goes out through its profile's proxy, or its Wi-Fi phone's.
  const through = proxyThrough
  const accounts = await db
    .select({ id: promoAccounts.id, platform: promoAccounts.platform, handle: promoAccounts.handle, projectId: promoAccounts.projectId, proxyId: through })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .where(and(eq(promoAccounts.userId, userId), isNull(promoAccounts.retiredAt), inArray(through, ids)))
  for (const account of accounts) {
    if (!account.proxyId) continue
    extras.get(account.proxyId)?.accounts.push({
      id: account.id,
      platform: account.platform,
      name: handleWords(account.platform, account.handle) || "an account not signed in yet",
      projectId: account.projectId,
    })
  }
  return extras
}

export function factsFor(row: ProxyRow, extras: GradeExtras): GradeFacts {
  return {
    kind: row.kind,
    test: row.lastTestResult,
    quality: row.quality,
    boughtCountry: row.boughtCountry,
    fixedAddress: row.fixedAddress,
    stickyMinutes: row.stickyMinutes,
    addresses: { changesToday: extras.changesToday, heldMinutes: extras.heldMinutes },
    sharedWith: extras.sharedWith,
    leaks: extras.leaks,
    captchasThisWeek: extras.captchasThisWeek,
  }
}

/** The checks whose newly failing reading rings the bell. */
const WATCHED: Array<QualityLine["id"]> = ["blacklist", "lists", "google", "sites", "speed", "network", "headers", "leaks", "country"]

/** The watched checks that are failing now and were not before. */
function newlyFailing(before: QualityLine[], after: QualityLine[]): QualityLine[] {
  const failing = (line: QualityLine | undefined) => line?.verdict === "bad" || line?.verdict === "watch"
  return after.filter((line) => WATCHED.includes(line.id) && failing(line) && !failing(before.find((each) => each.id === line.id)))
}

/**
 * Works the grade out again and stores it.
 *
 * A grade that would drop to Bad is held for a minute first: `badPendingSince`
 * is set and the ticker runs the checks again (`sweepProxyQuality`). Only a
 * second Bad stores it, so one blip never pauses a proxy's accounts. A
 * person's own Test, or the check before a browser opens, stores it at once
 * (`confirm`), since that answer is what they asked for.
 */
export async function regradeProxy(
  proxyId: string,
  options: { confirm?: boolean; before?: ProxyRow } = {},
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ grade: ProxyGrade | null; reasons: string[] }> {
  const [row] = await db.select().from(promoProxies).where(eq(promoProxies.id, proxyId)).limit(1)
  if (!row) return { grade: null, reasons: [] }
  const settings = await readProxySettings(db)
  const extras = (await loadGradeExtras(row.userId, [row], db)).get(row.id)!
  const { grade, reasons, lines } = gradeProxy(factsFor(row, extras), settings.limits)

  const wasBad = row.grade === "bad"
  if (grade === "bad" && !wasBad && !options.confirm) {
    const pending = row.badPendingSince
    if (!pending || now.getTime() - pending.getTime() < 60_000) {
      if (!pending) await db.update(promoProxies).set({ badPendingSince: now }).where(eq(promoProxies.id, row.id))
      return { grade: row.grade, reasons: row.gradeReasons }
    }
  }

  await db
    .update(promoProxies)
    .set({
      grade,
      gradeReasons: reasons,
      gradedAt: now,
      badPendingSince: null,
      ...(grade === "bad" && !wasBad ? { badSince: now } : {}),
    })
    .where(eq(promoProxies.id, row.id))

  const before = options.before ?? row
  const beforeLines = qualityLines(factsFor(before, extras), settings.limits)
  const dropped = newlyFailing(beforeLines, lines)
  // A proxy that only stopped answering already rang "stopped working"
  // (`writeProxyDeadNotice`), so that alone rings nothing more here.
  const badBeyondDead = lines.filter((line) => line.verdict === "bad" && line.id !== "test")
  if ((grade === "bad" && !wasBad && badBeyondDead.length) || dropped.length) {
    await ringQualityDrop(row, grade, dropped.length ? dropped : badBeyondDead, db, now)
  }
  return { grade, reasons }
}

async function ringQualityDrop(row: ProxyRow, grade: ProxyGrade | null, lines: QualityLine[], db: CustomShellDb, now: Date) {
  const name = row.label || row.host
  await ringBell(
    row.userId,
    {
      kind: "proxy_quality",
      targetId: row.id,
      message: `${NOTICE_HEADINGS.proxy_quality} ${name}`,
      detail: `${grade === "bad" ? `The proxy ${name} is now graded Bad, so its accounts' jobs wait until you replace it or click Release. ` : ""}${lines.map((line) => `${line.label}: ${line.text}`).join(" ")}`,
      href: `/admin/anti-detect?section=proxies&open=${encodeURIComponent(row.id)}`,
    },
    db,
    now
  )
}

/** Runs one scope's checks on a proxy whose last test answered, stores what they read, and grades it. */
export async function runQualityChecks(
  row: ProxyRow,
  scope: CheckScope,
  options: { confirm?: boolean } = {},
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ grade: ProxyGrade | null; reasons: string[] }> {
  const exit = row.lastTestResult?.ok ? row.lastTestResult.ip : undefined
  const addresses = await publicAddresses(row.host).catch(() => null)
  const quality: ProxyQuality = { ...(row.quality ?? {}) }
  const stamp = now.toISOString()

  if (row.lastTestResult?.connectMs !== undefined && (scope === "full" || scope === "open")) {
    quality.speed = { at: stamp, connectMs: row.lastTestResult.connectMs }
  }

  if (exit && addresses) {
    const target: CheckTarget = {
      address: addresses[0],
      input: {
        protocol: row.protocol,
        host: row.host,
        port: row.port,
        username: row.username,
        password: row.passwordEncrypted ? decryptSecret(row.passwordEncrypted) : "",
      },
    }
    const wants = {
      network: scope === "full" || scope === "open" || scope === "address",
      blacklists: scope !== "daily",
      throughProxy: scope === "full" || scope === "open",
      sites: scope === "full" || scope === "open" || scope === "daily",
      spending: scope === "full",
    }
    // IPQualityScore is asked on a person's Test, a changed address, and
    // weekly; the check before opening a browser reuses a reading from this
    // week rather than spend another lookup.
    const ipqsFresh = row.quality?.ipqs && !("error" in row.quality.ipqs) && "address" in row.quality.ipqs &&
      row.quality.ipqs.address === exit && now.getTime() - new Date(row.quality.ipqs.at).getTime() < 7 * DAY_MS
    const askIpqs = wants.blacklists && !(scope === "open" && ipqsFresh)

    const [network, lists, ipqs, headers, google, sites, connection, upload, pool] = await Promise.all([
      wants.network ? lookUpNetwork(exit) : undefined,
      wants.blacklists ? lookUpSpamLists(exit) : undefined,
      askIpqs ? ipqsReading(exit, stamp, db, now) : undefined,
      wants.throughProxy ? checkHeaders(target) : undefined,
      wants.sites ? checkGoogle(target) : undefined,
      wants.sites ? checkSites(target) : undefined,
      wants.throughProxy ? checkConnection(target) : undefined,
      wants.spending ? checkUpload(target) : undefined,
      wants.spending && !row.fixedAddress ? checkPool(target) : undefined,
    ])
    Object.assign(
      quality,
      Object.fromEntries(
        Object.entries({ network, lists, ipqs, headers, google, sites, connection, upload, pool }).filter(([, value]) => value !== undefined)
      )
    )
    if (scope === "full" || scope === "open") quality.fullAt = stamp
  }

  await db
    .update(promoProxies)
    .set({
      quality,
      ...(scope === "full" || scope === "open" ? { fullCheckedAt: now, siteTestedAt: now } : {}),
      ...(scope === "daily" ? { siteTestedAt: now } : {}),
      ...(scope !== "daily" && exit ? { blacklistCheckedAt: now } : {}),
    })
    .where(eq(promoProxies.id, row.id))
  return regradeProxy(row.id, { confirm: options.confirm, before: row }, db, now)
}

async function ipqsReading(ip: string, stamp: string, db: CustomShellDb, now: Date): Promise<NonNullable<ProxyQuality["ipqs"]>> {
  const { getIpqsKey } = await import("@/server/video/settings")
  let key: string | null = null
  try {
    key = await getIpqsKey(db)
  } catch {
    return { at: stamp, error: "The saved IPQualityScore key can no longer be read. Paste it again in the ⋮ of Anti Detect, under Proxies." }
  }
  if (!key) return { at: stamp, skipped: "no key" }
  if (!(await takeIpqsLookup(db, now))) return { at: stamp, skipped: "used up" }
  return lookUpIpqs(ip, key)
}

/**
 * A SIM phone's outside address, checked like a proxy's (part 45): its
 * network, the free spam lists and, with a key, IPQualityScore. Asked again
 * only when the carrier hands it a new address, so a setup check on an
 * unchanged address spends no lookup.
 */
export async function checkSimAddress(phoneId: string, address: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!address) return
  const [phone] = await db.select({ quality: promoPhones.addressQuality }).from(promoPhones).where(eq(promoPhones.id, phoneId)).limit(1)
  if (!phone || phone.quality?.address === address) return
  const stamp = now.toISOString()
  const [network, lists, ipqs] = await Promise.all([lookUpNetwork(address), lookUpSpamLists(address), ipqsReading(address, stamp, db, now)])
  await db.update(promoPhones).set({ addressQuality: { address, network, lists, ipqs } }).where(eq(promoPhones.id, phoneId))
}

/** The kind a person left for the checks to work out: set from the network once it is read. */
export async function kindFromCheck(proxyId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const { kindFromNetwork } = await import("@/lib/browser/proxy-quality")
  const [row] = await db
    .select({ quality: promoProxies.quality, userId: promoProxies.userId, kindGuessed: promoProxies.kindGuessed })
    .from(promoProxies)
    .where(eq(promoProxies.id, proxyId))
    .limit(1)
  const network = row?.quality?.network
  if (!row?.kindGuessed || !network || "error" in network) return
  // Never moves a proxy an account's network rule needs off its kind.
  const { refuseProxiesLeavingIsp } = await import("@/server/social/isp-only")
  try {
    await refuseProxiesLeavingIsp(row.userId, [proxyId], kindFromNetwork(network), db)
  } catch {
    await db.update(promoProxies).set({ kindGuessed: false }).where(eq(promoProxies.id, proxyId))
    return
  }
  // Set once: the flag goes with it, so a kind a person changes later is never set back.
  await db.update(promoProxies).set({ kind: kindFromNetwork(network), kindGuessed: false }).where(eq(promoProxies.id, proxyId))
  await regradeProxy(proxyId, { confirm: true }, db)
}

/**
 * The heavier checks the ticker owes, one proxy each per pass so the shared
 * ticker is never held long: a Bad held for its minute, then the daily site
 * tests, then the weekly blacklist. A proxy whose last test failed is left to
 * the regular re-test.
 */
export async function sweepProxyQuality(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const working = sql`(${promoProxies.lastTestResult}->>'ok')::boolean is true`

  const [pending] = await db
    .select()
    .from(promoProxies)
    .where(and(isNotNull(promoProxies.badPendingSince), lt(promoProxies.badPendingSince, new Date(now.getTime() - 60_000))))
    .limit(1)
  if (pending) {
    // The second look tests the connection again first: a proxy that only
    // blipped answers this time, and its pending Bad is dropped.
    const { testAndRecordProxy } = await import("./proxies")
    await testAndRecordProxy(pending, db, { quality: false })
    const [fresh] = await db.select().from(promoProxies).where(eq(promoProxies.id, pending.id)).limit(1)
    if (fresh) await runQualityChecks(fresh, "open", {}, db, now)
    return
  }

  const [daily] = await db
    .select()
    .from(promoProxies)
    .where(and(working, or(isNull(promoProxies.siteTestedAt), lt(promoProxies.siteTestedAt, new Date(now.getTime() - DAY_MS)))))
    .orderBy(sql`${promoProxies.siteTestedAt} asc nulls first`)
    .limit(1)
  if (daily) {
    await runQualityChecks(daily, daily.fullCheckedAt ? "daily" : "open", {}, db, now)
    return
  }

  const [weekly] = await db
    .select()
    .from(promoProxies)
    .where(and(working, or(isNull(promoProxies.blacklistCheckedAt), lt(promoProxies.blacklistCheckedAt, new Date(now.getTime() - 7 * DAY_MS)))))
    .orderBy(sql`${promoProxies.blacklistCheckedAt} asc nulls first`)
    .limit(1)
  if (weekly) await runQualityChecks(weekly, "weekly", {}, db, now)
}

/**
 * After a re-test: a changed outside address gets its network and blacklists
 * read again, and a fixed proxy that moved rings the bell. A proxy rotating
 * many times a day only gets the free lookups, so it cannot spend the month's
 * IPQualityScore lookups in an afternoon.
 */
export async function afterAddressChange(row: ProxyRow, result: ProxyTestResult, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!result.ok || !result.ip) return
  const network = row.quality?.network
  const knownIp = network && "address" in network ? network.address : null
  if (knownIp === result.ip) return
  const extras = (await loadGradeExtras(row.userId, [row], db)).get(row.id)!
  if (row.fixedAddress && knownIp) {
    const name = row.label || row.host
    await ringBell(
      row.userId,
      {
        kind: "proxy_address",
        targetId: row.id,
        message: `${NOTICE_HEADINGS.proxy_address} ${name}`,
        detail: `The proxy ${name} was sold as keeping its address. It went from ${knownIp} to ${result.ip}.`,
        href: `/admin/anti-detect?section=proxies&open=${encodeURIComponent(row.id)}`,
      },
      db,
      now
    )
  }
  const [fresh] = await db.select().from(promoProxies).where(eq(promoProxies.id, row.id)).limit(1)
  if (!fresh) return
  if (extras.changesToday >= 2 && !row.fixedAddress) {
    const [networkReading, lists] = await Promise.all([lookUpNetwork(result.ip), lookUpSpamLists(result.ip)])
    await db.update(promoProxies).set({ quality: { ...(fresh.quality ?? {}), network: networkReading, lists } }).where(eq(promoProxies.id, row.id))
    await regradeProxy(row.id, { before: row }, db, now)
    return
  }
  await runQualityChecks(fresh, "address", {}, db, now)
}

/**
 * After a proxy comes out on an address it was not on before: when another
 * saved proxy is on that address or in its block of 256, the bell rings and
 * the others are graded again, so both sides show it at once.
 *
 * It rings for a proxy's first address whatever "Its address" says, because
 * a new proxy starts on "May change" until a person sets it. After that only
 * one that stays the same rings, or a rotating proxy would ring all day. A
 * block has one notice, so ten proxies bought together leave one, not nine.
 */
export async function afterNewAddress(row: ProxyRow, ip: string, first: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const others = (await latestAddresses(row.userId, db)).filter((other) => other.id !== row.id && neighbours(ip, other.ip))
  if (!others.length) return
  if (first || row.fixedAddress) {
    const name = row.label || row.host
    const block = ip.includes(".") ? ip.split(".").slice(0, 3).join(".") : ip
    await ringBell(
      row.userId,
      {
        kind: "proxy_block",
        targetId: `${row.userId}:${block}`,
        message: `${NOTICE_HEADINGS.proxy_block} ${name}`,
        detail: `The proxy ${name} comes out on ${ip}, the same or a neighbouring address as ${joinWords(others.map((other) => other.name))}. That links the accounts on them. Ask the seller for an address in another block.`,
        href: `/admin/anti-detect?section=proxies&open=${encodeURIComponent(row.id)}`,
      },
      db,
      now
    )
  }
  // One waiting on its second look is graded by that look: grading it here
  // could store the Bad before its checks have run again.
  for (const other of others) if (!other.badPending) await regradeProxy(other.id, {}, db, now)
}

/**
 * A sign-in look that finds a challenge the account did not have before
 * counts one captcha against its proxy (part 58). A challenge still on
 * screen at the next look is the same one, so it is not counted again.
 */
export async function captchaIfNewlyBlocked(accountId: string, network: string, blocked: boolean, db: CustomShellDb = defaultDb): Promise<void> {
  if (!blocked) return
  const [before] = await db.select({ blocked: promoAccounts.blocked }).from(promoAccounts).where(eq(promoAccounts.id, accountId)).limit(1)
  if (!before || before.blocked) return
  await recordCaptcha(accountId, network, db)
}

/** Records a captcha a job met against the proxy it went out through, if any. */
export async function recordCaptcha(accountId: string, network: string, db: CustomShellDb = defaultDb): Promise<void> {
  const through = proxyThrough
  const [row] = await db
    .select({ proxyId: through })
    .from(promoAccounts)
    .leftJoin(promoProfiles, eq(promoProfiles.id, promoAccounts.profileId))
    .leftJoin(promoPhones, eq(promoPhones.id, promoAccounts.phoneId))
    .where(eq(promoAccounts.id, accountId))
    .limit(1)
  if (!row?.proxyId) return
  const { uuid } = await import("@/server/auth/security")
  await db.insert(promoProxyCaptchas).values({ id: uuid(), proxyId: row.proxyId, network: network.slice(0, 20) })
}

export type { QualityLimits }
