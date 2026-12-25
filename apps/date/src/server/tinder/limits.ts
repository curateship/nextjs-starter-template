import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"

import { FACEBOOK_PACE, type AnyApp, type WalkKind } from "@/lib/dating/options"
import { hourWords } from "@/lib/dating/phone-clock"
import { inHourWindow, type DatingSettings } from "@/lib/dating/settings"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { sha256Hex } from "@/server/phone/signing"

import { dateChats, dateMatches, dateMessages, dateProfiles } from "./schema"

/**
 * The limits that keep the account looking like one person with a phone.
 * Tyler's choice, 17 Oct 2026, the careful ones: a gap of 4 to 9 seconds
 * between swipes, at most 60 swipes and 20 messages an hour, and nothing at
 * all from 1am to 7am on the phone's own clock. On 18 Oct 2026 he added 150
 * swipes a day, beside the hourly 60. The numbers and the quiet hours are in
 * the Dating settings; the gap is fixed here.
 *
 * Facebook Dating is slower (Tyler, 22 Oct 2026, "50 a day"): at most 50
 * swipes a day and 20 an hour, 8 to 20 seconds apart, whatever the settings
 * say, because a ban there loses the whole Facebook account.
 *
 * Every count is one app's own, so two apps on one phone each keep their own
 * limits (part 2 of "facebook/01").
 */

/** Whose limits these are: the app's account, the app, and its phone's clock. */
export type LimitOwner = { accountId: string; app: AnyApp; timeZone: string }

/** The walks that swipe a card, and so count against the swipe limits. */
export const SWIPE_WALKS: readonly WalkKind[] = ["like", "super-like", "pass"]

/** Swipes are kept this far apart, in milliseconds, drawn at random between the two. */
export const SWIPE_GAP_MS = { min: 4_000, max: 9_000 } as const

/** The gap between swipes on this app. */
function swipeGap(app: AnyApp): { min: number; max: number } {
  return app === "facebook" ? FACEBOOK_PACE.gapMs : SWIPE_GAP_MS
}

/** The swipes allowed a day and an hour on this app: its Rules, never over Facebook's pace on Facebook. */
export function swipeLimits(app: AnyApp, settings: Pick<DatingSettings, "swipesPerDay" | "swipesPerHour">): { perDay: number; perHour: number } {
  if (app !== "facebook") return { perDay: settings.swipesPerDay, perHour: settings.swipesPerHour }
  return { perDay: Math.min(settings.swipesPerDay, FACEBOOK_PACE.swipesPerDay), perHour: Math.min(settings.swipesPerHour, FACEBOOK_PACE.swipesPerHour) }
}

const HOUR_MS = 60 * 60_000

/** A refusal saying which limit and when it is allowed again. */
export type LimitRefusal = { limit: "quiet" | "day" | "likes" | "swipes" | "messages" | "gap"; words: string; until: Date }

/** The hour of the day on the phone's own clock. A phone that never said its time zone counts as UTC. */
export function phoneHour(timeZone: string, now: Date): number {
  try {
    const hour = new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: timeZone || "UTC" }).format(now)
    return Number(hour) % 24
  } catch {
    return now.getUTCHours()
  }
}

/** "2:32 PM" on the phone's own clock. */
export function phoneClock(timeZone: string, at: Date): string {
  try {
    const [hour, minutes] = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: timeZone || "UTC" }).format(at).split(":")
    return hourWords(Number(hour), Number(minutes))
  } catch {
    return hourWords(at.getUTCHours(), at.getUTCMinutes())
  }
}

export function inQuietHours(settings: Pick<DatingSettings, "quietStart" | "quietEnd">, hour: number): boolean {
  return inHourWindow(settings.quietStart, settings.quietEnd, hour)
}

/**
 * The last midnight on the phone's own clock, as a moment. Worked out from
 * the hours, minutes and seconds the phone's clock reads now, so on the night
 * the clocks change it is an hour out, which only moves the daily count's
 * start by that hour once a year.
 */
export function phoneMidnight(timeZone: string, now: Date): Date {
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23", timeZone: timeZone || "UTC" }).formatToParts(now)
  } catch {
    parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23", timeZone: "UTC" }).formatToParts(now)
  }
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0)
  const intoDay = ((part("hour") % 24) * 3_600 + part("minute") * 60 + part("second")) * 1_000 + now.getUTCMilliseconds()
  return new Date(now.getTime() - intoDay)
}

