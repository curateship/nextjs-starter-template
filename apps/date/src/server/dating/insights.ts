import { and, asc, eq, gte, inArray, isNotNull, lt, ne, or, sql } from "drizzle-orm"

import { CHAT_APPS, DATING_APP_WORDS, passedForAge, type DatingApp } from "@/lib/dating/options"
import {
  CHAT_ENDS,
  dealbreakerLines,
  groupSuggestions,
  likeLineHint,
  typedDealbreaker,
  type ChatEnd,
  type ChatEnds,
  type HourNumbers,
  type LikeLineHint,
  type MovedNumbers,
  type PassReasons,
} from "@/lib/dating/insights"
import type { DatingRules } from "@/lib/dating/settings"
import { aiUsageMonthStart } from "@/server/ai/usage"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches, dateMessages, dateProfiles } from "@/server/tinder/schema"

import type { DatingAccount } from "./accounts"
import { DEAD_AFTER_MS } from "./chats"
import type { ScoreBand } from "./dashboard"
import { memberIsOwner, type DatingMember } from "./members"

/**
 * The counts behind Overview's Where chats end, Why cards get passed and Best
 * hours to swipe, the like line What's working suggests (task "features/10",
 * Parts 27 to 30), and After the move. Every app together, samples left out.
 */

/**
 * Every chat that ended, by the one thing that ended it. A chat has ended when
 * either side unmatched, when the AI read them as saying no, when a date had
 * no spark, or when the member's own message has had no answer for 30 days,
 * which is what Unmatch dead chats goes by. One moved to text, or that goes on
 * in a chat app, went well, so it is not here.
 */
