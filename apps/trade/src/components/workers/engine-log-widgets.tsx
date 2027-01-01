import * as React from "react"
import { ServerOffIcon, TriangleAlertIcon } from "lucide-react"

import { WidgetCard } from "@/components/shared/widgets/widget-card"
import { WidgetMenu } from "@/components/shared/widgets/widget-menus"
import { BARE_TABLE, TradeTablePanel, type ColumnSpec } from "@/components/trade/trade-table"
import { Badge } from "@/components/ui/badge"
import { TableCell, TableRow } from "@/components/ui/table"
import {
  getEngineDowntimeErrorMessage,
  getEngineErrorsErrorMessage,
  loadEngineDowntime,
  loadEngineErrors,
} from "@/lib/api/trade/trading-engine-settings"
import { formatClockTime, formatDate } from "@/lib/format/format-time"
import { useLoad } from "@/lib/hooks/use-load"
import { sortRows, useTableSort } from "@/lib/hooks/use-table-sort"
import { focusRing } from "@/lib/layout/focus-ring"
import { ENGINE_ERROR_KEEP, type EngineErrorRow } from "@/lib/trade/engine-errors"
import type { EngineOutageRow } from "@/lib/trade/engine-uptime"
import { cn } from "@/lib/utils"

/**
 * The trading engine's two logs, as widgets on Trade's Overview: when it was
 * down in the last 30 days, and what it got wrong. Both were cards in the
 * Trading engine settings until 1 Jan 2027 (Tyler: "Convert these 2 log into
 * widgets"). Only an admin is offered them.
 *
 * Each reads for itself, and only while it is on Overview. The logs are long
 * and change rarely, so they are left out of the read Overview makes every 15
 * seconds.
 */

const REFRESH_MS = 60_000

/** One log, read as its widget opens and once a minute while the tab is in view. */
function useEngineLog<T>(name: string, load: () => Promise<T>, describeError: (error: unknown) => string) {
  const log = useLoad(load, describeError, { remember: name })
  const { retry } = log
  React.useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") retry()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [retry])
  return log
}

/** What both tables share: they fill the card's tile and scroll inside it. */
const TABLE = {
  className: `h-full min-h-0 flex-1 ${BARE_TABLE}`,
  header: null,
  stateClassName: "flex min-h-24 items-center justify-center text-sm",
}

const newestFirst = () => "desc" as const

/** "1.5 minutes", then hours from two of them, then days from two of those. */
function lengthWords(milliseconds: number) {
  const minutes = milliseconds / 60_000
  const [amount, unit] = minutes < 120 ? [minutes, "minute"] : minutes < 2_880 ? [minutes / 60, "hour"] : [minutes / 1_440, "day"]
  const value = Number(amount.toFixed(1))
  return `${value.toLocaleString("en-US")} ${unit}${value === 1 ? "" : "s"}`
}

/**
 * A day over its clock time, to the second: several different failures inside
 * one second is what a bad moment looks like, and three rows all reading 10:57
 * AM leave no way to tell which came first.
 */
function DayAndTime({ at }: { at: string }) {
  return (
    <>
      <span className="block">{formatDate(at)}</span>
      <span className="block text-xs text-muted-foreground tabular-nums">{formatClockTime(at, { seconds: true })}</span>
    </>
  )
}

type DowntimeColumn = "started" | "ended" | "length"

const DOWNTIME_COLUMNS = [
  { key: "started", label: "Went down" },
  { key: "ended", label: "Came back" },
  { key: "length", label: "Down for", align: "right" },
] as const satisfies readonly ColumnSpec<DowntimeColumn>[]

