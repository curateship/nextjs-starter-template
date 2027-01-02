import * as React from "react"
import { XIcon } from "lucide-react"

import { Checkbox } from "@/components/ui/checkbox"
import {
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
  type TableSortDirection,
} from "@/components/ui/table"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

type ColumnLook = {
  /** The `TableHead` column preset — "main", "meta", "preview", "select". */
  column?: React.ComponentProps<typeof TableHead>["column"]
  className?: string
  /**
   * How wide it is in pixels, its side space included, on every tab. Where all
   * a table's columns but the first say so, the table decides which have room
   * (`column-fit.ts`) and the name takes the rest.
   */
  width?: number
  /** Shares the room that is left with the name: a message's words, a sentence. `width` is then the least it needs. */
  grows?: boolean
  /** Off until somebody switches it on in the table's ⋮. */
  startsHidden?: boolean
}

export type SortableColumn<Column extends string> = ColumnLook & {
  key: Column
  label: string
  sortable?: true
}

export type StaticTableColumn = ColumnLook & {
  key: string
  label: React.ReactNode
  sortable: false
}

export type TableHeaderColumn<Column extends string> =
  | SortableColumn<Column>
  | StaticTableColumn

/**
 * The header row every sortable dashboard table used to write by hand: one
 * `TableSortButton` per column, plus slots for the cells that are not sort
 * buttons — `leading` for the select-all checkbox, `trailing` for "Actions".
 *
 * A list sorted away from its usual order has an × after the sorted heading's
 * arrow, which puts it back (Tyler, 1 Jan 2027: "There is no way to clear the
 * sorting to go back to the default view").
 */
export function SortableTableHeader<Column extends string>({
  columns,
  sort,
  direction,
  onSort,
  onClearSort,
  leading,
  trailing,
}: {
  columns: TableHeaderColumn<Column>[]
  sort: Column
  direction: TableSortDirection
  onSort: (column: Column) => void
  /** Back to the list's usual order. Left out while the list is in it. */
  onClearSort?: () => void
  leading?: React.ReactNode
  trailing?: React.ReactNode
}) {
  return (
    <TableHeader>
      <TableRow>
        {leading}
        {columns.map((column) => {
          if (column.sortable === false) {
            return (
              <TableHead
                key={column.key}
                data-column-key={column.key}
                column={column.column}
                className={column.className}
                style={{ width: column.grows ? undefined : column.width }}
              >
                {column.label}
              </TableHead>
            )
          }

          return (
            <TableHead
              key={column.key}
              data-column-key={column.key}
              column={column.column}
              className={column.className}
              style={{ width: column.grows ? undefined : column.width }}
              aria-sort={
                sort === column.key
                  ? direction === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
              }
            >
              {/* The × stands in the heading's own side space, so a column is no wider while it is sorted. */}
              <span className="relative inline-flex">
                <TableSortButton
                  aria-label={column.label}
                  active={sort === column.key}
                  direction={direction}
                  onClick={() => onSort(column.key)}
                >
                  {column.label}
                </TableSortButton>
                {onClearSort && sort === column.key ? (
                  <button
                    type="button"
                    aria-label={`Clear the sort by ${column.label}`}
                    className={cn(
                      "absolute top-1/2 left-full grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground",
                      focusRing
                    )}
                    onClick={(event) => {
                      // The × goes with the sort, so the keyboard stays on the heading.
                      event.currentTarget.parentElement?.querySelector("button")?.focus()
                      onClearSort()
                    }}
                  >
                    <XIcon aria-hidden className="size-3" />
                  </button>
                ) : null}
              </span>
            </TableHead>
          )
        })}
        {trailing}
      </TableRow>
    </TableHeader>
  )
}

export function SelectAllTableHead({
  checked,
  disabled,
  noun,
  onCheckedChange,
}: {
  checked: boolean | "indeterminate"
  disabled?: boolean
  noun: string
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <TableHead column="select">
      <Checkbox
        aria-label={`Select the ${noun} on this page`}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
    </TableHead>
  )
}
