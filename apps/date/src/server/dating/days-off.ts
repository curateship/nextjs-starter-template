import { and, eq, isNotNull, isNull, ne, or } from "drizzle-orm"

import { slotsInWords } from "@/lib/dating/date-slots"
import { dayAfter, phoneDay } from "@/lib/dating/phone-clock"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches } from "@/server/tinder/schema"
import { NO_DRAFT } from "@/server/tinder/store"

import { memberIsOwner, type DatingMember } from "./members"
import { keepMemberValues } from "./settings"
import { memberZone } from "./zone"

/**
 * The days the member is not free, marked on the Dates month (part 1 of
 * "features/14"). The AI offers no time on them; swiping and replies go on
 * (Tyler, 25 Dec 2026: "Only the evenings"). A date already set on one stays,
 * and so does its event in Google Calendar.
 */

/** Marks days as off, or as free again, and returns every day that is off. Days that passed are dropped. */
export async function markDaysOff(member: DatingMember, days: string[], off: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string[]> {
  const timeZone = await memberZone(member, db)
  // From yesterday, because the browser's day may still be the one before the phone's.
  const from = dayAfter(phoneDay(timeZone, now), -1)
  const { daysOff } = await keepMemberValues(
    member,
    (kept) => ({ daysOff: [...new Set([...kept.daysOff.filter((day) => !days.includes(day)), ...(off ? days : [])])].filter((day) => day >= from).sort() }),
    db,
    now
  )
  if (off) await dropOffersOf(days, member, timeZone, db, now)
  return daysOff
}

/** Drops the waiting drafts that offer one of these days, so the next pass writes them again with others. One being written just now goes too. */
async function dropOffersOf(days: string[], member: DatingMember, timeZone: string, db: CustomShellDb, now: Date): Promise<void> {
  const asksForATime = and(memberIsOwner(dateMatches, member), isNotNull(dateMatches.dateAcceptedAt), isNull(dateMatches.dateOutcome), or(isNull(dateMatches.dateAt), isNotNull(dateMatches.otherDayAt)))
  await db.update(dateMatches).set({ aiStartedAt: null }).where(and(asksForATime, isNotNull(dateMatches.aiStartedAt)))
  const drafts = await db
    .select()
    .from(dateMatches)
    .where(and(asksForATime, eq(dateMatches.draftNamesDay, true), ne(dateMatches.draft, "")))
  for (const match of drafts) {
    const offered = match.draftSlots ?? slotsInWords(`${match.draft}\n${match.draftEnglish}`, phoneDay(timeZone, match.draftMadeAt ?? now), [], false)
    if (!offered.some((slot) => days.includes(slot.day))) continue
    await db
      .update(dateMatches)
      // A follow-up is written once, so the one that goes is not counted.
      .set({ ...NO_DRAFT, ...(match.draftKind === "nudge" ? { nudgedAt: null, unaskedAt: null } : {}), updatedAt: now })
      .where(and(eq(dateMatches.id, match.id), eq(dateMatches.draft, match.draft)))
  }
}
