import { and, eq, gte, isNull, lt, or, sql } from "drizzle-orm"

import { compareSiteCheck, type Reference } from "@/lib/browser/site-check"
import type { SiteCheckResult } from "@/lib/social/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

import { browserSiteCheck, type CommandTarget } from "./command"
import { testAndRecordProxy } from "./proxies"
import { thisComputersAddress } from "./proxy-probe"
import { promoBrowserSessions, promoProfiles, promoProxies } from "./schema"

/**
 * "Check what a site sees", run by the browser program against an open
 * browser.
 *
 * The proxy test proves a proxy works from the server. It says nothing about
 * whether the browser itself uses it for everything, or what else the browser
 * gives away. So the page reads the outside address, its country, the clock,
 * the languages and any video-call address, and at the same moment the proxy
 * is tested from the server, or this computer's own address is read when the
 * profile has no proxy. The two are compared line by line and the result is
 * saved on the profile with the time it was taken.
 */
export async function runSiteCheck(
  userId: string,
  profileId: string,
  target: CommandTarget,
  db: CustomShellDb = defaultDb
): Promise<SiteCheckResult> {
  const [row] = await db
    .select({ profile: promoProfiles, proxy: promoProxies })
    .from(promoProfiles)
    .leftJoin(promoProxies, eq(promoProxies.id, promoProfiles.proxyId))
    .where(and(eq(promoProfiles.id, profileId), eq(promoProfiles.userId, userId)))
    .limit(1)
  if (!row) throw new Error("That browser profile does not exist.")
  const { proxy } = row
  const before = row.profile.siteCheck

  // Side by side, so both readings are of the same moment.
  const [seen, reference] = await Promise.all([
    browserSiteCheck(target),
    proxy ? proxyReference(proxy, db) : ownReference(),
  ])

  const checkedAt = new Date()
  const result: SiteCheckResult = {
    checkedAt: checkedAt.toISOString(),
    proxy:
      reference.kind === "proxy"
        ? {
            name: reference.name,
            address: reference.ip,
            country: reference.country,
            timezone: reference.timezone,
          }
        : null,
    lines: compareSiteCheck(
      {
        address: seen.address,
        country: seen.country,
        webrtc: seen.webrtc,
        timezone: seen.identity.timezone,
        languages: seen.identity.languages,
        dns: seen.dns,
        ipv6: seen.ipv6,
        connection: seen.connection,
        claimedSystem: `${seen.identity.userAgent} ${seen.identity.platform}`,
      },
      reference
    ),
  }

  await db
    .update(promoProfiles)
    .set({
      siteCheck: result,
      siteCheckedAt: checkedAt,
      // The check read the identity too, so the dashboard's summary is now
      // what a page read at this moment. Merged in the database rather than
      // written from what was read earlier, so a "Make a new identity" pressed
      // while the check ran is not undone.
      fingerprint: sql`coalesce(${promoProfiles.fingerprint}, '{}'::jsonb) || ${JSON.stringify({
        seen: seen.identity,
        seenAt: checkedAt.toISOString(),
      })}::jsonb`,
    })
    .where(eq(promoProfiles.id, profileId))

  await ringOnNewLeak(userId, { id: profileId, name: row.profile.name }, before, result, db)
  return result
}

/** The lines that say something leaks past the proxy (Proxy quality, parts 18, 19 and 21). */
const LEAK_LABELS = new Set(["Outside address", "Video-call addresses", "DNS servers", "IPv6"])

/**
 * Rings the bell once when a check finds a leak the profile's last check did
 * not have (part 21), opening the profile. A leak still there at the next
 * check rings nothing more.
 */
async function ringOnNewLeak(
  userId: string,
  profile: { id: string; name: string },
  before: SiteCheckResult | null,
  after: SiteCheckResult,
  db: CustomShellDb
): Promise<void> {
  const leaking = (result: SiteCheckResult | null) =>
    new Set((result?.lines ?? []).filter((line) => line.verdict === "differs" && LEAK_LABELS.has(line.label)).map((line) => line.label))
  const had = leaking(before)
  const fresh = after.lines.filter((line) => line.verdict === "differs" && LEAK_LABELS.has(line.label) && !had.has(line.label))
  if (!fresh.length) return
  const [{ ringBell }, { NOTICE_HEADINGS }] = await Promise.all([import("@/server/social/notices"), import("@/lib/social/notice-words")])
  await ringBell(
    userId,
    {
      kind: "site_leak",
      targetId: `${profile.id}:${after.checkedAt}`,
      message: `${NOTICE_HEADINGS.site_leak} ${profile.name}`,
      detail: fresh.map((line) => `${line.label}: ${line.text}`).join(" "),
      href: `/admin/anti-detect?section=profiles&open=${encodeURIComponent(profile.id)}`,
    },
    db
  )
}

/**
 * Once a day, every open browser gets "Check what a site sees" (part 21).
 * The check is queued as the profile's own job, so it runs between that
 * browser's other jobs, never in the middle of one. Returns how many were
 * queued.
 *
 * Only a browser this process can drive is checked: the job opens the
 * browser if it cannot reach it, and a daily check must never start or
 * restart a browser nobody asked for. A profile with a site check filed in
 * the last day, finished, failed or waiting, is left alone, so a check that
 * fails is not tried again on every pass of the ticker.
 */
export async function queueDailySiteChecks(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const dayAgo = new Date(now.getTime() - 86_400_000)
  const open = await db
    .selectDistinct({ userId: promoProfiles.userId, profileId: promoProfiles.id })
    .from(promoBrowserSessions)
    .innerJoin(promoProfiles, eq(promoProfiles.id, promoBrowserSessions.profileId))
    .where(and(eq(promoBrowserSessions.status, "running"), or(isNull(promoProfiles.siteCheckedAt), lt(promoProfiles.siteCheckedAt, dayAgo))))
  if (!open.length) return 0
  const [{ promoJobs }, { queueJob }, { findLiveSession }] = await Promise.all([
    import("@/server/social/schema"),
    import("@/server/social/jobs"),
    import("./session"),
  ])
  let queued = 0
  for (const { userId, profileId } of open) {
    const [filed] = await db
      .select({ id: promoJobs.id })
      .from(promoJobs)
      .where(
        and(
          eq(promoJobs.userId, userId),
          eq(promoJobs.kind, "site_check"),
          gte(promoJobs.createdAt, dayAgo),
          sql`${promoJobs.payload}->>'profileId' = ${profileId}`
        )
      )
      .limit(1)
    if (filed) continue
    if (!(await findLiveSession(profileId, db))) continue
    await queueJob(userId, "site_check", { profileId }, db)
    queued += 1
  }
  return queued
}

async function proxyReference(
  proxy: typeof promoProxies.$inferSelect,
  db: CustomShellDb
): Promise<Reference> {
  const tested = await testAndRecordProxy(proxy, db)
  return {
    kind: "proxy",
    name: proxy.label || proxy.host,
    ip: tested.ok ? (tested.ip ?? "") : "",
    country: tested.ok ? (tested.country ?? "") : "",
    timezone: tested.ok ? (tested.timezone ?? "") : "",
    error: tested.ok ? undefined : tested.error,
  }
}

async function ownReference(): Promise<Reference> {
  const own = await thisComputersAddress()
  return { kind: "own", ip: own?.ip ?? "", country: own?.country ?? "", timezone: own?.timezone ?? "" }
}
