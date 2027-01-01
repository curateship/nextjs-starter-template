/**
 * What a program's dashboard keeps in its address, so a link, a bell notice
 * or a reload opens the same view, weekday and picked item.
 *
 * - `view`: the middle panel's tab. Unset means Board, or Day with a weekday.
 * - `day`: the weekday the Day view shows, 0 = Sunday. Unset means today's.
 * - `open`: what is open in the right panel. Its kind follows the view: an
 *   exercise of the week, an idea, a calendar date, a workout, a lift or a photo day.
 * - The Board's and the List's search and Filter (`board.ts`).
 * - `workout`: a workout being logged. While it is set, the middle panel is
 *   the live workout and the right panel its current exercise.
 * - `at`: the lift open on the right of a workout being logged, "pos-2". It
 *   is kept apart from `open`, so a dashboard remembered mid-workout never
 *   comes back asking for "pos-2" as a date or a workout.
 * - `find`: what is searched for in Progress's records or among Photos' days.
 *   Another tab starts without it.
 * - `compare`: two photo days side by side, "idA,idB".
 * - `new`: "photo-day" opens New photo day on Photos, for the photo day
 *   reminder's link. Closing it takes it out of the address.
 * - History's search, filters and grouping (`history-filters.ts`).
 */

import { readBoardFilters, type BoardFilters } from "@/lib/fitness/board"
import { HISTORY_FILTER_MAX, readHistoryFilters, type HistoryFilters } from "@/lib/fitness/history-filters"

export const PROGRAM_VIEWS = ["board", "list", "day", "calendar", "history", "progress", "photos"] as const
export type ProgramView = (typeof PROGRAM_VIEWS)[number]

export const PROGRAM_VIEW_LABELS: Record<ProgramView, string> = {
  board: "Board",
  list: "List",
  day: "Day",
  calendar: "Calendar",
  history: "History",
  progress: "Progress",
  photos: "Photos",
}

/** The tab an address opens. The route, the page and every change of address ask here, so they never disagree. */
export function programView(search: { view?: unknown; day?: unknown }): ProgramView {
  if ((PROGRAM_VIEWS as readonly unknown[]).includes(search.view)) return search.view as ProgramView
  // A link made before the Board names a weekday and no tab, and meant Day.
  return search.day === undefined ? "board" : "day"
}

/** What the Board's and the List's saved views are kept under, with the program's id. */
export const BOARD_VIEW_KIND = "fitness-board"

export type ProgramSearch = HistoryFilters & BoardFilters & {
  view?: ProgramView
  day?: number
  open?: string
  workout?: string
  at?: string
  find?: string
  compare?: string
  new?: "photo-day"
}

const ID = /^[\w-]{1,36}$/

export function readProgramSearch(search: Record<string, unknown>): ProgramSearch {
  const id = (value: unknown) => (typeof value === "string" && ID.test(value) ? value : undefined)
  const view = search.view === undefined ? undefined : PROGRAM_VIEWS.find((known) => known === search.view)
  const dayNumber = typeof search.day === "string" ? Number(search.day) : search.day
  const day =
    typeof dayNumber === "number" && Number.isInteger(dayNumber) && dayNumber >= 0 && dayNumber <= 6
      ? dayNumber
      : undefined
  const compare =
    typeof search.compare === "string" && /^[\w-]{1,36},[\w-]{1,36}$/.test(search.compare) ? search.compare : undefined
  const result: ProgramSearch = {
    view,
    day,
    open: id(search.open),
    workout: id(search.workout),
    at: typeof search.at === "string" && /^pos-\d{1,3}$/.test(search.at) ? search.at : undefined,
    find: typeof search.find === "string" && search.find.trim() ? search.find.slice(0, HISTORY_FILTER_MAX) : undefined,
    compare,
    new: search.new === "photo-day" ? "photo-day" : undefined,
    ...readHistoryFilters(search),
    ...readBoardFilters(search),
  }
  for (const key of Object.keys(result) as (keyof ProgramSearch)[]) {
    if (result[key] === undefined) delete result[key]
  }
  return result
}
