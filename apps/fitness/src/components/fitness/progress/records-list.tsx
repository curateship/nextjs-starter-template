import * as React from "react"

import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { HoldRows, holdMark } from "@/components/fitness/hold-rows"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { Badge } from "@/components/ui/badge"
import { TableCell } from "@/components/ui/table"
import type { LiftRecord } from "@/lib/api/fitness/progress"
import { countWords, hardestReached } from "@/lib/fitness/calisthenics"
import { formatDay } from "@/lib/fitness/dates"
import { formatWeight, type WeightUnit } from "@/lib/fitness/weights"
import type { useSelection } from "@/lib/hooks/use-selection"
import { sortRows, useTableSort } from "@/lib/hooks/use-table-sort"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

type Column = "name" | "lastDay" | "sessions" | "heaviestKg" | "oneRepMaxKg" | "mostReps"

/** The most lifts one chart compares, so each still has a colour of its own. */
const MOST_COMPARED = 4

const TOO_MANY = `Compare at most ${MOST_COMPARED} exercises at once, so each keeps a colour of its own.`

/** Explains the one-rep max wherever it is shown. */
export const ONE_REP_MAX_HINT = "The heaviest you could likely lift once, worked out from your sets."

const AT = { lastDay: "hidden md:hidden @xl:table-cell", sessions: "hidden md:hidden @3xl:table-cell", heaviest: "hidden md:hidden @lg:table-cell" }

/** A Calisthenics program counts no weight, so its rows have the most in a set in place of the weights. */
const columnsFor = (counted: boolean): TableHeaderColumn<Column>[] => [
  { key: "name", label: "Exercise", column: "main", className: "min-w-40" },
  { key: "lastDay", label: "Last trained", column: "meta", className: AT.lastDay },
  { key: "sessions", label: "Sessions", column: "meta", className: AT.sessions },
  ...(counted
    ? [{ key: "mostReps" as const, label: "Most in a set", column: "preview" as const, className: "table-cell" }]
    : [
        { key: "heaviestKg" as const, label: "Heaviest", column: "preview" as const, className: AT.heaviest },
        { key: "oneRepMaxKg" as const, label: "Best one-rep max", column: "preview" as const, className: "table-cell" },
      ]),
]

/**
 * One row per lift the person has logged, with their best numbers, in the
 * Progress view's Records card. Clicking a lift puts it on the chart and
 * opens it on the right. While comparing, each row has a tick box; ticking
 * two to four draws them together. Columns give way as the panel narrows.
 * A Calisthenics program marks the hardest version reached in each ladder
 * (Tyler, 21 Oct 2026).
 */
export function RecordsList({
  records,
  unit,
  shownId,
  selection,
  counted = false,
  onShow,
  onHold,
}: {
  records: readonly LiftRecord[]
  unit: WeightUnit
  /** A Calisthenics program: most reps and the hardest version, no weights. */
  counted?: boolean
  /** The lift the chart draws and the right panel shows. */
  shownId: string | null
  /** Set while comparing, and the tick boxes show. */
  selection: ReturnType<typeof useSelection> | null
  onShow: (exerciseId: string) => void
  /** A right-click or a hold on a lift. */
  onHold: (at: { id: string; x: number; y: number }) => void
}) {
  const sorting = useTableSort<Column>("lastDay", "desc", (column) => (column === "name" ? "asc" : "desc"))
  const columns = React.useMemo(() => columnsFor(counted), [counted])
  const rows = sortRows(records, sorting, {
    name: (record) => record.name,
    lastDay: (record) => record.lastDay,
    sessions: (record) => record.sessions,
    heaviestKg: (record) => record.heaviestKg,
    oneRepMaxKg: (record) => record.oneRepMaxKg,
    mostReps: (record) => record.mostReps,
  })
  const visibleIds = rows.map((row) => row.exerciseId)
  const hardest = counted ? hardestReached(records) : new Set<string>()
  const ticked = selection ? visibleIds.filter((id) => selection.selected.has(id)).length : 0

  function toggle(id: string) {
    if (!selection) return
    if (!selection.selected.has(id) && selection.selected.size >= MOST_COMPARED) return showErrorToast(TOO_MANY)
    selection.toggle(id)
  }

  return (
    <div className="@container">
      <HoldRows onHold={onHold}>
        <CrmTable
          name="fitness-records"
          columns={columns}
          sort={sorting.sort}
          direction={sorting.direction}
          onSort={sorting.toggleSort}
          usualSort={sorting.usualSort}
          onSortReset={sorting.resetSort}
          actions={false}
          select={
            selection
              ? {
                  noun: "exercises",
                  checked: ticked === 0 ? false : ticked === visibleIds.length ? true : "indeterminate",
                  onToggle: () => {
                    if (ticked < visibleIds.length && visibleIds.length > MOST_COMPARED) return showErrorToast(TOO_MANY)
                    selection.toggleVisible(visibleIds)
                  },
                }
              : null
          }
        >
          {rows.map((record) => (
            <CrmTableRow
              key={record.exerciseId}
              open={record.exerciseId === shownId}
              label={record.name}
              tick={selection ? { shown: true, ticked: selection.selected.has(record.exerciseId), onToggle: () => toggle(record.exerciseId) } : null}
              onOpen={() => onShow(record.exerciseId)}
              onRightClick={(x, y) => onHold({ id: record.exerciseId, x, y })}
            >
              <MainCell name={record.name}>
                <span {...holdMark(record.exerciseId)}>{hardest.has(record.exerciseId) ? <Badge variant="secondary">Hardest so far</Badge> : null}</span>
              </MainCell>
              <TableCell column="mutedMeta" className={AT.lastDay}>{formatDay(record.lastDay)}</TableCell>
              <TableCell column="mutedMeta" className={cn(AT.sessions, "tabular-nums")}>{record.sessions}</TableCell>
              {/* One cell for every column, so the table can hide and move them. */}
              {counted ? null : <TableCell column="preview" className={cn(AT.heaviest, "tabular-nums")}>{formatWeight(record.heaviestKg, unit)}</TableCell>}
              <TableCell column="preview" className="table-cell tabular-nums">
                {counted ? countWords(record.mostReps, record.measure) : formatWeight(record.oneRepMaxKg, unit)}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      </HoldRows>
    </div>
  )
}
