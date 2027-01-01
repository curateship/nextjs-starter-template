import * as React from "react"
import { Trash2Icon } from "lucide-react"

import { BOT_GOES, botActions, deleteAction } from "@/components/bots/bots-actions"
import type { BotsSectionProps } from "@/components/bots/bots-dashboard"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { FlowRunPage } from "@/components/flow-run/flow-run-page"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ListTabs, ListTabsProvider, type DashboardListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import {
  getFlowRunErrorMessage,
  loadFlowRuns,
  removeFlowRuns,
  type FlowRunListRow,
  type FlowRunReport,
} from "@/lib/api/trade/flow-runs"
import { flowActionProblem } from "@/lib/api/trade/flow-trading"
import { botsNeedingYou, botStatus } from "@/lib/bots/bot-needs"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatDate } from "@/lib/format/format-time"
import { moneyToneSurface, WARNING_SURFACE } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"
import { useRememberedTableSort } from "@/components/trade/use-remembered-table-sort"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ErrorRow } from "@/components/ui/error-row"
import type { ChartView } from "@/lib/trade/chart-view"
import { formatSignedUsd } from "@/lib/trade/format"
import type { TradePanelLayouts } from "@/lib/trade/panel-layout"

/** What the route read for Bots: every run, and the one opened in the middle. */
export type BotRunsLoaded = {
  view: "bots"
  runs: FlowRunListRow[]
  opened: { report: FlowRunReport; chartView: ChartView | null; panelLayouts: TradePanelLayouts } | null
}

type Column = "flow" | "status" | "wallet" | "working" | "net" | "started"

/** Every column Bots sorts by, for the sort this browser remembers. */
const SORTS: readonly Column[] = ["flow", "status", "wallet", "working", "net", "started"]

/** When each column joins, by the list's own width, so nothing is cut. Measured with long names and five-figure amounts. */
const SHOWS = {
  status: "hidden @md:table-cell",
  started: "hidden @min-[790px]:table-cell",
  wallet: "hidden @min-[910px]:table-cell",
  working: "hidden @min-[1070px]:table-cell",
}

const COLUMNS: TableHeaderColumn<Column>[] = [
  { key: "flow", label: "Bot", column: "main", className: "min-w-56" },
  { key: "status", label: "Status", column: "meta", className: SHOWS.status },
  { key: "wallet", label: "Wallet", column: "meta", className: SHOWS.wallet },
  { key: "working", label: "Coins working", column: "meta", className: SHOWS.working },
  { key: "net", label: "Made / lost", column: "meta" },
  { key: "started", label: "Started", column: "meta", className: SHOWS.started },
]

/**
 * A wallet's name as drawn: "HL1 - GRID" is HL1 in a fixed-width face, then
 * GRID as a small chip; a name with no dash is the name alone.
 */
function WalletLabel({ label }: { label: string }) {
  const [name, ...rest] = label.split(" - ")
  return (
    <span className="inline-flex items-center gap-2">
      <span className="font-mono">{name}</span>
      {rest.length ? (
        <span className="rounded border bg-muted/50 px-1.5 font-mono text-xs text-muted-foreground">
          {rest.join(" - ")}
        </span>
      ) : null}
    </span>
  )
}

/** How often the list is read again while anything is still switched on. */
const REFRESH_MS = 5_000

/**
 * Bots on the Bots dashboard: every recipe ever switched on with a real or
 * practice wallet, newest first, the ones still switched on above the rest.
 * The table has no right panel: a line opens its chart at once (Tyler, 9 Nov
 * 2026: "same with bots dashboard"), its Result and Trades cards on the right,
 * and Pause and Stop in their footer. A run is a record of money that moved,
 * so it has no rename or pin, and one still switched on is stopped, never
 * deleted.
 *
 * **Needs you** is its second tab: each recipe whose newest bot stopped by
 * itself (Tyler, 1 Jan 2027, picking "A Needs you tab").
 */
