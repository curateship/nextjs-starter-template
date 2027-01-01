import { and, eq, sql } from "drizzle-orm"

import { isExpired, type PickableProxy } from "@/lib/browser/proxy-picks"
import { SIGNED_OUT_POSTS_PER_DAY } from "@/lib/content-app/ig-tracker/ig-tally"
import { now } from "@/server/auth/security"
import { promoProxies } from "@/server/browser/schema"
import { igPostsLeftToday, utcDay } from "@/server/content-app/ig-research/readers"
import { contentIgSettings } from "@/server/content-app/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"

/**
 * Whether IG Account Tracker may read Instagram with no account right now,
 * and through which proxy (`workspace/docs/ig-account-tracker.md`, "Reading
 * Instagram"). Tyler, 24 Dec 2026: "i dont think we need to add an account
 * for it to track", "There is only one working proxy on live so use that" and
 * "500 a day".
 *
 * Every page asked for counts against the day, a post's or a list's, because
 * the number is there to protect the proxy's address.
 */

/** What the setting holds until a proxy is picked, and when none is wanted. */
const PROXY_AUTO = "auto"
const PROXY_NONE = "none"

/** After Instagram refuses a read, it is asked nothing more this way for an hour. */
const REFUSED_REST_MS = 60 * 60 * 1000

/** A first read of an account asks for about this many pages. */
const FIRST_READ_PAGES = 130

/**
 * What filling in older posts always leaves of the day, so an account clicked
 * or due for its check can still be read: a first read's worth, or a quarter
 * of a small day. My number, not Tyler's.
 */
export const clickedReserve = (perDay: number) => Math.min(FIRST_READ_PAGES, Math.floor(perDay / 4))

type ProxyRow = typeof promoProxies.$inferSelect

type SignedOutWay =
  | { ready: true; left: number; perDay: number; proxy: ProxyRow | null }
  /** `passes` when waiting is enough: the day's number is used up, or Instagram refused within the hour (`resting`). */
  | { ready: false; perDay: number; passes: boolean; resting?: boolean; words: string }

async function readSettings(userId: string, db: CustomShellDb) {
  const [row] = await db.select().from(contentIgSettings).where(eq(contentIgSettings.userId, userId)).limit(1)
  return {
    pick: row?.signedOutProxy ?? PROXY_AUTO,
    perDay: row?.signedOutPostsPerDay ?? SIGNED_OUT_POSTS_PER_DAY.start,
    views: row?.signedOutViews ?? 0,
    viewsOn: row?.signedOutViewsOn ?? null,
    pausedUntil: row?.signedOutPausedUntil ?? null,
  }
}

type Settings = Awaited<ReturnType<typeof readSettings>>

const seenToday = (settings: Settings, at: Date) => (settings.viewsOn === utcDay(at) ? settings.views : 0)
const nameOf = (proxy: ProxyRow) => proxy.label || proxy.host

/** Why the picked proxy is not used, or null when it is. One never tested may be used: its first read says. */
function proxyTrouble(proxy: ProxyRow, at: Date): string | null {
  if (proxy.grade === "bad") return "is graded Bad"
  if (isExpired(proxy, utcDay(at))) return "has expired"
  if (proxy.lastTestResult?.ok === false) return "failed its last test"
  return null
}

/**
 * The proxy the reads go out through, or why there is none. Until one is
 * picked it is the only working one, when there is just one. On the live
 * server a read never goes out from the server's own address unless "No
 * proxy" was picked: Instagram turns that address away.
 */
function chooseProxy(pick: string, proxies: ProxyRow[], at: Date): { proxy: ProxyRow | null } | { words: string } {
  if (pick === PROXY_NONE) return { proxy: null }
  if (pick === PROXY_AUTO) {
    const working = proxies.filter((proxy) => proxy.lastTestResult?.ok === true && !proxyTrouble(proxy, at))
    if (working.length === 1) return { proxy: working[0] }
    if (process.env.NODE_ENV !== "production") return { proxy: null }
    return { words: "No proxy is picked for reading Instagram with no account. Pick one in the ⋮ of Projects, under Behaviour, then Instagram." }
  }
  const picked = proxies.find((proxy) => proxy.id === pick)
  if (!picked) return { words: "The proxy for reading Instagram with no account was deleted. Pick another in the ⋮ of Projects, under Behaviour, then Instagram." }
  const trouble = proxyTrouble(picked, at)
  return trouble ? { words: `The proxy ${nameOf(picked)} ${trouble}, so Instagram isn't read through it. Pick another in the ⋮ of Projects, under Behaviour, then Instagram.` } : { proxy: picked }
}

function ownProxies(userId: string, db: CustomShellDb) {
  return db.select().from(promoProxies).where(eq(promoProxies.userId, userId))
}

export async function signedOutWay(userId: string, db: CustomShellDb = defaultDb, at: Date = now()): Promise<SignedOutWay> {
  const settings = await readSettings(userId, db)
  const { perDay } = settings
  if (perDay <= 0) return { ready: false, perDay: 0, passes: false, words: "Reading Instagram with no account is switched off." }
  const chosen = chooseProxy(settings.pick, await ownProxies(userId, db), at)
  // Nothing can be read this way until somebody changes something, so its number holds no reads.
  if ("words" in chosen) return { ready: false, perDay: 0, passes: false, words: chosen.words }
  if (settings.pausedUntil && settings.pausedUntil > at) {
    return { ready: false, perDay, passes: true, resting: true, words: "Instagram refused to be read with no account, so those reads rest for an hour." }
  }
  const left = perDay - seenToday(settings, at)
  if (left <= 0) return { ready: false, perDay, passes: true, words: `The ${perDay} posts a day read with no account are used up until midnight UTC.` }
  return { ready: true, left, perDay, proxy: chosen.proxy }
}

