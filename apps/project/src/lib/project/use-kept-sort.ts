import * as React from "react"

import type { TableSortDirection } from "@/components/ui/table"
import { useRememberedChoice } from "@/lib/remembered-choice"

/**
 * `useTableSort` for a table that comes back sorted the way this browser left
 * it (Shell look, part 14). `columns` and `usual` are made once, outside the
 * component: a new list each time would read the browser again on every draw.
 */
export function useKeptSort<Column extends string>(
  storageKey: string,
  columns: readonly Column[],
  usual: { sort: Column; direction: TableSortDirection }
) {
  type Kept = `${Column}:${TableSortDirection}`
  const choices = React.useMemo(
    () => columns.flatMap((column): Kept[] => [`${column}:asc`, `${column}:desc`]),
    [columns]
  )
  const usualChoice: Kept = `${usual.sort}:${usual.direction}`
  const [kept, keep] = useRememberedChoice<Kept>(storageKey, usualChoice, choices)
  const at = kept.lastIndexOf(":")
  const sort = kept.slice(0, at) as Column
  const direction = kept.slice(at + 1) as TableSortDirection
  return {
    sort,
    direction,
    usualSort: usual,
    toggleSort: (column: Column) => keep(`${column}:${column === sort && direction === "asc" ? "desc" : "asc"}`),
    resetSort: () => keep(usualChoice),
  }
}
