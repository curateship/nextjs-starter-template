import * as React from "react"

import type { TableSortDirection } from "@/components/ui/table"
import { useRememberedChoice } from "@/lib/remembered-choice"

/**
 * `useTableSort`, with the column and direction kept in this browser, so a
 * table reopens sorted the way it was left (Tyler, 22 Dec 2026, Polish 3:
 * "Tables remember sort"). It hands back the same three values, so a table
 * swaps one hook for the other.
 *
 * It sits on the shell's remembered choice rather than around `useTableSort`,
 * which keeps its state to itself and cannot be handed a saved one. The choice
 * is read before the first paint, so the rows do not jump.
 *
 * `columns` is every column the table sorts by, and must be the same array on
 * every render. A saved column that is no longer one of them gives way to the
 * starting sort.
 *
 * Not for a table whose starting order has no heading to click back to: the
 * Journal starts newest-ended first and stays on `useTableSort`.
 */
export function useRememberedTableSort<Column extends string>(
  table: string,
  columns: readonly Column[],
  initialColumn: Column,
  initialDirection: TableSortDirection = "asc",
  defaultDirectionFor?: (column: Column) => TableSortDirection
) {
  const allowed = React.useMemo(
    () => columns.flatMap((column) => [`${column}:asc`, `${column}:desc`]),
    [columns]
  )
  const [saved, remember] = useRememberedChoice<string>(
    `trade-table-sort-${table}`,
    `${initialColumn}:${initialDirection}`,
    allowed
  )
  const cut = saved.lastIndexOf(":")
  const sort = saved.slice(0, cut) as Column
  const direction = saved.slice(cut + 1) as TableSortDirection

  const toggleSort = React.useCallback(
    (column: Column) => {
      const next =
        column === sort
          ? direction === "asc"
            ? "desc"
            : "asc"
          : (defaultDirectionFor?.(column) ?? "asc")
      remember(`${column}:${next}`)
    },
    [sort, direction, defaultDirectionFor, remember]
  )

  /** Back to the order the table starts with. */
  const resetSort = React.useCallback(
    () => remember(`${initialColumn}:${initialDirection}`),
    [initialColumn, initialDirection, remember]
  )

  return { sort, direction, toggleSort, resetSort }
}
