import * as React from "react"
import { ArchiveIcon, ArchiveRestoreIcon, PinIcon, Trash2Icon, WorkflowIcon } from "lucide-react"

import type { BacktestRecord } from "@/components/backtest/backtest-details"
import { BacktestPreviewPanel } from "@/components/backtest/backtest-preview-panel"
import { backtestDurationText, backtestElapsedMs, useBacktestClock } from "@/components/backtest/backtest-duration"
import { signedUsd, usd } from "@/components/backtest/backtest-kpi"
import { BacktestRunPage, type BacktestCoinRow, type BacktestRunView } from "@/components/backtest/backtest-run-page"
import { backtestActions, BACKTEST_GOES, deleteAction } from "@/components/bots/bots-actions"
import type { BotsSectionProps } from "@/components/bots/bots-dashboard"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { useRememberedTableSort } from "@/components/trade/use-remembered-table-sort"
import { Button } from "@/components/ui/button"
import { FieldLabel } from "@/components/ui/field-label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import {
  archiveBacktests,
  deleteBacktests,
  getBacktestErrorMessage,
  loadBacktests,
  pinBacktests,
  renameBacktest,
} from "@/lib/api/trade/backtests"
import { describeBulkResult } from "@/lib/format/bulk-result"
import { formatDate } from "@/lib/format/format-time"
import { moneyToneSurface } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"
import { showErrorToast } from "@/lib/toast/error-toast"
import { ErrorRow } from "@/components/ui/error-row"
import type { BacktestListRow } from "@/lib/trade/backtest/result"
import type { ChartView } from "@/lib/trade/chart-view"
import type { TradePanelLayouts } from "@/lib/trade/panel-layout"

/** What the route read for Backtests: the list, and the run opened in the middle. */
export type BacktestsLoaded = {
  view: "backtests"
  runs: BacktestListRow[]
  opened: {
    run: BacktestRunView
    coins: BacktestCoinRow[]
    panelLayouts: TradePanelLayouts
    /** The Trade chart's remembered view, which a coin's chart opens at. */
    chartView: ChartView | null
  } | null
}

type Column = "name" | "coins" | "madeOrLost" | "worstDip" | "ran" | "took"

/** Every column Backtests sorts by, for the sort this browser remembers. */
const SORTS: readonly Column[] = ["name", "coins", "madeOrLost", "worstDip", "ran", "took"]

/** When each column joins, by the list's own width, so nothing is cut. Measured with long names and five-figure amounts. */
const SHOWS = {
  ran: "hidden @min-[700px]:table-cell",
  coins: "hidden @min-[800px]:table-cell",
  worstDip: "hidden @min-[930px]:table-cell",
  took: "hidden @min-[1150px]:table-cell",
}

const COLUMNS: TableHeaderColumn<Column>[] = [
  { key: "name", label: "Name", column: "main", className: "min-w-56" },
  { key: "coins", label: "Coins", column: "meta", className: `${SHOWS.coins} text-right [&_button]:ml-auto [&_button]:w-fit [&_button]:flex-row-reverse` },
  { key: "madeOrLost", label: "Made / lost", column: "meta", className: "text-right [&_button]:ml-auto [&_button]:w-fit [&_button]:flex-row-reverse" },
  { key: "worstDip", label: "Worst dip", column: "meta", className: SHOWS.worstDip },
  { key: "ran", label: "Ran", column: "meta", className: SHOWS.ran },
  { key: "took", label: "Took", column: "meta", className: SHOWS.took },
]

/**
 * What a row is called: the name somebody gave the run, else its recipe's,
 * with the timeframe beside it as a chip (Tyler, 11 Nov 2026: "redesign the
 * backtest table", after his drawing).
 */
function rowName(run: { name: string | null; automationName: string; spec: { interval: string } }): string {
  const name = run.name ?? run.automationName
  // A saved name ending in its timeframe ("Large cap DCA, 4h") loses it here,
  // because the chip beside the name says it.
  const suffix = `, ${run.spec.interval}`
  return name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
}

/** The timeframe chip shows unless the run was given a name of its own. */
function showsInterval(run: { name: string | null; spec: { interval: string } }): boolean {
  return run.name === null || run.name.endsWith(`, ${run.spec.interval}`)
}