type TrackerDay = { left: number; perDay: number; signedOutPerDay: number; resting: boolean; refused: string | null }

/** What the tracker may still read today, with no account and with the reading accounts together, and why nothing when nothing. */
export async function trackerDay(userId: string, db: CustomShellDb = defaultDb, at: Date = now()): Promise<TrackerDay> {
  const [way, reading] = await Promise.all([signedOutWay(userId, db, at), igPostsLeftToday(userId, db, at, "tracker")])
  return {
    left: (way.ready ? way.left : 0) + reading.left,
    perDay: way.perDay + reading.perDay,
    signedOutPerDay: way.perDay,
    resting: !way.ready && way.resting === true,
    refused: way.ready || reading.readers ? null : noReaderWords(way.words),
  }
}

/** What a tally says when it can't be read with no account and there is no reading account either. */
export function noReaderWords(why: string): string {
  return `${why} There is no Instagram reading account to read it instead. Click Run again later, or add one in the ⋮ of Projects, under Behaviour, then Instagram.`
}

/** Counts pages asked of Instagram against the day, as they are asked, so a read cut off still counts. */
export async function spendSignedOut(userId: string, pages: number, db: CustomShellDb = defaultDb, at: Date = now()): Promise<void> {
  const today = utcDay(at)
  await db
    .insert(contentIgSettings)
    .values({ userId, signedOutViews: pages, signedOutViewsOn: today })
    .onConflictDoUpdate({
      target: contentIgSettings.userId,
      set: {
        signedOutViews: sql`CASE WHEN ${contentIgSettings.signedOutViewsOn} = ${today}::date THEN ${contentIgSettings.signedOutViews} + ${pages} ELSE ${pages} END`,
        signedOutViewsOn: today,
      },
    })
}

/** Instagram refused: nothing more is asked of it this way for an hour. */
export async function restSignedOut(userId: string, db: CustomShellDb = defaultDb, at: Date = now()): Promise<void> {
  const values = { signedOutPausedUntil: new Date(at.getTime() + REFUSED_REST_MS) }
  await db.insert(contentIgSettings).values({ userId, ...values }).onConflictDoUpdate({ target: contentIgSettings.userId, set: values })
}

/**
 * The only working proxy, chosen by itself, becomes the pick with its first
 * read. If it later stops working the reads stop and say so, rather than
 * going out some other way.
 */
export async function keepPickedProxy(userId: string, proxyId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const values = { signedOutProxy: proxyId }
  await db
    .insert(contentIgSettings)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: contentIgSettings.userId, set: values, setWhere: eq(contentIgSettings.signedOutProxy, PROXY_AUTO) })
}

// ---- the ⋮ of Projects, under Behaviour, under Instagram ------------------------------------------------------------------

export type SignedOutSettings = {
  /** A proxy's id, "none", or null while none is picked and none can be chosen by itself. */
  proxy: string | null
  proxies: PickableProxy[]
  postsPerDay: number
  postsToday: number
  /** Why nothing is read this way now, or "". */
  stoppedReason: string
}

export async function readSignedOutSettings(userId: string, db: CustomShellDb = defaultDb, at: Date = now()): Promise<SignedOutSettings> {
  const [settings, proxies, way] = await Promise.all([readSettings(userId, db), ownProxies(userId, db), signedOutWay(userId, db, at)])
  const chosen = settings.pick === PROXY_AUTO ? chooseProxy(PROXY_AUTO, proxies, at) : null
  return {
    proxy: !chosen ? settings.pick : "words" in chosen ? null : (chosen.proxy?.id ?? PROXY_NONE),
    proxies: proxies.map((proxy) => ({ id: proxy.id, label: proxy.label, host: proxy.host, country: proxy.lastTestResult?.country || proxy.country, grade: proxy.grade, expired: isExpired(proxy, utcDay(at)) })),
    postsPerDay: settings.perDay,
    postsToday: seenToday(settings, at),
    stoppedReason: way.ready ? "" : way.words,
  }
}

/** Saves the proxy these reads go out through: one of the person's own, or none. A new pick may be tried at once. */
export async function saveSignedOutProxy(userId: string, proxy: string, db: CustomShellDb = defaultDb): Promise<void> {
  if (proxy !== PROXY_NONE) {
    const [own] = await db.select({ id: promoProxies.id }).from(promoProxies).where(and(eq(promoProxies.id, proxy), eq(promoProxies.userId, userId))).limit(1)
    if (!own) throw new Error("That proxy is gone. Pick another.")
  }
  const values = { signedOutProxy: proxy, signedOutPausedUntil: null, updatedAt: new Date() }
  await db.insert(contentIgSettings).values({ userId, ...values }).onConflictDoUpdate({ target: contentIgSettings.userId, set: values })
}

export async function saveSignedOutPostsPerDay(userId: string, postsPerDay: number, db: CustomShellDb = defaultDb): Promise<number> {
  const { min, max } = SIGNED_OUT_POSTS_PER_DAY
  if (!Number.isInteger(postsPerDay) || postsPerDay < min || postsPerDay > max) throw new Error(`That number has to be a whole number from ${min} to ${max}.`)
  const values = { signedOutPostsPerDay: postsPerDay, updatedAt: new Date() }
  await db.insert(contentIgSettings).values({ userId, ...values }).onConflictDoUpdate({ target: contentIgSettings.userId, set: values })
  return postsPerDay
}