export function BotRunsSection({
  loaded,
  search,
  headingEnd,
  frame,
  go,
  openElsewhere,
  onChanged,
}: BotsSectionProps & { loaded: BotRunsLoaded }) {
  const [read, setRead] = React.useState({ from: loaded.runs, runs: loaded.runs })
  if (read.from !== loaded.runs) setRead({ from: loaded.runs, runs: loaded.runs })
  const runs = read.runs
  const [massOn, setMassOn] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  const [busy, setBusy] = React.useState(false)
  const rowActions = useRowActions()
  const [rowMenu, setRowMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<Column>(
    "bots-runs",
    SORTS,
    "started",
    "desc"
  )
  // A re-read that failed while bots run: said under the header with Try
  // again, so old figures never sit there looking current.
  const [refreshError, setRefreshError] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    try {
      const next = await loadFlowRuns()
      setRead((was) => ({ from: was.from, runs: next }))
    } catch (error) {
      showErrorToast(getFlowRunErrorMessage(error))
    }
  }, [])

  // A switched-on bot moves on its own, so the list follows it, and stops the moment nothing runs.
  const anyRunning = runs.some((run) => run.status !== "stopped")
  React.useEffect(() => {
    if (!anyRunning) return
    const timer = setInterval(() => {
      // Not while the browser tab is hidden: nobody is reading it.
      if (document.visibilityState !== "visible") return
      loadFlowRuns()
        .then((next) => {
          setRead((was) => ({ from: was.from, runs: next }))
          setRefreshError(null)
        })
        .catch((error: unknown) => setRefreshError(getFlowRunErrorMessage(error)))
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [anyRunning])

  const needing = React.useMemo(() => botsNeedingYou(runs), [runs])
  const query = (search.q ?? "").trim().toLowerCase()
  const sorted = React.useMemo(() => {
    const way = direction === "asc" ? 1 : -1
    return runs
      .filter((run) => !search.needs || needing.has(run.id))
      .filter(
        (run) =>
          !query || run.automationName.toLowerCase().includes(query) || run.walletLabel.toLowerCase().includes(query)
      )
      .sort((left, right) => {
        // A bot still switched on sits above the finished ones: it is the only kind somebody may need to act on.
        const on = (row: FlowRunListRow) => (row.status === "stopped" ? 1 : 0)
        if (on(left) !== on(right)) return on(left) - on(right)
        switch (sort) {
          case "status":
            return (
              way * botStatus(left, needing.has(left.id)).label.localeCompare(botStatus(right, needing.has(right.id)).label) ||
              right.startedAt - left.startedAt
            )
          case "flow":
            return way * left.automationName.localeCompare(right.automationName)
          case "wallet":
            return way * left.walletLabel.localeCompare(right.walletLabel)
          case "working":
            return way * (left.working - right.working)
          case "net":
            return way * (left.netUsd - right.netUsd)
          default:
            return way * (left.startedAt - right.startedAt)
        }
      })
  }, [runs, query, sort, direction, needing, search.needs])

  const ids = sorted.map((run) => run.id)
  const openId = search.open
  // Only finished bots can be ticked: one still switched on is stopped, never deleted.
  const deletable = sorted.filter((run) => run.status === "stopped").map((run) => run.id)
  const chosen = [...ticked].filter((id) => deletable.includes(id))

  const remove = async (gone: string[]) => {
    try {
      const { deleted } = await removeFlowRuns(gone)
      if (deleted.length < gone.length) {
        showErrorToast(describeBulkResult({ done: deleted.length, kept: gone.length - deleted.length, one: "run", many: "runs", verb: "deleted" }))
      }
      setTicked(new Set())
      await refresh()
      onChanged()
      if (search.full && openId && deleted.includes(openId)) go({ view: "bots" })
    } catch (error) {
      showErrorToast(getFlowRunErrorMessage(error))
    }
  }

  const openCanvas = (run: { automationId: string }) => openElsewhere("recipes", run.automationId)
  const runAgain = (runId: string) => {
    onChanged()
    openElsewhere("bots", runId)
  }
  const actionsOf = (run: FlowRunListRow) =>
    botActions({
      head: run,
      busy,
      act: async (work) => {
        setBusy(true)
        try {
          return (await work()) !== false
        } catch (error) {
          showErrorToast(flowActionProblem(error, run.walletLabel))
          return false
        } finally {
          setBusy(false)
        }
      },
      onRefresh: async () => {
        await refresh()
        onChanged()
      },
      onRunAgain: runAgain,
      onOpenCanvas: () => openCanvas(run),
      onDelete: () => remove([run.id]),
    })

  const windows = (
    <>
      {rowActions.asked}
      {rowMenu ? (
        <CrmRowMenu
          at={rowMenu}
          massSelect={{
            on: massOn,
            onToggle: () => {
              setMassOn(!massOn)
              setTicked(massOn || !deletable.includes(rowMenu.id) ? new Set() : new Set([rowMenu.id]))
            },
          }}
          items={(() => {
            const run = runs.find((one) => one.id === rowMenu.id)
            return run ? rowActions.items(actionsOf(run)) : []
          })()}
          onClose={() => setRowMenu(null)}
        />
      ) : null}
    </>
  )

  if (search.full && loaded.opened && loaded.opened.report.head.id === openId) {
    const opened = loaded.opened
    return (
      <FlowRunPage
        key={opened.report.head.id}
        initial={opened.report}
        openCoin={
          search.coin && opened.report.coins.some((coin) => coin.marketKey === search.coin) ? search.coin : null
        }
        chartView={opened.chartView}
        initialPanelLayouts={opened.panelLayouts}
        heading={headingEnd}
        needsYou={needing.has(opened.report.head.id)}
        onOpenCanvas={() => openCanvas(opened.report.head)}
        onDelete={() => remove([opened.report.head.id])}
        onBack={() => go({ ...search, full: undefined, coin: undefined }, { push: true })}
        onCoin={(coin) => go({ ...search, coin })}
        onRunAgain={runAgain}
        frame={(panels) => frame({ ...panels, ids, openId, windows })}
      />
    )
  }

  const tabs: DashboardListTabs = {
    name: "Bots",
    tabs: [
      { key: "bots", label: "Bots", count: runs.length },
      { key: "needs", label: "Needs you", count: needing.size },
    ],
    shown: 2,
    onPick: (key) => go({ view: "bots", q: search.q, needs: key === "needs" ? true : undefined }),
  }
  const header = (
    <ListTabsProvider value={tabs}>
    <CrmListHeader
      tabs={<ListTabs value={search.needs ? "needs" : "bots"} />}
      // The button that reopens a shut right panel, last in the header.
      end={headingEnd}
      selected={
        chosen.length ? (
          <SelectedMenu
            count={chosen.length}
            onClear={() => setTicked(new Set())}
            pages={{}}
            main={(menu) => (
              <SelectedMenuRow
                className="text-destructive hover:text-destructive"
                onClick={() => {
                  menu.close()
                  rowActions.start(
                    deleteAction({
                      title:
                        chosen.length === 1
                          ? `Delete ${runs.find((run) => run.id === chosen[0])?.automationName ?? "this bot"}?`
                          : `Delete ${chosen.length} bots?`,
                      description: BOT_GOES,
                      onDelete: () => remove(chosen),
                    })
                  )
                }}
              >
                <Trash2Icon className="size-4" />
                Delete
              </SelectedMenuRow>
            )}
          />
        ) : null
      }
      menuLabel="More for bots"
      search={{
        name: "bots-search",
        label: "Search bots",
        placeholder: "Search bots",
        value: search.q ?? "",
        onChange: (q) => go({ ...search, q: q || undefined }),
      }}
      massSelect={{
        on: massOn,
        onToggle: () => {
          setMassOn(!massOn)
          setTicked(new Set())
        },
      }}
    />
    </ListTabsProvider>
  )

  const allTicked = deletable.length > 0 && deletable.every((id) => ticked.has(id))
  const table = (
    <CrmTable<Column>
      name="bots-runs"
      columns={COLUMNS}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={resetSort}
      listKey={JSON.stringify([query, search.needs, sort, direction])}
      select={
        massOn
          ? {
              noun: "finished runs",
              checked: allTicked ? true : deletable.some((id) => ticked.has(id)) ? "indeterminate" : false,
              onToggle: () => {
                if (deletable.length === 0) {
                  showErrorToast("No bot here is stopped yet. Only a stopped bot can be ticked.")
                  return
                }
                setTicked(allTicked ? new Set() : new Set(deletable))
              },
            }
          : null
      }
      empty={
        sorted.length > 0 ? null : query ? (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            {`No bots match "${search.q}".`}
            <Button type="button" variant="outline" size="sm" onClick={() => go({ view: "bots", needs: search.needs })}>
              Clear filters
            </Button>
          </span>
        ) : search.needs ? (
          <span className="whitespace-normal">
            No bot needs you. One that stops by itself shows here until its recipe runs again.
          </span>
        ) : (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            No bot has been switched on yet. Give a recipe a saved wallet, then click Run recipe above its canvas.
            <Button type="button" variant="outline" size="sm" onClick={() => go({ view: "recipes" }, { push: true })}>
              Open recipes
            </Button>
          </span>
        )
      }
    >
      {sorted.map((run) => (
        <CrmTableRow
          key={run.id}
          open={run.id === openId}
          label={run.automationName}
          tick={
            massOn
              ? {
                  shown: true,
                  ticked: ticked.has(run.id),
                  // A switched-on bot keeps the column's place but has no box.
                  none: run.status !== "stopped",
                  onToggle: () =>
                    setTicked((current) => {
                      const next = new Set(current)
                      if (next.has(run.id)) next.delete(run.id)
                      else next.add(run.id)
                      return next
                    }),
                }
              : null
          }
          onOpen={() => go({ ...search, open: run.id, full: true }, { push: true })}
          onDelete={() => rowActions.start(actionsOf(run).at(-1)!)}
          onRightClick={(x, y) => setRowMenu({ id: run.id, x, y })}
        >
          <MainCell
            name={run.automationName}
            narrow={botStatus(run, needing.has(run.id)).label}
            lead={<Dot className={botStatus(run, needing.has(run.id)).dot} />}
          >
            {/* Real money is said in words, never in colour alone; the amber
                dot only repeats it (Tyler, 11 Nov 2026: "revamp bots table",
                after his drawing). */}
            {run.real ? (
              <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-500/30 px-1.5 py-0.5 text-xs font-medium", WARNING_SURFACE)}>
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                Real money
              </span>
            ) : null}
          </MainCell>
          <TableCell column="meta" className={SHOWS.status}>
            {botStatus(run, needing.has(run.id)).label}
          </TableCell>
          <TableCell column="meta" className={SHOWS.wallet}>
            <WalletLabel label={run.walletLabel} />
          </TableCell>
          <TableCell column="meta" className={cn(SHOWS.working, "font-mono tabular-nums")}>
            {run.status === "running" ? (
              `${run.working} of ${run.coins}`
            ) : run.status === "stopping" ? (
              `${run.working} left`
            ) : (
              <span className="font-sans text-muted-foreground">None</span>
            )}
          </TableCell>
          <TableCell column="meta">
            {run.tradesClosed === 0 ? (
              <span className="text-muted-foreground">None</span>
            ) : (
              <span className={cn("inline-block rounded-md px-2 py-0.5 font-mono font-medium tabular-nums", moneyToneSurface(run.netUsd))}>
                {formatSignedUsd(run.netUsd)}
              </span>
            )}
          </TableCell>
          <TableCell column="meta" className={SHOWS.started}>
            {formatDate(new Date(run.startedAt))}
            <span className="ml-2 font-mono text-xs text-muted-foreground">
              {new Date(run.startedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
            </span>
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )

  // No right panel: a line opens its chart at once (Tyler, 9 Nov 2026: "it
  // should go straight to the result chart").
  const retryRefresh = () => {
    loadFlowRuns()
      .then((next) => {
        setRead((was) => ({ from: was.from, runs: next }))
        setRefreshError(null)
      })
      .catch((error: unknown) => setRefreshError(getFlowRunErrorMessage(error)))
  }
  const middle = (
    <>
      {refreshError ? <ErrorRow message={refreshError} onRetry={retryRefresh} className="shrink-0 border-b" /> : null}
      {table}
    </>
  )

  return frame({ header, middle, ids, openId, windows })
}
