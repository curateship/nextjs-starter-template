import { and, eq, gt, inArray, isNotNull, isNull, lte, max, ne, or, sql } from "drizzle-orm"

import type { DateOutcome } from "@/lib/dating/options"
import { dayAfter, phoneDay, phoneMoment } from "@/lib/dating/phone-clock"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { phoneHour } from "@/server/tinder/limits"
import { dateChats, dateMatches, dateMessages } from "@/server/tinder/schema"
import { inTimeOrder, NO_DRAFT } from "@/server/tinder/store"

import { draftReply, makeDateBrief, NEXT_DATE, type AiDeps } from "./ai"
import type { DatingMember } from "./members"
import { moveAfterYes } from "./moves"
import { ownMatch } from "./owned"

/**
 * A date from the yes to how it went (task "features/10", Parts 1 to 4): the
 * draft that confirms it, the brief written again on its day, and the
 * member's answer afterwards. Changing its time and place is `setDatePlan` in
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
 * The morning of a date, for the leads one app answers: the brief is
 * written again from the whole chat, and the AI writes one draft that
 * confirms the date, which waits for Send. Each happens once for a date's
 * day, so a date moved to another day gets both again. Returns the chats it
 * wrote a confirming draft in, for the pass to leave alone.
 */
export async function dayOfDates(matchIds: string[], timeZone: string, db: CustomShellDb, now: Date, deps: AiDeps): Promise<Set<string>> {
  if (!matchIds.length) return new Set()
  // A confirming draft whose date has passed, or was cleared, says something no longer true.
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, updatedAt: now })
    .where(and(inArray(dateMatches.id, matchIds), eq(dateMatches.draftKind, "confirm"), ne(dateMatches.draft, ""), or(isNull(dateMatches.dateAt), lte(dateMatches.dateAt, now))))

  const ahead = await db
    .select()
    .from(dateMatches)
    .where(
      and(
        inArray(dateMatches.id, matchIds),
        eq(dateMatches.sample, false),
        isNotNull(dateMatches.dateAcceptedAt),
        isNull(dateMatches.dateOutcome),
        gt(dateMatches.dateAt, now),
        // One that wants another day is not briefed or confirmed for the old one (part 46 of "features/12").
        isNull(dateMatches.otherDayAt)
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

    if (match.confirmDay === day || match.flaggedReason || match.endedAt || match.movedToTextAt || match.aiOff || match.wantsMoveAt) continue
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
 * after this is a new date (`readChatNotes`). `note` is what they typed under
 * Anything to remember? (part 53 of "features/12"), which every later draft is
 * told. The caller brings the Google Calendar event into line (`syncDateEvent`).
 */
export async function setDateOutcome(member: DatingMember, matchId: string, outcome: DateOutcome, note: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.dateAcceptedAt) throw new Error(`${match.theirName} has not said yes to a date, so there is nothing to answer for.`)
  if (!match.dateOutcome && (!match.dateAt || match.dateAt > now)) throw new Error("This date has not happened yet.")
  const words = note.trim()
  if (words.length > 1_000) throw new Error("Keep the note under 1,000 characters.")
  const newest = await db
    .select({ chatId: dateMessages.chatId, position: max(dateMessages.position) })
    .from(dateMessages)
    .where(eq(dateMessages.matchId, match.id))
    .groupBy(dateMessages.chatId)
  const newestIn = (chatId: string | null) => newest.find((row) => row.chatId === chatId)?.position ?? 0
  const dropDraft = outcome === "no_spark" || match.draftKind === "confirm"
  await db
    .update(dateMatches)
    .set({
      dateOutcome: outcome,
      dateOutcomeAt: now,
      dateNote: words,
      // Changing the answer never forgets a yes that came after the first one.
      ...(match.dateOutcome ? {} : { yesAfter: newestIn(null) }),
      ...(outcome === "missed" ? { dateAt: null, datePlace: "", dateMap: "" } : {}),
      ...(dropDraft ? NO_DRAFT : {}),
      laterUntil: null,
      updatedAt: now,
    })
    .where(eq(dateMatches.id, match.id))
  // A yes said in a chat app before this answer is an old one too.
  if (!match.dateOutcome) {
    for (const { chatId, position } of newest) if (chatId) await db.update(dateChats).set({ yesAfter: position ?? 0 }).where(eq(dateChats.id, chatId))
  }
}

/**
 * "Yes, let's meet" (part 45 of "features/12"): they asked the member out, and
 * the member's click is the yes. The lead is under Date set, and the draft
 * that named no day is written again with the evenings to offer.
 */
export async function yesLetsMeet(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error("This is a sample, so nothing was changed.")
  if (match.dateAcceptedAt && !match.dateOutcome) return
  if (!match.askedOutAt) throw new Error(`${match.theirName} has not asked you out.`)
  await moveAfterYes(await sayYes(match, { line: match.askedOutLine, byHand: false }, db, now), db, now)
}

/** The yes on a lead, the member's own. After a date that went well, or never happened, it is for the next one, as a yes read off the chat is. */
export async function sayYes(match: typeof dateMatches.$inferSelect, yes: { line: string; byHand: boolean }, db: CustomShellDb, now: Date) {
  const [accepted] = await db
    .update(dateMatches)
    .set({
      dateAcceptedAt: now,
      dateAcceptedLine: yes.line,
      yesByHand: yes.byHand,
      askedOutAt: null,
      // One by hand agrees to no move, so a wish to move still waits for its answer.
      ...(yes.byHand ? {} : { wantsMoveAt: null }),
      ...(match.dateOutcome ? NEXT_DATE : {}),
      ...(match.dateOutcome === "well" ? { earlierDatesWell: match.earlierDatesWell + 1 } : {}),
      ...NO_DRAFT,
      // One being written just now is from before the yes.
      aiStartedAt: null,
      updatedAt: now,
    })
    .where(eq(dateMatches.id, match.id))
    .returning()
  return accepted
}

/**
 * Of these leads, the ones where the member's evenings were offered and
 * something came back since, in any chat: evenings offered on Tinder may be
 * answered on WhatsApp.
 */
export async function eveningsAnswered(matchIds: string[], db: CustomShellDb): Promise<Set<string>> {
  if (!matchIds.length) return new Set()
  const rows = await db
    .select({ matchId: dateMessages.matchId, chatId: dateMessages.chatId, direction: dateMessages.direction, position: dateMessages.position, sentAt: dateMessages.sentAt, createdAt: dateMessages.createdAt, offer: sql<boolean>`${dateMessages.namesDay} and ${dateMessages.status} = 'sent'` })
    .from(dateMessages)
    .where(and(inArray(dateMessages.matchId, matchIds), or(eq(dateMessages.direction, "in"), and(eq(dateMessages.namesDay, true), eq(dateMessages.status, "sent")))))
  const answered = new Set<string>()
  for (const matchId of new Set(rows.filter((row) => row.offer).map((row) => row.matchId))) {
    const said = inTimeOrder(rows.filter((row) => row.matchId === matchId))
    if (said[said.length - 1].direction === "in") answered.add(matchId)
  }
  return answered
}
