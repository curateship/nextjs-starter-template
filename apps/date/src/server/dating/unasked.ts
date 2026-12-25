import { dayAfter, phoneDay } from "@/lib/dating/phone-clock"
import type { dateMatches } from "@/server/tinder/schema"

import type { DraftOptions } from "./ai"

/**
 * What the AI may write when the last message is ours (parts 31, 38, 39, 47
 * and 49 of task "features/12"). Between two messages of theirs it starts only
 * one of these, which `draftReply` checks, and the one tied to a day wins over
 * the follow-up. The draft that confirms a date is not one of them
 * (`dates.ts`).
 */

type MatchRow = typeof dateMatches.$inferSelect

const DAY_MS = 86_400_000

/** A chat whose newest message is ours, unanswered this long, gets its one follow-up. Tyler's choice, 18 Oct 2026. */
export const NUDGE_AFTER_MS = 3 * DAY_MS

/** A date this far off gets one light message once both sides were quiet for two days (part 47). */
const WARM_WHEN_AHEAD_MS = 3 * DAY_MS
const WARM_AFTER_MS = 2 * DAY_MS

/** The message after a good date is for the day after it: later than this it is not written (part 49). */
const AFTER_DATE_WITHIN_MS = DAY_MS

/** A second date is suggested from three days after Went well, for a week, once the chat was quiet for a day. */
const SECOND_FROM_MS = 3 * DAY_MS
const SECOND_UNTIL_MS = 10 * DAY_MS

/** Something of theirs due in the next few days: the follow-up leaves its one message for that. */
const DAYS_LEFT_FOR_AN_EVENT = 4

/** Whether the message after a date is due: it went well, the member said so today, and nobody has written since the date. */
export function afterDateIsDue(match: MatchRow, lastAt: Date | null, now: Date): boolean {
  const { dateOutcome, dateOutcomeAt, dateAt, afterDateAt } = match
  if (dateOutcome !== "well" || !dateOutcomeAt || !dateAt || now.getTime() - dateOutcomeAt.getTime() > AFTER_DATE_WITHIN_MS) return false
  return (!afterDateAt || afterDateAt < dateAt) && (!lastAt || lastAt <= dateAt)
}

/** The message to start in a chat whose last one is ours, or null. */
export function unaskedDraft(match: MatchRow, lastAt: Date, timeZone: string, now: Date): Pick<DraftOptions, "mode" | "event"> | null {
  const quietFor = now.getTime() - lastAt.getTime()
  const today = phoneDay(timeZone, now)
  // Not a second message on a day they already got one.
  const event = match.comingUp.find((each) => !each.asked && dayAfter(each.day) === today)
  if (event && phoneDay(timeZone, lastAt) < today) return { mode: "event", event }
  const { dateAt, dateOutcome, dateOutcomeAt, secondDateAt } = match
  // Nothing warm about a date they can't make, while another day is being agreed.
  if (dateAt && !dateOutcome && !match.otherDayAt && dateAt.getTime() - now.getTime() >= WARM_WHEN_AHEAD_MS && quietFor >= WARM_AFTER_MS && match.warmDay !== phoneDay(timeZone, dateAt)) return { mode: "warm" }
  if (dateOutcome === "well" && dateOutcomeAt && (!secondDateAt || secondDateAt < dateOutcomeAt) && quietFor >= DAY_MS) {
    const since = now.getTime() - dateOutcomeAt.getTime()
    if (since >= SECOND_FROM_MS && since <= SECOND_UNTIL_MS) return { mode: "second" }
  }
  const eventSoon = match.comingUp.some((each) => !each.asked && each.day >= today && each.day <= dayAfter(today, DAYS_LEFT_FOR_AN_EVENT))
  if (!match.nudgedAt && !eventSoon && quietFor >= NUDGE_AFTER_MS) return { mode: "nudge" }
  return null
}
