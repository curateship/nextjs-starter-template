import { and, eq, gte, inArray, like, or, sql } from "drizzle-orm"

import { CHAT_APPS, DATING_APPS, isChatApp, pausedRefusal, type AnyApp } from "@/lib/dating/options"
import { aiUsageMonthStart } from "@/server/ai/usage"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellAiUsageEvents } from "@/server/schema"
import { dateMatches } from "@/server/tinder/schema"

import { everythingPaused, pauseOn, type DatingMember } from "./members"
import { datingCallDollars, isDatingModel } from "./model"
import { dateAccounts } from "./schema"

/**
 * What Date's AI has cost the member this month, on every app together,
 * against their one spend cap (Tyler, 23 Dec 2026: "One cap for everything").
 *
 * Every call goes through the shell's usage meter (`runAiCall`), like every AI
 * call in the app, tagged with a feature name starting "dating-". There is no
 * second table of Date's own: the cap is the meter's rows for those features,
 * priced from their tokens with Date's model prices (`model.ts`), because the
 * shell's price list does not have the models yet and records them at $0.
 * Each call names its site and its app in the meter's `metadata`
 * (`workspaceId`, `app`), since the shell's table has no columns of Date's
 * own. A deleted app's spend this month still counts: it was spent.
 */

/** Whose AI call it is: the member, and the app it is for. A card, a chat or an own profile row is one. */
export type SpendOwner = DatingMember & { accountId: string }

/** Every feature name Date's AI calls are recorded under starts with this. */
export const DATING_FEATURE_PREFIX = "dating-"

/** This month's spend in dollars: all of it, and each app's part, in the apps' own order. An app that spent nothing is left out. */
export type MonthSpend = { dollars: number; byApp: Array<{ app: AnyApp; dollars: number }> }

function toTenthOfCent(dollars: number): number {
  return Math.round(dollars * 10_000) / 10_000
}

export async function monthSpend(member: DatingMember, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<MonthSpend> {
  const events = customShellAiUsageEvents
  // Added up in the database, because every AI call and every look at the dashboard asks.
  const app = sql<string | null>`${events.metadata}->>'app'`
  const rows = await db
    .select({
      app,
      model: events.model,
      inputTokens: sql<number>`sum(${events.inputTokens})::float8`,
      outputTokens: sql<number>`sum(${events.outputTokens})::float8`,
      costCents: sql<number>`sum(${events.costCents})::float8`,
    })
    .from(events)
    .where(
      and(
        eq(events.userId, member.userId),
        eq(events.monthStart, aiUsageMonthStart(now)),
        like(events.feature, `${DATING_FEATURE_PREFIX}%`),
        sql`${events.metadata}->>'workspaceId' = ${member.workspaceId}`
      )
    )
    .groupBy(app, events.model)
  let dollars = 0
  const byApp = new Map<string | null, number>()
  for (const row of rows) {
    const cost = isDatingModel(row.model) ? datingCallDollars(row.model, row.inputTokens, row.outputTokens) : row.costCents / 100
    dollars += cost
    byApp.set(row.app, (byApp.get(row.app) ?? 0) + cost)
  }
  return {
    dollars: toTenthOfCent(dollars),
    byApp: [...DATING_APPS, ...CHAT_APPS].flatMap((name) => (byApp.get(name) ? [{ app: name, dollars: toTenthOfCent(byApp.get(name) as number) }] : [])),
  }
}

/** This month's spend has reached the cap, in words, or null. */
async function capReached(member: DatingMember, capDollars: number, db: CustomShellDb, now: Date): Promise<string | null> {
  const { dollars } = await monthSpend(member, db, now)
  if (dollars < capDollars) return null
  return `Spend cap reached, $${capDollars} this month across your apps. The AI starts again on the 1st, or when the cap is raised in the Dating settings.`
}

/**
 * Why the AI may not spend for this app now, in words, or null while it may:
 * the app or everything is paused (Tyler, 20 Oct 2026: Pause stops "AI spend
 * until Resume", by hand as well as on its own), or this month's spend on
 * every app together has reached the cap. Every Dating AI call about one app
 * asks this first.
 */
export async function aiSpendStopped(owner: SpendOwner, capDollars: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string | null> {
  const paused = await pauseOn(owner.accountId, db)
  if (paused) return pausedRefusal(paused)
  return capReached(owner, capDollars, db, now)
}

/** The same for a call about every app at once, which only Pause everything and the cap stop. */
export async function memberSpendStopped(member: DatingMember, capDollars: number, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string | null> {
  if ((await everythingPaused(member, db)).at) return pausedRefusal("everything")
  return capReached(member, capDollars, db, now)
}

/**
 * What a match and a date cost this month: this month's AI spend divided by
 * the matches made this month and the dates agreed this month. A count of
 * none gives no figure rather than dividing by zero. The month is the meter's
 * own, which starts on the 1st in UTC. Sample chats are not counted, and a lead
 * added by hand is no match, though their date is a date.
 */
export type MatchCost = { dollars: number; matches: number; dates: number; perMatch: number | null; perDate: number | null }

/** Whether this lead matched on a dating app, rather than being added by hand (part 18 of "features/12"). One whose dating app was deleted keeps the app they came from. */
export function matchedOnApp(lead: { fromApp: AnyApp | null; app: AnyApp }): boolean {
  return lead.fromApp !== null || !isChatApp(lead.app)
}

/** Dollars over a count, to the cent, or null for a count of none. */
export function dollarsEach(dollars: number, count: number): number | null {
  return count > 0 ? Math.round((dollars / count) * 100) / 100 : null
}

/** A spend set against the matches and dates of the apps it was for. */
export async function monthMatchCost(dollars: number, accountIds: string[], db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<MatchCost> {
  if (!accountIds.length) return { dollars, matches: 0, dates: 0, perMatch: null, perDate: null }
  const monthStart = new Date(`${aiUsageMonthStart(now)}T00:00:00Z`)
  const rows = await db
    .select({ matchedAt: dateMatches.matchedAt, acceptedAt: dateMatches.dateAcceptedAt, fromApp: dateMatches.fromApp, app: dateAccounts.app })
    .from(dateMatches)
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
    .where(and(inArray(dateMatches.accountId, accountIds), eq(dateMatches.sample, false), or(gte(dateMatches.matchedAt, monthStart), gte(dateMatches.dateAcceptedAt, monthStart))))
  const matches = rows.filter((row) => matchedOnApp(row) && row.matchedAt >= monthStart).length
  const dates = rows.filter((row) => row.acceptedAt !== null && row.acceptedAt >= monthStart).length
  return { dollars, matches, dates, perMatch: dollarsEach(dollars, matches), perDate: dollarsEach(dollars, dates) }
}
