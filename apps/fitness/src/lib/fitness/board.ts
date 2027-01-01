import type { DayExercise, Idea, WeekDay } from "@/lib/api/fitness/programs"
import { measureOf } from "@/lib/fitness/calisthenics"
import { orderByBodyPart } from "@/lib/fitness/day-order"
import { BODY_PART_LABELS, bodyPartOf, type BodyPart } from "@/lib/fitness/exercise-catalog"

/**
 * The Board's own sums: where a card or a day ends up before the server has
 * answered, and what its search and Filter leave. No drawing and no reading.
 */
export type Board = { week: readonly WeekDay[]; ideas: readonly Idea[] }

/** A column, and the card the moved ones go before. With none they go at its end. */
export type BoardPlace = { weekday: number | null; beforeId: string | null }

type MusclesOf = (exerciseId: string) => readonly string[]

const asCard = (idea: Idea): DayExercise => ({ ...idea, position: 0, groupKey: null, missStreak: 0, goodStreak: 0 })

const asIdea = ({ id, exerciseId, sets, reps, repsMin, repsMax, weightKg, restSeconds }: DayExercise): Idea => ({
  id, exerciseId, sets, reps, repsMin, repsMax, weightKg, restSeconds,
})

/** These cards, each with the rest of its superset, in the order the Board has them. Supersets move together. */
export function withSupersets(week: Board["week"], ids: readonly string[]): string[] {
  return week.flatMap(({ exercises }) => {
    const groups = new Set(exercises.filter((row) => ids.includes(row.id)).map((row) => row.groupKey))
    return exercises.filter((row) => ids.includes(row.id) || (row.groupKey !== null && groups.has(row.groupKey))).map((row) => row.id)
  })
}

/**
 * The Board with these cards at a place, by the rules the server saves them
 * with: a superset goes whole, a day stays in body part order, and a rest day
 * becomes a workout named after the card's body part. It says where they end
 * up rather than how far they went, so drawing it over a Board that already
 * has it changes nothing.
 */
export function withCardsAt(board: Board, ids: readonly string[], place: BoardPlace, musclesOf: MusclesOf): Board {
  const moving = new Set([...withSupersets(board.week, ids), ...board.ideas.filter((idea) => ids.includes(idea.id)).map((idea) => idea.id)])
  const cards = [
    ...board.week.flatMap((day) => day.exercises.filter((row) => moving.has(row.id))),
    ...board.ideas.filter((idea) => moving.has(idea.id)).map(asCard),
  ]
  if (cards.length === 0) return board
  const week = board.week.map((day) => ({ ...day, exercises: day.exercises.filter((row) => !moving.has(row.id)) }))
  const ideas = board.ideas.filter((idea) => !moving.has(idea.id))
  const placed = <Row extends { id: string }>(rows: readonly Row[], added: readonly Row[]) => {
    const at = rows.findIndex((row) => row.id === place.beforeId)
    return at < 0 ? [...rows, ...added] : [...rows.slice(0, at), ...added, ...rows.slice(at)]
  }
  if (place.weekday === null) return { week, ideas: placed(ideas, cards.map(asIdea)) }

  const inOrder = (rows: readonly DayExercise[]) => orderByBodyPart(rows, musclesOf).flatMap((group) => group.rows)
  const day = week.find((entry) => entry.weekday === place.weekday)
  if (!day) {
    const name = BODY_PART_LABELS[bodyPartOf(musclesOf(cards[0].exerciseId))]
    return { week: [...week, { id: `new-${place.weekday}`, name, weekday: place.weekday, note: "", exercises: inOrder(cards) }], ideas }
  }
  return { week: week.map((entry) => (entry === day ? { ...day, exercises: inOrder(placed(day.exercises, cards)) } : entry)), ideas }
}

/** The Board with a day's workout on another weekday, and whatever was there in its old place. */
export function withDayAt(board: Board, dayId: string, weekday: number): Board {
  const from = board.week.find((day) => day.id === dayId)?.weekday
  if (from === undefined || from === weekday) return board
  return {
    ...board,
    week: board.week.map((day) =>
      day.id === dayId ? { ...day, weekday } : day.weekday === weekday ? { ...day, weekday: from } : day
    ),
  }
}

/**
 * The Board's and the List's search and Filter, in the address beside the
 * other tabs' keys.
 *
 * - `find`: words in the exercise's name.
 * - `part`: one body part.
 * - `sets`: what is still to do this week, or what is done.
 */
export const SETS_CHOICES = ["left", "done"] as const
export type BoardFilters = { find?: string; part?: BodyPart; sets?: (typeof SETS_CHOICES)[number] }
export const NO_BOARD_FILTERS: Record<keyof BoardFilters, undefined> = { find: undefined, part: undefined, sets: undefined }
export const BOARD_FIND_MAX = 80
export const SETS_LABELS = { left: "Still to do", done: "Done this week" } as const

export function readBoardFilters(source: Record<string, unknown>): BoardFilters {
  const filters: BoardFilters = {}
  if (typeof source.find === "string" && source.find.trim() && source.find.length <= BOARD_FIND_MAX) filters.find = source.find
  if (typeof source.part === "string" && Object.hasOwn(BODY_PART_LABELS, source.part)) filters.part = source.part as BodyPart
  const sets = SETS_CHOICES.find((choice) => choice === source.sets)
  if (sets) filters.sets = sets
  return filters
}

/** How many of Filter's rows are set. The search doesn't count. */
export const boardFilterCount = ({ part, sets }: BoardFilters) => [part, sets].filter(Boolean).length

/** What a saved view shows: `"fly" · Chest · Still to do`. */
export function boardFilterWords({ find, part, sets }: BoardFilters) {
  return (
    [find && `"${find}"`, part && BODY_PART_LABELS[part], sets && SETS_LABELS[sets]].filter(Boolean).join(" · ") || "Every exercise"
  )
}

export function nameFits(name: string, find: string | undefined) {
  const words = (find ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  return words.every((word) => name.toLowerCase().includes(word))
}

/** Whether a card stays with these filters. An idea has nothing to do this week, so Sets hides it. */
export function cardFits(
  row: { sets: number; done: number | null },
  exercise: { name: string; muscles: readonly string[] } | undefined,
  { find, part, sets }: BoardFilters
) {
  if (!nameFits(exercise?.name ?? "", find)) return false
  if (part && bodyPartOf(exercise?.muscles ?? []) !== part) return false
  if (!sets) return true
  return row.done !== null && row.done >= row.sets === (sets === "done")
}

/** How many of these are holds, which count seconds and skip a change of reps. */
export const holdsIn = (exercises: readonly (Parameters<typeof measureOf>[0] | undefined)[]) =>
  exercises.filter((exercise) => measureOf(exercise) === "seconds").length