/** Swipes on this app since midnight on its phone's clock. */
export async function swipesToday(owner: Pick<LimitOwner, "accountId" | "timeZone">, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(dateProfiles)
    .where(and(eq(dateProfiles.accountId, owner.accountId), eq(dateProfiles.sample, false), isNotNull(dateProfiles.swipedAt), gte(dateProfiles.swipedAt, phoneMidnight(owner.timeZone, now))))
  return row?.count ?? 0
}

/** The next midnight on the phone's own clock, when a day's count starts over. */
function nextMidnight(timeZone: string, now: Date): Date {
  return new Date(phoneMidnight(timeZone, now).getTime() + 24 * HOUR_MS)
}

/** Likes and Super Likes on this app since midnight on its phone's clock. */
export async function likesToday(owner: Pick<LimitOwner, "accountId" | "timeZone">, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(dateProfiles)
    .where(and(eq(dateProfiles.accountId, owner.accountId), eq(dateProfiles.sample, false), inArray(dateProfiles.swipe, ["like", "super"]), gte(dateProfiles.swipedAt, phoneMidnight(owner.timeZone, now))))
  return row?.count ?? 0
}

/**
 * The member's own Likes a day, once it is reached (part 21 of
 * "features/10"). It ends the AI's swiping only and is not one of the limits
 * below: the member's own Like on a card still goes through.
 */
