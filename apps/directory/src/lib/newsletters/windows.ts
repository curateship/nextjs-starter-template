import { addDays } from "@/lib/events/event-repeat"
import { eventDateWindow } from "@/lib/events/events-page"
import { formatEventMonthDay, formatEventShortDay } from "@/lib/events/event-time"
import { LOOK_AHEAD, type BlockFrom } from "@/lib/newsletters/block-types"
import { momentOnSiteDay, siteDay } from "@/lib/posts/site-day"

/**
 * Which days each block of a newsletter looks at (task newsletters/01, Parts 12,
 * 27 and 28). Pure, so a template's view, a test and a real draft always pick
 * from the same days.
 */

const DAY_MS = 24 * 60 * 60 * 1000

/** What "since the last sent newsletter" means while none has been sent. */
const FIRST_ISSUE_DAYS = 7

export type IssueDates = {
  /** The moment it is written. */
  at: Date
  timeZone: string
  /** The site's own day at that moment. */
  today: string
  /**
   * When the last sent newsletter was **written**, or null while none was sent.
   * Not when it finished sending: something published between the two would be
   * in neither issue. A place in the last one never comes back because of it,
   * because Never repeat leaves it out.
   */
  lastWritten: Date | null
  /** The days picked in Write a draft, both included, or null for "since the last sent newsletter". */
  chosen: { from: string; to: string } | null
}

export type BlockWindow =
  | { ahead: true; from: string; to: string }
  | { ahead: false; from: Date; to: Date; /** "Dec 26", the day it starts. */ since: string }

export const issueDates = (
  at: Date,
  timeZone: string,
  lastWritten: Date | null,
  chosen: IssueDates["chosen"] = null
): IssueDates => ({ at, timeZone, today: siteDay(timeZone, at), lastWritten, chosen })

/** From when a newsletter written now covers, for its Details. */
export function coveredFrom(dates: IssueDates): Date {
  if (dates.chosen) return momentOnSiteDay(dates.timeZone, dates.chosen.from, "00:00")
  return dates.lastWritten ?? new Date(dates.at.getTime() - FIRST_ISSUE_DAYS * DAY_MS)
}

/** Up to when: the end of the last day picked, or the moment it is written. */
export function coveredTo(dates: IssueDates): Date {
  if (!dates.chosen) return dates.at
  return new Date(momentOnSiteDay(dates.timeZone, addDays(dates.chosen.to, 1), "00:00").getTime() - 1)
}

const isAhead = (from: BlockFrom) => (LOOK_AHEAD as readonly string[]).includes(from)

/**
 * The days a block looks at.
 *
 * - **Days picked in Write a draft win on blocks that look ahead,** so a draft
 *   for a long weekend holds only that weekend's events.
 * - **They win on blocks that look back once the first of them has come.** Days
 *   still ahead hold nothing published yet, and would empty every such block,
 *   so those keep their own From when.
 */
export function blockWindow(from: BlockFrom, dates: IssueDates): BlockWindow {
  const { at, today, timeZone, chosen } = dates
  if (isAhead(from)) {
    if (chosen && chosen.to >= today) return { ahead: true, from: chosen.from, to: chosen.to }
    if (from === "weekend") {
      const weekend = eventDateWindow({ when: "weekend" }, today)
      return { ahead: true, from: weekend?.from ?? today, to: weekend?.to ?? today }
    }
    return { ahead: true, from: today, to: addDays(today, from === "next14" ? 13 : 6) }
  }
  const back = (start: Date, to: Date = at): BlockWindow => ({ ahead: false, from: start, to, since: formatEventMonthDay(siteDay(timeZone, start)) })
  if (chosen && chosen.from <= today) {
    const to = coveredTo(dates)
    return back(coveredFrom(dates), to < at ? to : at)
  }
  if (from === "since") return back(coveredFrom({ ...dates, chosen: null }))
  return back(new Date(at.getTime() - Number(from) * DAY_MS))
}

/** "Dec 18 to Dec 30", the days a newsletter covers. */
export function coversText(from: Date, to: Date, timeZone: string): string {
  const [first, last] = [siteDay(timeZone, from), siteDay(timeZone, to)]
  return first === last ? formatEventShortDay(first) : `${formatEventMonthDay(first)} to ${formatEventMonthDay(last)}`
}
