import * as React from "react"

import type { ProgramViewProps } from "@/components/fitness/dashboard/view-props"
import type { DayExercise, Idea, WeekDay } from "@/lib/api/fitness/programs"
import { cardFits, type Board, type BoardFilters } from "@/lib/fitness/board"
import { weekOrder, weekdayOf } from "@/lib/fitness/dates"

type Page = ProgramViewProps["page"]

/** The program's exercises by id. */
export function useLibrary(page: Page) {
  return React.useMemo(() => new Map(page.exercises.map((exercise) => [exercise.id, exercise])), [page.exercises])
}

/** What an id on the Board is: an exercise on a day, an idea, or nothing any more. */
export function findOnBoard(page: Page, id: string | undefined): { day: WeekDay; row: DayExercise } | { idea: Idea } | null {
  if (!id) return null
  for (const day of page.week) {
    const row = day.exercises.find((entry) => entry.id === id)
    if (row) return { day, row }
  }
  const idea = page.ideas.find((entry) => entry.id === id)
  return idea ? { idea } : null
}

/** The week's rows and ideas that the search and Filter leave, today's first, then Monday on. */
export function shownOnBoard({ page, search }: Pick<ProgramViewProps, "page" | "search">, ideas = true): string[] {
  const library = new Map(page.exercises.map((exercise) => [exercise.id, exercise]))
  const today = weekdayOf(page.today)
  const turn = (day: WeekDay) => (day.weekday === today ? -1 : weekOrder(day.weekday))
  const fits = (row: { id: string; exerciseId: string; sets: number }, done: number | null) =>
    cardFits({ sets: row.sets, done }, library.get(row.exerciseId), search)
  return [
    ...[...page.week]
      .sort((a, b) => turn(a) - turn(b))
      .flatMap((day) => day.exercises.filter((row) => fits(row, page.weekSets[row.id] ?? 0))),
    ...(ideas ? page.ideas.filter((idea) => fits(idea, null)) : []),
  ].map((row) => row.id)
}

export const isFiltered = ({ find, part, sets }: BoardFilters) => Boolean(find || part || sets)

/**
 * The Board as the last drops left it, so a dropped card stays put while its
 * save and the reload run. `hold` draws a drop until `save` ends: by then the
 * reloaded page has it, or a refused save lets the old place show again. Each
 * drop says where things end up, so one drawn over a page that already has it
 * changes nothing, and two drops can save at once.
 */
export function useDropped(page: Page) {
  const [drops, setDrops] = React.useState<readonly ((board: Board) => Board)[]>([])
  const board = React.useMemo(
    () => drops.reduce((now, drop) => drop(now), { week: page.week, ideas: page.ideas } as Board),
    [drops, page.ideas, page.week]
  )
  function hold(drop: (board: Board) => Board, save: () => Promise<unknown>) {
    setDrops((was) => [...was, drop])
    // A transition, like the router's own, so the drop never goes before the reloaded page is drawn.
    const letGo = () => React.startTransition(() => setDrops((was) => was.filter((each) => each !== drop)))
    void save().then(letGo, letGo)
  }
  return { board, hold }
}