export async function likesRefusal(owner: LimitOwner, settings: Pick<DatingSettings, "likesPerDay">, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<LimitRefusal | null> {
  if (settings.likesPerDay === null) return null
  const today = await likesToday(owner, db, now)
  if (today < settings.likesPerDay) return null
  const until = nextMidnight(owner.timeZone, now)
  return { limit: "likes", words: `${plural(today, "like")} today, the most you set. Allowed again at ${phoneClock(owner.timeZone, until)}.`, until }
}

/** When the quiet hours end, as a moment: the next time the phone's clock reads the end hour. */
function quietEndsAt(settings: Pick<DatingSettings, "quietEnd">, timeZone: string, now: Date): Date {
  const at = new Date(now.getTime())
  at.setUTCMinutes(0, 0, 0)
  for (let hours = 0; hours < 25; hours += 1) {
    const candidate = new Date(at.getTime() + hours * HOUR_MS)
    if (candidate > now && phoneHour(timeZone, candidate) === settings.quietEnd) return candidate
  }
  return new Date(now.getTime() + HOUR_MS)
}

/**
 * The gap after one swipe, between 4 and 9 seconds on Tinder and 8 and 20 on
 * Facebook. Worked out from the swipe itself, so asking twice gives the same
 * answer and the gap still varies from swipe to swipe.
 */
export function swipeGapAfter(profileId: string, app: AnyApp): number {
  const gap = swipeGap(app)
  const draw = Number.parseInt(sha256Hex(profileId).slice(0, 8), 16) / 0xffffffff
  return Math.round(gap.min + draw * (gap.max - gap.min))
}

/** Swipes on this app in the last hour, and the latest one. */
export async function recentSwipes(
  accountId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ lastHour: number; latest: { id: string; at: Date; oldestInHour: Date | null } | null }> {
  const since = new Date(now.getTime() - HOUR_MS)
  const inHour = await db
    .select({ id: dateProfiles.id, at: dateProfiles.swipedAt })
    .from(dateProfiles)
    .where(and(eq(dateProfiles.accountId, accountId), eq(dateProfiles.sample, false), isNotNull(dateProfiles.swipedAt), gt(dateProfiles.swipedAt, since)))
    .orderBy(desc(dateProfiles.swipedAt))
  const [latest] = inHour.length
    ? inHour
    : await db
        .select({ id: dateProfiles.id, at: dateProfiles.swipedAt })
        .from(dateProfiles)
        .where(and(eq(dateProfiles.accountId, accountId), eq(dateProfiles.sample, false), isNotNull(dateProfiles.swipedAt)))
        .orderBy(desc(dateProfiles.swipedAt))
        .limit(1)
  return {
    lastHour: inHour.length,
    latest: latest?.at ? { id: latest.id, at: latest.at, oldestInHour: inHour[inHour.length - 1]?.at ?? null } : null,
  }
}

/**
 * Messages of ours that went, or are going, from this app in the last hour,
 * and the oldest of them. A message written down already (`written`) has its
 * place in the hour, so for that one only those before it count: it never
 * stands in its own way, and neither do the others of one Send drafts. What
 * went in a chat app counts there, and never against the lead's dating app.
 */
export async function recentMessages(
  accountId: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  written = ""
): Promise<{ lastHour: number; oldest: Date | null }> {
  const since = new Date(now.getTime() - HOUR_MS)
  const rows = await db
    .select({ id: dateMessages.id, at: dateMessages.createdAt })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .leftJoin(dateChats, eq(dateChats.id, dateMessages.chatId))
    .where(
      and(
        or(and(isNull(dateMessages.chatId), eq(dateMatches.accountId, accountId)), eq(dateChats.accountId, accountId)),
        eq(dateMatches.sample, false),
        eq(dateMessages.direction, "out"),
        inArray(dateMessages.status, ["sending", "sent", "unsure"]),
        gt(dateMessages.createdAt, since)
      )
    )
    .orderBy(dateMessages.createdAt)
  const its = rows.find((row) => row.id === written)
  const counted = its ? rows.filter((row) => row.at < its.at) : rows
  return { lastHour: counted.length, oldest: counted[0]?.at ?? null }
}

/** How many more messages may go from this app in the hour. */
export async function recentMessagesLeft(accountId: string, perHour: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<number> {
  return perHour - (await recentMessages(accountId, db, now)).lastHour
}

/**
 * Whether a walk may run for this app now, or the limit that stops it in
 * words, with when it is allowed again. Quiet hours stop every walk; the
 * daily and hourly numbers stop swipes, the hourly one sends; the gap only
 * delays a swipe. A send names the message it was written down as (`written`).
 */
export async function walkRefusal(
  owner: LimitOwner,
  kind: WalkKind,
  settings: DatingSettings,
  db: CustomShellDb = defaultDb,
  now: Date = new Date(),
  written = ""
): Promise<LimitRefusal | null> {
  const { timeZone } = owner
  if (inQuietHours(settings, phoneHour(timeZone, now))) {
    const until = quietEndsAt(settings, timeZone, now)
    return {
      limit: "quiet",
      words: `Quiet hours on the phone, ${hourWords(settings.quietStart)} to ${hourWords(settings.quietEnd)}. Allowed again at ${phoneClock(timeZone, until)}.`,
      until,
    }
  }
  if (SWIPE_WALKS.includes(kind)) {
    const limits = swipeLimits(owner.app, settings)
    const today = await swipesToday(owner, db, now)
    if (today >= limits.perDay) {
      const until = nextMidnight(timeZone, now)
      return {
        limit: "day",
        words: `${plural(today, "swipe")} today, the most allowed. Allowed again at ${phoneClock(timeZone, until)}.`,
        until,
      }
    }
    const swipes = await recentSwipes(owner.accountId, db, now)
    if (swipes.lastHour >= limits.perHour && swipes.latest?.oldestInHour) {
      const until = new Date(swipes.latest.oldestInHour.getTime() + HOUR_MS)
      return {
        limit: "swipes",
        words: `${plural(swipes.lastHour, "swipe")} in the last hour, the most allowed. The next is allowed at ${phoneClock(timeZone, until)}.`,
        until,
      }
    }
    if (swipes.latest) {
      const until = new Date(swipes.latest.at.getTime() + swipeGapAfter(swipes.latest.id, owner.app))
      if (until > now) {
        const gap = swipeGap(owner.app)
        return {
          limit: "gap",
          words: `Swipes are kept ${gap.min / 1000} to ${gap.max / 1000} seconds apart. The next is allowed in ${Math.ceil((until.getTime() - now.getTime()) / 1000)} seconds.`,
          until,
        }
      }
    }
  }
  if (kind === "send-message" || kind === "send-photo") {
    const messages = await recentMessages(owner.accountId, db, now, written)
    if (messages.lastHour >= settings.messagesPerHour && messages.oldest) {
      const until = new Date(messages.oldest.getTime() + HOUR_MS)
      return {
        limit: "messages",
        words: `${plural(messages.lastHour, "message")} in the last hour, the most allowed. The next is allowed at ${phoneClock(timeZone, until)}.`,
        until,
      }
    }
  }
  return null
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`
}

/** Swipes and messages this hour, and swipes and likes today, for the Swiping card. */
export async function hourCounts(
  owner: Pick<LimitOwner, "accountId" | "timeZone">,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ swipes: number; messages: number; swipesToday: number; likesToday: number }> {
  const [swipes, messages, today, likes] = await Promise.all([
    recentSwipes(owner.accountId, db, now),
    recentMessages(owner.accountId, db, now),
    swipesToday(owner, db, now),
    likesToday(owner, db, now),
  ])
  return { swipes: swipes.lastHour, messages: messages.lastHour, swipesToday: today, likesToday: likes }
}

