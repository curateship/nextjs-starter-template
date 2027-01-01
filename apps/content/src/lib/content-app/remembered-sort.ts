import * as React from "react"

import type { TableSortDirection } from "@/components/ui/table"
import { useRememberedChoice } from "@/lib/remembered-choice"

const DIRECTIONS: readonly TableSortDirection[] = ["asc", "desc"]

const startsAscending = (): TableSortDirection => "asc"

/**
 * A table's heading sort, kept in this browser so the list opens sorted as it
 * was left (Tyler, 29 Nov 2026: "the sorting does not save"). It works as the
 * shell's `useTableSort` does: the open column flips, a new one starts on its
 * natural direction. A column no longer in `columns` falls back to the start.
 */
export function useRememberedTableSort<Column extends string>(
  storageKey: string,
  columns: readonly Column[],
  start: { sort: Column; direction: TableSortDirection },
  directionFor: (column: Column) => TableSortDirection = startsAscending
) {
  const [sort, setSort] = useRememberedChoice<Column>(`${storageKey}-sort`, start.sort, columns)
  const [direction, setDirection] = useRememberedChoice<TableSortDirection>(`${storageKey}-direction`, start.direction, DIRECTIONS)
  const toggleSort = React.useCallback(
    (column: Column) => {
      if (column === sort) {
        setDirection(direction === "asc" ? "desc" : "asc")
        return
      }
      setSort(column)
      setDirection(directionFor(column))
    },
    [direction, directionFor, setDirection, setSort, sort]
  )
  /** Picks a column and its direction at once, for a sort dropdown beside the headings. */
  const pickSort = React.useCallback(
    (column: Column, next: TableSortDirection) => {
      setSort(column)
      setDirection(next)
    },
    [setDirection, setSort]
  )
  const { sort: usual, direction: usualDirection } = start
  /** Back to the list's usual order, for the × on a sorted heading. `clearSort` is the same for a plain table, and nothing while it is in that order. */
  const resetSort = React.useCallback(() => pickSort(usual, usualDirection), [pickSort, usual, usualDirection])
  const clearSort = sort === usual && direction === usualDirection ? undefined : resetSort
  return { sort, direction, toggleSort, pickSort, usualSort: start, resetSort, clearSort }
}