export function EngineDowntimeWidget() {
  const { data, error, retry } = useEngineLog("trade-engine-downtime", loadEngineDowntime, getEngineDowntimeErrorMessage)
  const { sort, direction, toggleSort } = useTableSort<DowntimeColumn>("started", "desc", newestFirst)
  const rows = sortRows(data?.outages ?? [], { sort, direction }, {
    started: (outage) => outage.startedAt,
    // One still going has come back last of all.
    ended: (outage) => outage.endedAt ?? "9999",
    length: (outage) => outage.durationMs,
  })
  return (
    <WidgetCard
      title="Engine downtime"
      icon={<ServerOffIcon />}
      count={data?.outages.length}
      menu={<WidgetMenu title="Engine downtime" />}
    >
      <TradeTablePanel
        {...TABLE}
        columns={DOWNTIME_COLUMNS}
        rows={rows}
        loading={!data && !error}
        failed={!data && error !== null}
        loadingLabel="Reading the engine's downtime"
        failedWords={error}
        emptyWords="No outages recorded in the last 30 days."
        onRetry={retry}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        renderRow={(outage) => <DowntimeRow key={outage.startedAt} outage={outage} />}
        afterTable={
          rows.length > 0 && data ? (
            <p className="shrink-0 border-t px-6 py-2.5 text-xs text-muted-foreground tabular-nums">
              {lengthWords(data.totalDowntimeMs)} in all, last 30 days
            </p>
          ) : null
        }
      />
    </WidgetCard>
  )
}

function DowntimeRow({ outage }: { outage: EngineOutageRow }) {
  return (
    <TableRow>
      <TableCell column="meta">
        <DayAndTime at={outage.startedAt} />
      </TableCell>
      <TableCell column="meta">
        {outage.endedAt ? <DayAndTime at={outage.endedAt} /> : <span className="text-destructive">Still down</span>}
      </TableCell>
      <TableCell column="meta" className="text-right tabular-nums">
        {lengthWords(outage.durationMs)}
      </TableCell>
    </TableRow>
  )
}

type ErrorColumn = "message" | "at"

const ERROR_COLUMNS = [
  { key: "message", label: "What happened" },
  { key: "at", label: "Last seen", align: "right" },
] as const satisfies readonly ColumnSpec<ErrorColumn>[]

const errorDirection = (column: ErrorColumn) => (column === "at" ? ("desc" as const) : ("asc" as const))

export function EngineErrorsWidget() {
  const { data, error, retry } = useEngineLog("trade-engine-errors", loadEngineErrors, getEngineErrorsErrorMessage)
  const { sort, direction, toggleSort } = useTableSort<ErrorColumn>("at", "desc", errorDirection)
  const rows = sortRows(data ?? [], { sort, direction }, {
    message: (row) => row.message,
    at: (row) => row.lastSeenAt,
  })
  return (
    <WidgetCard
      title="Engine errors"
      icon={<TriangleAlertIcon />}
      count={data?.length}
      menu={<WidgetMenu title="Engine errors" />}
    >
      <TradeTablePanel
        {...TABLE}
        columns={ERROR_COLUMNS}
        rows={rows}
        loading={!data && !error}
        failed={!data && error !== null}
        loadingLabel="Reading the engine's errors"
        failedWords={error}
        emptyWords={`No errors recorded. The last ${ENGINE_ERROR_KEEP.toLocaleString("en-US")} are kept.`}
        onRetry={retry}
        sort={sort}
        direction={direction}
        onSort={toggleSort}
        renderRow={(row) => <ErrorLine key={row.id} row={row} />}
      />
    </WidgetCard>
  )
}

/** Two lines of what happened, as a database error can run to ten. A click shows all of it. */
function ErrorLine({ row }: { row: EngineErrorRow }) {
  const [open, setOpen] = React.useState(false)
  const turn = () => setOpen((was) => !was)
  return (
    <TableRow rowAction={turn}>
      <TableCell column="main" className="min-w-52 align-top whitespace-normal wrap-anywhere">
        <button
          type="button"
          aria-expanded={open}
          onClick={turn}
          className={cn("cursor-pointer rounded-sm text-left", !open && "line-clamp-2", focusRing)}
        >
          {/* Named in words, never by colour alone: a warning is a different
              thing from a failure and the row has to say so. */}
          {row.kind === "warning" ? (
            <Badge variant="outline" className="mr-2 align-[1px]">
              Warning
            </Badge>
          ) : null}
          {row.message}
        </button>
        <span className="block text-xs text-muted-foreground tabular-nums">
          {row.source}
          {row.times > 1
            ? `, ${row.times.toLocaleString("en-US")} times from ${formatClockTime(row.firstSeenAt, { seconds: true })}`
            : null}
        </span>
      </TableCell>
      <TableCell column="meta" className="text-right align-top">
        <DayAndTime at={row.lastSeenAt} />
      </TableCell>
    </TableRow>
  )
}
