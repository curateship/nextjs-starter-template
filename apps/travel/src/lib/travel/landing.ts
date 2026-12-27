import { columnKey } from "@/lib/travel/board"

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
  return today === null ? null : columnKey(today)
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
