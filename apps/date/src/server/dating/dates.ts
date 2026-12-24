import { and, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm"

import type { DateOutcome } from "@/lib/dating/options"
import { dayAfter, phoneDay, phoneMoment } from "@/lib/dating/phone-clock"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { phoneHour } from "@/server/tinder/limits"
import { dateMatches, dateMessages } from "@/server/tinder/schema"
import { NO_DRAFT } from "@/server/tinder/store"

import { draftReply, makeDateBrief, type AiDeps } from "./ai"
import type { DatingMember } from "./members"
import { ownMatch } from "./owned"

/**
 * A date from the yes to how it went (task "features/10", Parts 1 to 4): the
 * draft that confirms it, the brief written again on its day, and the
 * member's answer afterwards. Setting its time and place is `setDatePlan` in
 * `chats.ts`; only the member does that.
 */

/** The phone's hour a date is confirmed and its brief written again, on its day. */
const DAY_OF_HOUR = 9

/** A date before this hour is confirmed the evening before instead, at this hour (decided in Part 3). */
const EARLY_DATE_BEFORE = 11
const EVENING_BEFORE_HOUR = 18

/** When a date is confirmed: 9:00 on its day, or 18:00 the day before for one that starts early. */
export function confirmDueAt(dateAt: Date, timeZone: string): Date {
  const day = phoneDay(timeZone, dateAt)
  return phoneHour(timeZone, dateAt) < EARLY_DATE_BEFORE ? phoneMoment(timeZone, dayAfter(day, -1), EVENING_BEFORE_HOUR) : phoneMoment(timeZone, day, DAY_OF_HOUR)
}

/**
 * The morning of a date, for one app: the brief is written again from the
 * whole chat, and the AI writes one draft that confirms the date, which waits
 * for Send. Each happens once for a date's day, so a date moved to another
 * day gets both again. Returns the chats it wrote a confirming draft in, for
 * the pass to leave alone.
 */
export async function dayOfDates(accountId: string, timeZone: string, db: CustomShellDb, now: Date, deps: AiDeps): Promise<Set<string>> {
  // A confirming draft whose date has passed, or was cleared, says something no longer true.
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, updatedAt: now })
    .where(and(eq(dateMatches.accountId, accountId), eq(dateMatches.draftKind, "confirm"), ne(dateMatches.draft, ""), or(isNull(dateMatches.dateAt), lte(dateMatches.dateAt, now))))

  const ahead = await db
    .select()
    .from(dateMatches)
    .where(
      and(
        eq(dateMatches.accountId, accountId),
        eq(dateMatches.sample, false),
        isNull(dateMatches.unmatchedAt),
        isNotNull(dateMatches.dateAcceptedAt),
        isNull(dateMatches.dateOutcome),
        gt(dateMatches.dateAt, now)
      )
    )
  const written = new Set<string>()
  for (const match of ahead) {
    const dateAt = match.dateAt as Date
    const due = confirmDueAt(dateAt, timeZone)
    if (due > now) continue
    const day = phoneDay(timeZone, dateAt)

    // One made since the morning already holds the whole chat.
    if (match.briefDay !== day && match.briefMadeAt) {
      const [mine] = await db
        .update(dateMatches)
        .set({ briefDay: day })
        .where(and(eq(dateMatches.id, match.id), ne(dateMatches.briefDay, day)))
        .returning({ id: dateMatches.id })
      if (mine && match.briefMadeAt < due) {
        const outcome = await makeDateBrief(match.id, db, now, deps, true)
        // The cap stopped it before anything was paid for, so the next pass may still write it.
        if (outcome.status === "cap") await db.update(dateMatches).set({ briefDay: match.briefDay }).where(eq(dateMatches.id, match.id))
      }
    }

    if (match.confirmDay === day || match.flaggedReason || match.endedAt || match.movedToTextAt || match.aiOff) continue
    // Claimed before the AI is asked, so a second pass never writes a second one.
    const [claimed] = await db
      .update(dateMatches)
      .set({ confirmDay: day })
      .where(and(eq(dateMatches.id, match.id), ne(dateMatches.confirmDay, day)))
      .returning({ id: dateMatches.id })
    if (!claimed) continue
    const outcome = await draftReply(match.id, db, now, deps, { mode: "confirm" })
    if (outcome.status === "done") written.add(match.id)
    // Nothing was asked: another draft was being written, or the cap is reached.
    if (outcome.status === "busy" || outcome.status === "cap") await db.update(dateMatches).set({ confirmDay: match.confirmDay }).where(eq(dateMatches.id, match.id))
  }
  return written
}

/**
 * How the date went, in the member's word (Tyler, 24 Dec 2026: "Stays, AI
 * keeps drafting"). Went well keeps the chat going under Dated, No spark is
 * over and stops the AI, and Didn't happen clears the time and place and puts
 * the lead back under Chatting. The answer may be changed. A yes in a message
 * after this is a new date (`readChatNotes`). The caller brings the Google
 * Calendar event into line (`syncDateEvent`).
 */
export async function setDateOutcome(member: DatingMember, matchId: string, outcome: DateOutcome, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.dateAcceptedAt) throw new Error(`${match.theirName} has not said yes to a date, so there is nothing to answer for.`)
  if (!match.dateOutcome && (!match.dateAt || match.dateAt > now)) throw new Error("This date has not happened yet.")
  const [newest] = await db
    .select({ position: dateMessages.position })
    .from(dateMessages)
    .where(eq(dateMessages.matchId, match.id))
    .orderBy(desc(dateMessages.position))
    .limit(1)
  const dropDraft = outcome === "no_spark" || match.draftKind === "confirm"
  await db
    .update(dateMatches)
    .set({
      dateOutcome: outcome,
      dateOutcomeAt: now,
      // Changing the answer never forgets a yes that came after the first one.
      ...(match.dateOutcome ? {} : { yesAfter: newest?.position ?? 0 }),
      ...(outcome === "missed" ? { dateAt: null, datePlace: "" } : {}),
      ...(dropDraft ? NO_DRAFT : {}),
      laterUntil: null,
      updatedAt: now,
    })
    .where(eq(dateMatches.id, match.id))
}

/** Of these chats, the ones where the member's evenings were offered and something came back since. */
export async function eveningsAnswered(matchIds: string[], db: CustomShellDb): Promise<Set<string>> {
  if (!matchIds.length) return new Set()
  const rows = await db
    .select({
      matchId: dateMessages.matchId,
      answered: sql<boolean>`coalesce(max(${dateMessages.position}) filter (where ${dateMessages.direction} = 'in') > max(${dateMessages.position}) filter (where ${dateMessages.namesDay} and ${dateMessages.status} = 'sent'), false)`,
    })
    .from(dateMessages)
    .where(inArray(dateMessages.matchId, matchIds))
    .groupBy(dateMessages.matchId)
  return new Set(rows.filter((row) => row.answered).map((row) => row.matchId))
}