export async function whereChatsEnd(accountIds: string[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ChatEnds> {
  if (!accountIds.length) return { total: 0, ends: [], suggestions: [] }
  const mine = and(inArray(dateMatches.accountId, accountIds), eq(dateMatches.sample, false))
  const quietSince = new Date(now.getTime() - DEAD_AFTER_MS)
  const newest = db
    .selectDistinctOn([dateMessages.matchId], { matchId: dateMessages.matchId, direction: dateMessages.direction, proposesDate: dateMessages.proposesDate })
    .from(dateMessages)
    .where(and(inArray(dateMessages.matchId, db.select({ id: dateMatches.id }).from(dateMatches).where(mine)), or(eq(dateMessages.direction, "in"), eq(dateMessages.status, "sent"))))
    .orderBy(dateMessages.matchId, sql`coalesce(${dateMessages.sentAt}, ${dateMessages.createdAt}) desc`, sql`${dateMessages.position} desc`)
    .as("newest")
  const goesOnElsewhere = sql`exists (select 1 from "date_chats" where "date_chats"."match_id" = ${dateMatches.id} and "date_chats"."left_at" is null and "date_chats"."unreachable_at" is null and "date_chats"."blocked_at" is null)`
  const [chats, messages] = await Promise.all([
    db
      .select({
        // One whose chat goes on in a chat app has not ended with the unmatch.
        unmatchedAt: sql<Date | null>`case when ${goesOnElsewhere} then null else ${dateMatches.unmatchedAt} end`.mapWith(dateMatches.unmatchedAt),
        unmatchedBy: dateMatches.unmatchedBy,
        endedAt: dateMatches.endedAt,
        endedBy: dateMatches.endedBy,
        movedToTextAt: dateMatches.movedToTextAt,
        outcome: dateMatches.dateOutcome,
        nudgedAt: dateMatches.nudgedAt,
        fromThem: dateMatches.messagesFromThem,
        fromUs: dateMatches.messagesFromUs,
        lastMessageAt: dateMatches.lastMessageAt,
        lastDirection: newest.direction,
        lastProposes: newest.proposesDate,
      })
      .from(dateMatches)
      .leftJoin(newest, eq(newest.matchId, dateMatches.id))
      .where(and(mine, or(isNotNull(dateMatches.unmatchedAt), isNotNull(dateMatches.endedAt), eq(dateMatches.dateOutcome, "no_spark"), lt(dateMatches.lastMessageAt, quietSince)))),
    // Only the chats where a date was suggested, whole, to count what came before each suggestion.
    db
      .select({
        matchId: dateMessages.matchId,
        direction: dateMessages.direction,
        proposesDate: dateMessages.proposesDate,
        at: dateMessages.createdAt,
        acceptedAt: dateMatches.dateAcceptedAt,
      })
      .from(dateMessages)
      .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
      .where(and(mine, isNotNull(dateMatches.dateProposedAt), or(eq(dateMessages.direction, "in"), eq(dateMessages.status, "sent"))))
      .orderBy(dateMessages.matchId, sql`coalesce(${dateMessages.sentAt}, ${dateMessages.createdAt})`, asc(dateMessages.position)),
  ])

  const counts = new Map<ChatEnd, number>()
  for (const chat of chats) {
    const end = endOf(chat)
    if (end) counts.set(end, (counts.get(end) ?? 0) + 1)
  }

  const byChat = new Map<string, typeof messages>()
  for (const message of messages) byChat.set(message.matchId, [...(byChat.get(message.matchId) ?? []), message])
  const suggestions = [...byChat.values()].flatMap((chat) => {
    let [them, us] = [0, 0]
    const asked: Array<{ each: number; at: Date }> = []
    for (const message of chat) {
      if (message.direction === "out" && message.proposesDate) asked.push({ each: Math.min(them, us), at: message.at })
      if (message.direction === "in") them += 1
      else us += 1
    }
    // The yes belongs to the last suggestion before it.
    const { acceptedAt } = chat[0]
    const answered = acceptedAt ? asked.filter((one) => one.at <= acceptedAt).length - 1 : -1
    return asked.map((one, index) => ({ each: one.each, yes: index === answered }))
  })
  return {
    total: [...counts.values()].reduce((sum, count) => sum + count, 0),
    ends: CHAT_ENDS.flatMap((end) => (counts.has(end) ? [{ end, count: counts.get(end) as number }] : [])),
    suggestions: groupSuggestions(suggestions),
  }
}

type EndedChat = {
  unmatchedAt: Date | null
  unmatchedBy: "member" | "them" | null
  endedAt: Date | null
  endedBy: "member" | null
  movedToTextAt: Date | null
  outcome: (typeof dateMatches.$inferSelect)["dateOutcome"]
  nudgedAt: Date | null
  fromThem: number
  fromUs: number
  lastDirection: "in" | "out" | null
  lastProposes: boolean | null
}

/** What ended one chat, or null for one that only waits on the member, moved to text, or went on after a date. */
function endOf(chat: EndedChat): ChatEnd | null {
  if (chat.outcome === "no_spark") return "no_spark"
  // One the member marked as over was not a no of theirs, so what was said last decides.
  if (chat.endedAt && chat.endedBy !== "member") return "no"
  if (chat.unmatchedAt && chat.unmatchedBy === "them") return "them"
  if (chat.movedToTextAt || chat.outcome === "well") return null
  if (chat.lastDirection !== "out") return chat.unmatchedAt ? "you" : null
  if (chat.lastProposes) return "date"
  if (chat.nudgedAt) return "follow_up"
  return chat.fromThem === 0 && chat.fromUs === 1 ? "opener" : "other"
}

/**
 * This month's passes, each under the one thing that decided it: the member,
 * then a rule, then a dealbreaker, then the score. A card that hit two
 * dealbreakers counts under the first the AI named, so the reasons add up.
 */
export async function whyPassed(accountIds: string[], dealbreakers: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<PassReasons> {
  if (!accountIds.length) return { total: 0, reasons: [] }
  const monthStart = new Date(`${aiUsageMonthStart(now)}T00:00:00Z`)
  // Grouped in the database, because the dashboard asks every few seconds and most passes are alike.
  const named = sql<string>`coalesce(${dateProfiles.aiDealbreakers} ->> 0, '')`
  const rows = await db
    .select({
      swipedBy: dateProfiles.swipedBy,
      aiFlags: dateProfiles.aiFlags,
      ruledOut: sql<boolean>`coalesce(${dateProfiles.aiScore} = 0, false)`,
      named,
      count: sql<number>`count(*)::int`,
    })
    .from(dateProfiles)
    .where(
      and(
        inArray(dateProfiles.accountId, accountIds),
        eq(dateProfiles.sample, false),
        eq(dateProfiles.swipe, "pass"),
        gte(dateProfiles.swipedAt, monthStart),
        // The pass it repeats has the reason.
        sql`not (${dateProfiles.aiFlags} ? 'passed_here')`
      )
    )
    .groupBy(dateProfiles.swipedBy, dateProfiles.aiFlags, sql`coalesce(${dateProfiles.aiScore} = 0, false)`, named)
  const lines = dealbreakerLines(dealbreakers)
  const counts = new Map<string, number>()
  for (const row of rows) {
    const has = (flag: (typeof row.aiFlags)[number]) => row.aiFlags.includes(flag)
    const words =
      row.swipedBy === "member"
        ? "Passed by you"
        : has("known_person")
          ? "People I know"
          : passedForAge({ aiScore: row.ruledOut ? 0 : null, aiFlags: row.aiFlags })
            ? "Outside your ages"
            : has("passed_elsewhere")
              ? "Passed on another app"
              : has("mutual_friends")
                ? "Mutual friends"
                : has("dealbreaker")
                  ? typedDealbreaker(row.named, lines) || "A dealbreaker"
                  : has("ai_declined")
                    ? "The AI would not read it"
                    : "A low score"
    counts.set(words, (counts.get(words) ?? 0) + row.count)
  }
  const reasons = [...counts].map(([words, count]) => ({ words, count })).sort((a, b) => b.count - a.count)
  return { total: reasons.reduce((sum, reason) => sum + reason.count, 0), reasons }
}

/**
 * After the move (part 57 of "features/12"): for each chat app, the leads who
 * moved there from a dating app, how many of them wrote there, and how many
 * have or had a date. One added by hand did not move, and samples are left out.
 */
export async function afterTheMove(member: DatingMember, db: CustomShellDb = defaultDb): Promise<MovedNumbers[]> {
  const dated = sql`(${dateMatches.dateAt} is not null or ${dateMatches.dateOutcome} in ('well', 'no_spark') or ${dateMatches.earlierDatesWell} > 0)`
  const rows = await db
    .select({
      app: dateChats.app,
      moved: sql<number>`count(*)::int`,
      answered: sql<number>`(count(*) filter (where ${dateChats.messagesFromThem} > 0))::int`,
      dates: sql<number>`(count(*) filter (where ${dated}))::int`,
    })
    .from(dateChats)
    .innerJoin(dateMatches, eq(dateMatches.id, dateChats.matchId))
    .where(and(memberIsOwner(dateChats, member), eq(dateMatches.sample, false), or(ne(dateChats.accountId, dateMatches.accountId), isNotNull(dateMatches.fromApp)), sql`${dateChats.messagesFromUs} + ${dateChats.messagesFromThem} > 0`))
    .groupBy(dateChats.app)
  return CHAT_APPS.flatMap((app) => rows.filter((row) => row.app === app))
}

/** A time zone the database can be given: the phone's, or UTC for one this server does not know. */
function knownZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timeZone || "UTC" })
    return timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

/** Likes by the hour of the day they were given, on each app's own phone's clock, and how many of those matched. */
export async function hourNumbers(apps: Array<{ accountId: string; timeZone: string }>, db: CustomShellDb = defaultDb): Promise<HourNumbers[]> {
  const byHour = new Map<number, HourNumbers>()
  await Promise.all(
    apps.map(async ({ accountId, timeZone }) => {
      const hour = sql<number>`extract(hour from ${dateProfiles.swipedAt} at time zone ${sql.raw(`'${knownZone(timeZone).replaceAll("'", "")}'`)})::int`
      const rows = await db
        .select({ hour, likes: sql<number>`count(distinct ${dateProfiles.id})::int`, matches: sql<number>`count(distinct ${dateMatches.profileId})::int` })
        .from(dateProfiles)
        .leftJoin(dateMatches, and(eq(dateMatches.profileId, dateProfiles.id), eq(dateMatches.sample, false)))
        .where(and(eq(dateProfiles.accountId, accountId), eq(dateProfiles.sample, false), inArray(dateProfiles.swipe, ["like", "super"]), isNotNull(dateProfiles.swipedAt)))
        .groupBy(hour)
      for (const row of rows) {
        const sofar = byHour.get(row.hour) ?? { hour: row.hour, likes: 0, matches: 0 }
        byHour.set(row.hour, { hour: row.hour, likes: sofar.likes + row.likes, matches: sofar.matches + row.matches })
      }
    })
  )
  return [...byHour.values()].sort((a, b) => a.hour - b.hour)
}

/** Every app's bands of scores added up, highest first. */
export function addBands(perApp: ScoreBand[][]): ScoreBand[] {
  const byFrom = new Map<number, ScoreBand>()
  for (const band of perApp.flat()) {
    const sofar = byFrom.get(band.from)
    byFrom.set(
      band.from,
      sofar
        ? { ...sofar, likes: sofar.likes + band.likes, matches: sofar.matches + band.matches, replied: sofar.replied + band.replied, datesWell: sofar.datesWell + band.datesWell }
        : band
    )
  }
  return [...byFrom.values()].sort((a, b) => b.from - a.from)
}

/** Each app whose like line sits in a band that matches far less than the one above it. The line is one app's Rule, so each app is asked by itself. */
export function likeLineHints(accounts: Array<Pick<DatingAccount, "app">>, rules: Array<Pick<DatingRules, "likeAbove">>, bands: ScoreBand[][]): LikeLineHint[] {
  const nameOf = (app: DatingApp) => (accounts.length > 1 ? DATING_APP_WORDS[app].name : "")
  return accounts.flatMap(({ app }, index) => likeLineHint(app, rules[index].likeAbove, bands[index], nameOf(app)) ?? [])
}
