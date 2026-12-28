import { columnKey } from "@/lib/travel/board"
import { daysBetween } from "@/lib/travel/dates"
import { pinnedIdeas } from "@/lib/travel/pinned-ideas"
import { readRunId } from "@/lib/travel/repeat-cards"

/**
 * What the trip page was opened on, or what was clicked open since (Travel
 * polish 5, parts 10 and 22): an activity, or a day from Open day plan. The
 * activity the page opens by itself, so the right panel isn't empty, is never
 * one, or every tab would open on Day 1 in the middle of a trip.
 */
export type LandOn = { activityId: string } | { day: number } | null

/** A day Jump to a day asked the List, the Calendar or Photos for, new each time, so the same day twice scrolls twice. */
export type DayJump = { day: number } | null

/**
 * The column a tab opens on, as its key: the day of that activity, or that
 * day, otherwise today's while the trip is on. Null opens at the start.
 */
export function landingColumn(
  landOn: LandOn | undefined,
  activities: readonly { id: string; day: number | null }[],
  days: number,
  today: number | null
): string | null {
  const inTrip = (day: number | null) => columnKey(day !== null && day <= days ? day : null)
  if (landOn && "day" in landOn && landOn.day <= days) return columnKey(landOn.day)
  const open = landOn && "activityId" in landOn ? activities.find((activity) => activity.id === landOn.activityId) : undefined
  if (open) return inTrip(open.day)
  const run = landOn && "activityId" in landOn ? readRunId(landOn.activityId) : null
  if (run && run.day <= days) return columnKey(run.day)
  return today === null ? null : columnKey(today)
}

const DAY_MARKS = '[data-day-column^="day-"], [data-day-heading^="day-"], [data-photos-heading^="day-"], [data-date]'

/**
 * The trip's day in view on the tab that shows (Travel features 9, parts 94
 * and 96): the Board's first whole column, and otherwise the day at the top of
 * the tab. Null on a tab that lists none.
 */
export function dayInView(startDate: string | null): number | null {
  const marks = [...document.querySelectorAll<HTMLElement>(DAY_MARKS)]
  const viewport = marks[0]?.closest<HTMLElement>("[data-radix-scroll-area-viewport]")
  if (!viewport) return null
  const box = viewport.getBoundingClientRect()
  const columns = marks[0].dataset.dayColumn !== undefined
  const left = pinnedIdeas(viewport)?.getBoundingClientRect().right ?? box.left
  const found = columns
    ? marks.find((mark) => mark.getBoundingClientRect().left >= left - 1)
    : // A heading a little way down the box is the one being read.
      marks.filter((mark) => mark.getBoundingClientRect().top <= box.top + 48).at(-1)
  const { dayColumn, dayHeading, photosHeading, date } = (found ?? marks.at(columns ? -1 : 0)!).dataset
  if (date) return startDate ? daysBetween(startDate, date) + 1 : null
  return Number((dayColumn ?? dayHeading ?? photosHeading)!.slice("day-".length))
}

/**
 * How large a box is drawn: under 1 while the window or dropdown around it is
 * still zooming in. A distance measured on screen is divided by it to be one
 * the box can scroll (Travel polish 8, parts 5 and 15).
 */
export function drawnScale(box: HTMLElement) {
  const drawn = box.getBoundingClientRect().height
  // `offsetHeight` is a whole number, so less than a pixel apart is rounding, which would add up down a long list.
  return drawn && box.offsetHeight && Math.abs(drawn - box.offsetHeight) >= 1 ? drawn / box.offsetHeight : 1
}

/**
 * Moves a tab's own scroll box, and only that, to show `target`. The browser's
 * `scrollIntoView` moves the page around the box too. With `onlyIfCut`, a target
 * already in view leaves the box where it is. `under` is the height of a row
 * that stays at the box's top, which the target has to clear.
 */
export function scrollBoxTo(box: HTMLElement | null, target: HTMLElement | null, { onlyIfCut = false, under = 0 } = {}) {
  if (!box || !target) return
  const from = box.getBoundingClientRect()
  const at = target.getBoundingClientRect()
  const top = from.top + under
  if (!onlyIfCut || at.top < top || at.bottom > from.bottom) box.scrollTop += (at.top - top) / drawnScale(box)
  if (at.left < from.left || at.right > from.right) box.scrollLeft += at.left - from.left
}