/** The table's row for an open run the list leaves out, such as an archived one. */
function listRowOf(run: BacktestRunView, coins: readonly BacktestCoinRow[]): BacktestListRow {
  return {
    ...run,
    failed: false,
    progress: 1,
    progressText: "",
    progressNote: "",
    coinsDone: coins.length,
    coinsTotal: coins.length,
  }
}

/** "3:53 PM": the time a run started, after its day. */
const timeOfDay = (at: number) =>
  new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })

/** How often the list is read again while a run is still going. */
const REFRESH_MS = 2_000

/**
 * Backtests on the Bots dashboard: every run, newest first, the pinned ones
 * on top. The table has no right panel: a line opens its chart at once
 * (Tyler, 9 Nov 2026: "it should go straight to the result chart"), with its
 * Result and Trades cards on the right.
 */
export function BacktestsSection({
  loaded,
  search,
  heading,
  headingEnd,
  frame,
  go,
  onChanged,
}: BotsSectionProps & { loaded: BacktestsLoaded }) {
  const showArchived = search.archived === true
  const [read, setRead] = React.useState({ from: loaded.runs, runs: loaded.runs })
  // A fresh answer from the route replaces the list, while rendering, so the old one never draws once more.
  if (read.from !== loaded.runs) setRead({ from: loaded.runs, runs: loaded.runs })
  const runs = read.runs
  const [massOn, setMassOn] = React.useState(false)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  const rowActions = useRowActions()
  const [rowMenu, setRowMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const { sort, direction, toggleSort, resetSort } = useRememberedTableSort<Column>("bots-backtests", SORTS, "ran", "desc")
  // A re-read that failed while backtests run: said under the header with Try
  // again, so old progress never sits there looking current.
  const [refreshError, setRefreshError] = React.useState<string | null>(null)

  const refresh = React.useCallback(async () => {
    try {
      const { runs: next } = await loadBacktests({ includeArchived: showArchived })
      setRead((was) => ({ from: was.from, runs: next }))
    } catch (error) {
      showErrorToast(getBacktestErrorMessage(error))
    }
  }, [showArchived])

  // A run still going moves on its own, so the list follows it, and stops the moment nothing runs.
  const anyRunning = runs.some((run) => run.finishedAt === null)
  const now = useBacktestClock(anyRunning)
  React.useEffect(() => {
    if (!anyRunning) return
    const timer = setInterval(() => {
      // Not while the browser tab is hidden: nobody is reading it.
      if (document.visibilityState !== "visible") return
      loadBacktests({ includeArchived: showArchived })
        .then(({ runs: next }) => {
          setRead((was) => ({ from: was.from, runs: next }))
          setRefreshError(null)
        })
        .catch((error: unknown) => setRefreshError(getBacktestErrorMessage(error)))
    }, REFRESH_MS)
    return () => clearInterval(timer)
  }, [anyRunning, showArchived])

  const query = (search.q ?? "").trim().toLowerCase()
  // One recipe's backtests, from Filter → Recipe.
  const recipe = search.recipe
  // Every recipe that has a run in the list, by name, for the filter.
  const recipesRun = React.useMemo(() => {
    const names = new Map<string, string>()
    for (const run of runs) names.set(run.automationId, run.automationName)
    // A recipe with no run listed still shows as picked.
    if (recipe && !names.has(recipe)) names.set(recipe, "This recipe")
    return [...names].sort((a, b) => a[1].localeCompare(b[1]))
  }, [runs, recipe])
  const sorted = React.useMemo(() => {
    const way = direction === "asc" ? 1 : -1
    return runs
      .filter((run) => !recipe || run.automationId === recipe)
      .filter(
        (run) =>
          !query ||
          rowName(run).toLowerCase().includes(query) ||
          run.automationName.toLowerCase().includes(query)
      )
      .sort((left, right) => {
        // Pinned rows float above the sort: pinning is somebody saying "keep this one where I can see it".
        if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
        switch (sort) {
          case "name":
            return way * rowName(left).localeCompare(rowName(right))
          case "coins":
            return way * (left.coinsTotal - right.coinsTotal)
          case "madeOrLost":
            return way * ((left.summary?.madeOrLost ?? 0) - (right.summary?.madeOrLost ?? 0))
          case "worstDip":
            return way * ((left.summary?.worstDipUsd ?? 0) - (right.summary?.worstDipUsd ?? 0))
          case "took":
            return way * (backtestElapsedMs(left, now) - backtestElapsedMs(right, now))
          default:
            return way * (left.createdAt - right.createdAt)
        }
      })
  }, [runs, query, sort, direction, now, recipe])

  const ids = sorted.map((run) => run.id)
  // The deepest dip listed fills its bar; every other bar is that share of it.
  const deepestDip = sorted.reduce((most, run) => Math.max(most, Math.abs(run.summary?.worstDipUsd ?? 0)), 0)
  const openId = search.open
  const chosen = [...ticked].filter((id) => ids.includes(id))

  async function act(work: () => Promise<{ ids: string[]; total: number }>, words: { verb: string }) {
    try {
      const { ids: done, total } = await work()
      setTicked(new Set())
      await refresh()
      onChanged()
      // Only a refusal is said; what went through shows in the table.
      if (done.length < total) {
        showErrorToast(describeBulkResult({ done: done.length, kept: total - done.length, one: "backtest", many: "backtests", verb: words.verb }))
      }
    } catch (error) {
      showErrorToast(getBacktestErrorMessage(error))
    }
  }

  const pin = (run: BacktestListRow) =>
    void act(
      async () => ({ ids: (await pinBacktests([run.id], !run.pinned)).changed, total: 1 }),
      { verb: run.pinned ? "unpinned" : "pinned" }
    )
  const archive = (groupIds: string[], on: boolean) =>
    void act(async () => ({ ids: (await archiveBacktests(groupIds, on)).changed, total: groupIds.length }), {
      verb: on ? "archived" : "brought back",
    })
  const rename = async (run: BacktestListRow, name: string) => {
    try {
      await renameBacktest(run.id, name)
      await refresh()
    } catch (error) {
      showErrorToast(getBacktestErrorMessage(error))
    }
  }

  const remove = async (gone: string[]) => {
    await act(async () => ({ ids: (await deleteBacktests(gone)).deleted, total: gone.length }), { verb: "deleted" })
    // An opened run that was deleted leaves for its table.
    if (search.full && openId && gone.includes(openId)) go({ view: "backtests" })
  }
  const openRecipe = (run: { automationId: string }) =>
    go({ view: "recipes", open: run.automationId, full: true }, { push: true })
  const openChart = (run: { id: string }) => go({ ...search, open: run.id, full: true, coin: undefined }, { push: true })
  const actionsOf = (run: BacktestListRow, own: Parameters<BacktestRecord["actions"]>[0]) =>
    backtestActions({
      ...own,
      run,
      name: rowName(run),
      onOpenCanvas: () => openRecipe(run),
      onPin: () => pin(run),
      onArchive: () => archive([run.id], !run.archived),
      onDelete: () => remove([run.id]),
    })
  const recordOf = (run: BacktestListRow): BacktestRecord => ({
    title: rowName(run),
    name: run.name,
    archived: run.archived,
    onRename: (name) => void rename(run, name),
    onOpenRecipe: () => openRecipe(run),
    actions: (own) => actionsOf(run, own),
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
              setTicked(massOn ? new Set() : new Set([rowMenu.id]))
            },
          }}
          items={(() => {
            const run = runs.find((one) => one.id === rowMenu.id)
            return run ? rowActions.items(actionsOf(run, { onOpenChart: () => openChart(run) })) : []
          })()}
          onClose={() => setRowMenu(null)}
        />
      ) : null}
    </>
  )

  // Opened: the run's chart in the middle, its Result and Trades cards on the right.
  if (search.full && loaded.opened && loaded.opened.run.id === openId) {
    const opened = loaded.opened
    const listed = runs.find((run) => run.id === opened.run.id)
    // A link can open an archived run the list leaves out.
    const row = listed ?? listRowOf(opened.run, opened.coins)
    return (
      <BacktestRunPage
        key={opened.run.id}
        run={opened.run}
        coins={opened.coins}
        openCoin={search.coin && opened.coins.some((coin) => coin.marketKey === search.coin) ? search.coin : null}
        chartView={opened.chartView}
        initialPanelLayouts={opened.panelLayouts}
        heading={headingEnd}
        record={recordOf(row)}
        onBack={() => go({ ...search, full: undefined, coin: undefined }, { push: true })}
        onCoin={(coin, push) => go({ ...search, coin }, { push })}
        frame={(panels) => frame({ ...panels, ids, openId, windows })}
      />
    )
  }

  const header = (
    <CrmListHeader
      tabs={heading}
      // The button that reopens a shut right panel, last in the header.
      end={headingEnd}
      selected={
        chosen.length ? (
          <SelectedMenu
            count={chosen.length}
            onClear={() => setTicked(new Set())}
            pages={{}}
            main={(menu) => (
              <>
                <SelectedMenuRow
                  onClick={() => {
                    menu.close()
                    archive(chosen, !showArchived)
                  }}
                >
                  {showArchived ? <ArchiveRestoreIcon className="size-4" /> : <ArchiveIcon className="size-4" />}
                  {showArchived ? "Bring back" : "Archive"}
                </SelectedMenuRow>
                <SelectedMenuSeparator />
                <SelectedMenuRow
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    menu.close()
                    rowActions.start(
                      deleteAction({
                        title: chosen.length === 1 ? "Delete this backtest?" : `Delete ${chosen.length} backtests?`,
                        description: BACKTEST_GOES,
                        onDelete: () => remove(chosen),
                      })
                    )
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              </>
            )}
          />
        ) : null
      }
      filter={
        <FilterPopover
          count={(showArchived ? 1 : 0) + (recipe ? 1 : 0)}
          onClear={() => go({ ...search, archived: undefined, recipe: undefined })}
          save={null}
        >
          <div className="grid gap-1.5">
            <FieldLabel htmlFor="backtests-recipe">Recipe</FieldLabel>
            <Select
              value={recipe ?? "all"}
              onValueChange={(value) => go({ ...search, recipe: value === "all" ? undefined : value })}
            >
              <SelectTrigger id="backtests-recipe" className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every recipe</SelectItem>
                {recipesRun.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <FieldLabel htmlFor="backtests-which">Which runs</FieldLabel>
            <Select
              value={showArchived ? "archived" : "current"}
              onValueChange={(value) => go({ ...search, archived: value === "archived" ? true : undefined })}
            >
              <SelectTrigger id="backtests-which" className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="current">Current runs</SelectItem>
                <SelectItem value="archived">Including archived</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterPopover>
      }
      menuLabel="More for backtests"
      search={{
        name: "backtests-search",
        label: "Search backtests",
        placeholder: "Search backtests",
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
  )

  const allTicked = ids.length > 0 && ids.every((id) => ticked.has(id))
  const table = (
    <CrmTable<Column>
      name="bots-backtests"
      columns={COLUMNS}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={resetSort}
      listKey={JSON.stringify([query, recipe, showArchived, sort, direction])}
      select={
        massOn
          ? {
              noun: "backtests",
              checked: allTicked ? true : ids.some((id) => ticked.has(id)) ? "indeterminate" : false,
              onToggle: () => {
                if (ids.length === 0) {
                  showErrorToast("There are no backtests here to tick.")
                  return
                }
                setTicked(allTicked ? new Set() : new Set(ids))
              },
            }
          : null
      }
      empty={
        sorted.length > 0 ? null : query || recipe ? (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            {query
              ? `No backtests match "${search.q}".`
              : "This recipe has no backtests here yet. Open it and click Backtest above its canvas."}
            <Button type="button" variant="outline" size="sm" onClick={() => go({ view: "backtests" })}>
              Clear filters
            </Button>
          </span>
        ) : (
          <span className="grid justify-items-center gap-2 whitespace-normal">
            No backtests yet. Give a recipe a pretend wallet, then click Backtest above its canvas.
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
          label={rowName(run)}
          tick={
            massOn
              ? {
                  shown: true,
                  ticked: ticked.has(run.id),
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
          // A press opens the run's chart and graph in the middle; the cog
          // shows its Result on the right (Tyler, 14 Nov 2026: "clicking on
          // the table item should always lead to another dashboard (if there
          // is one) and the cog icon should always open up the right panel",
          // then picked "Swap both", the chart icon becoming the cog). Beside
          // it the recipe's own icon still opens the recipe on its canvas.
          onOpen={() => openChart(run)}
          cog={{
            label: `Show ${rowName(run)} on the right`,
            onPress: () => go({ ...search, open: run.id, full: undefined, coin: undefined }),
          }}
          buttons={[
            {
              label: "Open the recipe",
              icon: <WorkflowIcon className="size-4" />,
              onPress: () => openRecipe(run),
            },
          ]}
          onDelete={() => rowActions.start(actionsOf(run, {}).at(-1)!)}
          onRightClick={(x, y) => setRowMenu({ id: run.id, x, y })}
        >
          <MainCell
            name={rowName(run)}
            lead={run.pinned ? <PinIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Pinned" /> : null}
          >
            {/* A run named by hand keeps the name alone, as drawn. */}
            {showsInterval(run) ? <Chip muted className="bg-muted/60 font-mono">{run.spec.interval}</Chip> : null}
            {run.finishedAt === null ? <Chip>{`${run.coinsDone} of ${run.coinsTotal}`}</Chip> : null}
            {run.archived ? <Chip muted>Archived</Chip> : null}
          </MainCell>
          <TableCell column="meta" className={cn(SHOWS.coins, "text-right font-mono text-muted-foreground tabular-nums")}>
            {run.coinsTotal}
          </TableCell>
          <TableCell column="meta" className="text-right">
            {run.summary ? (
              <span
                className={cn(
                  "inline-block rounded-md px-2 py-0.5 font-mono font-medium tabular-nums",
                  moneyToneSurface(run.summary.madeOrLost)
                )}
              >
                {signedUsd(run.summary.madeOrLost)}
              </span>
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </TableCell>
          <TableCell column="meta" className={SHOWS.worstDip}>
            {run.summary ? (
              // The dip in dollars, then a bar: the deepest listed fills it.
              <span className="flex items-center gap-3">
                <span className="w-20 shrink-0 font-mono tabular-nums">
                  -{usd(Math.abs(run.summary.worstDipUsd))}
                </span>
                <span className="hidden h-1.5 w-28 shrink-0 overflow-hidden rounded-full bg-muted @min-[1050px]:block" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-destructive/70"
                    style={{
                      width: `${deepestDip > 0 ? Math.max(4, (Math.abs(run.summary.worstDipUsd) / deepestDip) * 100) : 0}%`,
                    }}
                  />
                </span>
              </span>
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </TableCell>
          <TableCell column="meta" className={SHOWS.ran}>
            {formatDate(new Date(run.createdAt))}{" "}
            <span className="ml-1 font-mono text-xs text-muted-foreground">{timeOfDay(run.createdAt)}</span>
          </TableCell>
          <TableCell column="meta" className={cn(SHOWS.took, "font-mono tabular-nums")}>
            {/* The heading says Took, so a finished row is the time alone. */}
            {backtestDurationText(run, now).replace(/^Took /, "")}
          </TableCell>
        </CrmTableRow>
      ))}
    </CrmTable>
  )

  const retryRefresh = () => {
    loadBacktests({ includeArchived: showArchived })
      .then(({ runs: next }) => {
        setRead((was) => ({ from: was.from, runs: next }))
        setRefreshError(null)
      })
      .catch((error: unknown) => setRefreshError(getBacktestErrorMessage(error)))
  }
  const middle = (
    <>
      {refreshError ? <ErrorRow message={refreshError} onRetry={retryRefresh} className="shrink-0 border-b" /> : null}
      {table}
    </>
  )

  // The line picked shows its Result card on the right, with Open chart in
  // the footer (Tyler, 10 Nov 2026: "clicking on the table item should open
  // up the right panel to show the results and in the footer have a button to
  // click on to show the chart and graph").
  const picked = loaded.opened && loaded.opened.run.id === openId ? loaded.opened : null
  const pickedRow = picked ? runs.find((run) => run.id === picked.run.id) : undefined
  const right = picked
    ? {
        label: "Backtest",
        content: (
          <BacktestPreviewPanel
            key={picked.run.id}
            run={picked.run}
            coins={picked.coins}
            record={recordOf(pickedRow ?? listRowOf(picked.run, picked.coins))}
            onOpen={() => openChart(picked.run)}
          />
        ),
      }
    : undefined

  return frame({ header, middle, right, ids, openId, windows })
}
