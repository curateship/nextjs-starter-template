import { and, eq, gte, inArray, sql } from "drizzle-orm"

import { DATING_APP_WORDS, type DatingApp } from "@/lib/dating/options"
import { aiUsageMonthStart } from "@/server/ai/usage"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"

import type { DatingAccount } from "./accounts"
import { monthMatchCost, type MonthSpend } from "./spend"

/**
 * Compare apps (part 23 of "facebook/01-facebook-dating"): the member's apps
 * side by side for this month, on Overview: likes, matches out of 100 likes,
 * how many matches replied, dates agreed, and the AI's dollars per match.
 * Samples are left out.
 *
 * Move hours to the app that works (part 24): when two apps both have enough
 * likes this month and one gets clearly more matches out of 100, the
 * dashboard suggests giving it more swiping hours. Only a suggestion; nothing
 * changes by itself.
 */

/** An app needs this many likes this month before its numbers mean anything. */
const COMPARE_NEEDS_LIKES = 20

/** The suggestion needs this many likes on each app, and the better one this many times the other's matches out of 100, and two more. */
const MOVE_HOURS_NEEDS_LIKES = 100
const MOVE_HOURS_TIMES = 1.5
const MOVE_HOURS_MORE = 2

export type AppNumbers = {
  app: DatingApp
  likes: number
  matches: number
  /** Matches out of 100 likes, rounded; null under `COMPARE_NEEDS_LIKES` likes. */
  perHundred: number | null
  replied: number
  dates: number
  dollars: number
  perMatch: number | null
}

/** The app with more matches out of 100 likes, and the one with fewer. */
type MoveHours = { better: AppNumbers; worse: AppNumbers }

/** Each app's numbers, and the suggestion to move hours when there is one: the app it is about, and the words. */
export type Comparison = { rows: AppNumbers[]; moveHours: { to: DatingApp; words: string } | null }

/** Every app's numbers this month, and the suggestion when there is one. Empty for a member with one app. */
export async function compareApps(accounts: DatingAccount[], spent: MonthSpend["byApp"], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Comparison> {
  if (accounts.length < 2) return { rows: [], moveHours: null }
  const monthStart = new Date(`${aiUsageMonthStart(now)}T00:00:00Z`)
  const ids = accounts.map((account) => account.id)
  const [likes, matches] = await Promise.all([
    db
      .select({ accountId: dateProfiles.accountId, count: sql<number>`count(*)::int` })
      .from(dateProfiles)
      .where(and(inArray(dateProfiles.accountId, ids), eq(dateProfiles.sample, false), inArray(dateProfiles.swipe, ["like", "super"]), gte(dateProfiles.swipedAt, monthStart)))
      .groupBy(dateProfiles.accountId),
    db
      .select({
        accountId: dateMatches.accountId,
        count: sql<number>`count(*)::int`,
        replied: sql<number>`(count(*) filter (where ${dateMatches.messagesFromThem} > 0))::int`,
      })
      .from(dateMatches)
      .where(and(inArray(dateMatches.accountId, ids), eq(dateMatches.sample, false), gte(dateMatches.matchedAt, monthStart)))
      .groupBy(dateMatches.accountId),
  ])
  const costs = await Promise.all(accounts.map((account) => monthMatchCost(spent.find((part) => part.app === account.app)?.dollars ?? 0, [account.id], db, now)))
  const rows: AppNumbers[] = []
  for (const [index, account] of accounts.entries()) {
    const cost = costs[index]
    const liked = likes.find((row) => row.accountId === account.id)?.count ?? 0
    const matched = matches.find((row) => row.accountId === account.id)
    rows.push({
      app: account.app,
      likes: liked,
      matches: matched?.count ?? 0,
      perHundred: liked >= COMPARE_NEEDS_LIKES ? Math.round(((matched?.count ?? 0) / liked) * 100) : null,
      replied: matched?.replied ?? 0,
      dates: cost.dates,
      dollars: cost.dollars,
      perMatch: cost.perMatch,
    })
  }
  const move = suggestMoveHours(rows)
  return { rows, moveHours: move ? { to: move.better.app, words: moveHoursWords(move) } : null }
}

/** The suggestion, when two apps both have enough likes and one clearly gets more matches out of 100. */
function suggestMoveHours(rows: AppNumbers[]): MoveHours | null {
  const ready = rows.filter((row) => row.likes >= MOVE_HOURS_NEEDS_LIKES && row.perHundred !== null)
  if (ready.length < 2) return null
  const sorted = [...ready].sort((a, b) => (b.perHundred as number) - (a.perHundred as number))
  const [better, worse] = [sorted[0], sorted[sorted.length - 1]]
  const high = better.perHundred as number
  const low = worse.perHundred as number
  if (high < low * MOVE_HOURS_TIMES || high < low + MOVE_HOURS_MORE) return null
  return { better, worse }
}

/** "Facebook Dating made 9 matches out of 100 likes this month, Tinder 4. Give Facebook Dating more hours?" */
function moveHoursWords(move: MoveHours): string {
  const name = (side: MoveHours["better"]) => DATING_APP_WORDS[side.app].name
  return `${name(move.better)} made ${move.better.perHundred} matches out of 100 likes this month, ${name(move.worse)} ${move.worse.perHundred}. Give ${name(move.better)} more hours?`
}
