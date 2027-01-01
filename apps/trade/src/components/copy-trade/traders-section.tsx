import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { BookmarkPlusIcon, EyeIcon, EyeOffIcon, FolderIcon, StarIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { AddWalletDropdown } from "@/components/copy-trade/add-wallet-dropdown"
import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { DownloadCell } from "@/components/copy-trade/download-cell"
import { useTraderFiling } from "@/components/copy-trade/folder-cell"
import { starWords, traderActions } from "@/components/copy-trade/trader-actions"
import { TraderFilterFields } from "@/components/copy-trade/trader-filter-fields"
import { TraderPanel } from "@/components/copy-trade/trader-panel"
import { TraderViews } from "@/components/copy-trade/trader-views"
import { useDownloads } from "@/components/copy-trade/use-downloads"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { DashboardTablePagination } from "@/components/shared/dashboard-table"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import { ChoiceCell } from "@/components/shared/table-cells"
import { ListTabs, ListTabsProvider, type DashboardListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import {
  followTraderList,
  getCopyTradeErrorMessage,
  removeTraderFolder,
  setTradersHidden,
} from "@/lib/api/trade/copy-trade"
import { traderFiltersOf, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import {
  describeTraderFilters,
  firstDirection,
  keptTraderFilters,
  readTraderFilters,
  TRADER_LIST_LABELS,
  TRADER_LISTS,
  traderListOf,
  type TraderFilters,
  type TraderListKey,
  type TraderSort,
} from "@/lib/copy-trade/filters"
import { hearingWords } from "@/lib/copy-trade/listen-state"
import { winRateText } from "@/lib/copy-trade/ranking"
import { DEFAULT_TRADER_PERIOD } from "@/lib/copy-trade/rules"
import { TRADER_VIEWS_SCREEN, type TraderScan } from "@/lib/copy-trade/scans"
import { ageText, firstTraderOrder, sortTraders, winLossText } from "@/lib/copy-trade/sort-traders"
import { styleLabel } from "@/lib/copy-trade/style-labels"
import type { TraderList, TraderListState } from "@/lib/copy-trade/trader"
import { TRADER_COLUMNS } from "@/lib/copy-trade/trader-columns"
import { shortAddress, traderName } from "@/lib/copy-trade/trader-names"
import { formatTimeAgo } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import type { SavedView } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatChange, formatWholeUsd } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

const COLUMN_CLASS = new Map(TRADER_COLUMNS.map((column) => [column.key, column.className]))

/** Hyperliquid's file is read every hour, so past this something is wrong. */
const FILE_IS_OLD_MS = 3 * 60 * 60_000

/**
 * The Traders table: Hyperliquid's wallets with the best Rating for the period
 * picked. The Rating is made of the win rate, the number of trades, the average
 * win against the average loss and the account's age (`rating.ts`).
 *
 * - **The tabs** are Winners, All and Favorites. Winners is the best Ratings
 *   whatever heading is picked, and a heading only orders them.
 * - **A line** opens the trader's trades in the middle. Its cog shows them on
 *   the right, its star makes them a favorite.
 * - **Filter** holds the saved views, the period, the slices, folders, floors
 *   and style labels. A saved view is also a scan on the left page.
 */
export function TradersSection({
  list,
  scans,
  openScanId,
  fresh,
  onOpenView,
  makingScan,
  onMakingScan,
  search,
  headingEnd,
  frame,
  go,
}: {
  list: TraderList
  scans: TraderScan[]
  /** The scan whose filters are showing. */
  openScanId: string | null
  /** Who is new in the scan showing. */
  fresh: ReadonlySet<string> | null
  onOpenView: (view: SavedView) => void
  /** The left page's New scan asked for a name. */
  makingScan: boolean
  onMakingScan: (making: boolean) => void
} & CopyTradeSectionProps) {
  const here = React.useMemo(
    (): SavedViewsScreen => ({
      screen: TRADER_VIEWS_SCREEN,
      describe: (saved, names) =>
        describeTraderFilters(saved, list.rules, typeof saved.folder === "string" ? names[saved.folder] : undefined),
      kept: keptTraderFilters,
    }),
    [list.rules]
  )
  const router = useRouter()
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const filters = traderFiltersOf(search)
  const period = filters.period ?? DEFAULT_TRADER_PERIOD
  const tab = traderListOf(filters)
  const { sort, dir: direction } = firstTraderOrder(search.sort, search.dir)
  const rows = React.useMemo(() => sortTraders(list.rows, sort, direction), [list.rows, sort, direction])
  const ids = rows.map((row) => row.address)
  const openId = search.open ?? ids[0]
  const downloadOf = useDownloads(list.rows, refresh)

  const change = (values: Partial<CopyTradeSearch>) => go({ ...search, ...values })
  const setFilters = (next: TraderFilters, open = search.open) =>
    go({ view: "traders", open, sort: search.sort, dir: search.dir, ...readTraderFilters(next) })
  // A filter narrows the tab it was picked in, and never moves to another.
  const filter = (values: Partial<TraderFilters>) => setFilters({ ...filters, list: tab, ...values })
  const pickTab = (list: TraderListKey) => setFilters({ ...filters, list }, undefined)
  const setCount = Object.keys(keptTraderFilters({ ...filters, list: undefined, q: undefined })).length
  const clearFilters = () => setFilters({ list: tab })
  const tabs: DashboardListTabs = {
    name: "Traders",
    tabs: TRADER_LISTS.map((key) => ({ key, label: TRADER_LIST_LABELS[key], count: list.counts[key] })),
    shown: TRADER_LISTS.length,
    onPick: (key) => pickTab(key as TraderListKey),
  }
  const toggleSort = (column: TraderSort) => {
    const next = column === sort ? (direction === "asc" ? "desc" : "asc") : firstDirection(column)
    change({
      sort: column === "rating" ? undefined : column,
      dir: next === firstDirection(column) ? undefined : next,
      page: undefined,
    })
  }

  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const act = (work: () => Promise<unknown>) =>
    run(async () => {
      await work()
      await refresh()
    })
  const filing = useTraderFiling(list.folders, refresh)
  const rowActions = useRowActions()
  const openCopy = (id: string) => go({ view: "copying", open: id, full: true }, { push: true })
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, ids.join("\n"))
  const ticked = rows.filter((row) => selection.selected.has(row.address))
  const tickedIds = ticked.map((row) => row.address)
  const toggleMassSelect = () => {
    selection.clear()
    setMassSelect(!massSelect)
  }
  const [rowMenu, setRowMenu] = React.useState<{ address: string; x: number; y: number } | null>(null)
  const pointed = rowMenu ? rows.find((row) => row.address === rowMenu.address) : undefined
  const [saving, setSaving] = React.useState(false)
  const [deletingFolder, setDeletingFolder] = React.useState(false)
  const folder = list.folders.find((one) => one.id === filters.folder)

  const header = (
    <CrmListHeader
      tabs={
        <>
          <ListTabs value={tab} />
          {tab === "favorites" && list.state.hearing !== "hearing" ? (
            <span className="min-w-0 truncate text-xs text-amber-700 dark:text-amber-300">
              {hearingWords(list.state.hearing)}
            </span>
          ) : (
            <ListAge state={list.state} />
          )}
        </>
      }
      end={headingEnd}
      selected={
        massSelect && ticked.length ? (
          <SelectedMenu
            count={ticked.length}
            busy={busy || filing.busy}
            onClear={selection.clear}
            pages={{
              folder: {
                title: "Folder",
                content: (menu) =>
                  filing.options.map((option) => (
                    <SelectedMenuRow
                      key={option.value}
                      onClick={() => {
                        menu.close()
                        void filing.pick(option.value, tickedIds)
                      }}
                    >
                      {option.label}
                    </SelectedMenuRow>
                  )),
              },
            }}
            main={(menu) => {
              const follow = ticked.some((row) => !row.following)
              const hide = ticked.some((row) => !row.hidden)
              return (
                <>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void act(() => followTraderList(tickedIds, follow))
                    }}
                  >
                    <StarIcon className="size-4 text-muted-foreground" />
                    {starWords(!follow)}
                  </SelectedMenuRow>
                  <SelectedMenuRow page="folder" onClick={() => menu.step("folder")}>
                    <FolderIcon className="size-4 text-muted-foreground" />
                    Folder
                  </SelectedMenuRow>
                  <SelectedMenuRow
                    onClick={() => {
                      menu.close()
                      void act(() => setTradersHidden(tickedIds, hide))
                    }}
                  >
                    {hide ? (
                      <EyeOffIcon className="size-4 text-muted-foreground" />
                    ) : (
                      <EyeIcon className="size-4 text-muted-foreground" />
                    )}
                    {hide ? "Hide" : "Show again"}
                  </SelectedMenuRow>
                </>
              )
            }}
          />
        ) : null
      }
      filter={
          <FilterPopover
            count={setCount}
            onClear={clearFilters}
            save={
              <Button
                type="button"
                onClick={() => {
                  if (Object.keys(keptTraderFilters(filters)).length) return setSaving(true)
                  showErrorToast("Pick a tab or a filter first, so the view shows something.")
                }}
              >
                <BookmarkPlusIcon className="size-4" />
                Save as view
              </Button>
            }
          >
            <TraderViews
              views={scans}
              openId={openScanId}
              rules={list.rules}
              folders={list.folders}
              onOpen={onOpenView}
            />
            <TraderFilterFields filters={filters} folders={list.folders} rules={list.rules} onChange={filter} />
            {folder ? (
              <Button type="button" variant="ghost" className="justify-start text-destructive" onClick={() => setDeletingFolder(true)}>
                <Trash2Icon className="size-4" />
                Delete the folder {folder.name}
              </Button>
            ) : null}
          </FilterPopover>
      }
      primary={
        <AddWalletDropdown
          onAdded={(address) => go({ view: "traders", show: "added", open: address, full: true }, { push: true })}
        />
      }
      menuLabel="More for traders"
      search={{
        name: "trader-search",
        label: "Search traders",
        placeholder: "Name or address",
        value: filters.q ?? "",
        onChange: (text) => filter({ q: text.trim() ? text : undefined }),
      }}
      massSelect={{ on: massSelect, onToggle: toggleMassSelect }}
    />
  )

  const table = (
    <CrmTable<TraderSort>
      name="copy-traders"
      columns={TRADER_COLUMNS}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      onSortReset={() => change({ sort: undefined, dir: undefined, page: undefined })}
      listKey={JSON.stringify([filters, sort, direction, list.page])}
      select={
        massSelect
          ? {
              noun: "traders",
              disabled: ids.length === 0,
              checked: selection.selectAllState(ids),
              onToggle: () => selection.toggleVisible(ids),
            }
          : null
      }
      empty={
        rows.length ? null : (
          <span className="whitespace-normal">
            <NoTraders list={list} tab={tab} filters={filters} onClear={clearFilters} onShowAll={() => pickTab("all")} />
          </span>
        )
      }
      after={
        tab === "winners" && list.matches > rows.length ? (
          <p className="px-6 py-3 text-sm text-muted-foreground">
            {`The ${rows.length.toLocaleString("en-US")} best Ratings of ${list.matches.toLocaleString("en-US")} winners. Filter to see others, or show more in the left ⋮, The list.`}
          </p>
        ) : null
      }
    >
      {rows.map((row) => {
        const name = traderName(row)
        return (
          <CrmTableRow
            key={row.address}
            open={row.address === openId}
            label={name}
            tick={
              massSelect
                ? {
                    shown: true,
                    ticked: selection.selected.has(row.address),
                    onToggle: () => selection.toggle(row.address),
                  }
                : null
            }
            onOpen={() => go({ ...search, open: row.address, full: true }, { push: true })}
            cog={{
              label: `Show ${name} on the right`,
              onPress: () => go({ ...search, open: row.address }, { onRight: true }),
            }}
            buttons={[
              {
                label: row.following ? `Remove ${name} from favorites` : `Make ${name} a favorite`,
                icon: <StarIcon className={cn("size-4", row.following && "fill-amber-400 text-amber-500")} />,
                onPress: () => void act(() => followTraderList([row.address], !row.following)),
              },
            ]}
            onRightClick={(x, y) => setRowMenu({ address: row.address, x, y })}
          >
            <MainCell name={name} line={row.whyNot ?? undefined}>
              {/* A narrow table keeps its room for the chips that are about you. */}
              {row.name ? <span className="hidden shrink-0 text-xs text-muted-foreground @min-[1100px]:inline">{shortAddress(row.address)}</span> : null}
              {row.vault ? <Chip muted className="hidden @min-[550px]:inline-flex">Vault</Chip> : null}
              {row.running.length ? <Chip muted>Copying</Chip> : null}
              {fresh?.has(row.address) ? <Chip>New</Chip> : null}
            </MainCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("rating")}>
              {row.rating ?? "-"}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("win")}>
              {winRateText(row.won, row.trades)}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("trades")}>
              {row.trades.toLocaleString("en-US")}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("status")}>
              <DownloadCell download={downloadOf(row)} />
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("average")}>
              {row.trades > 0 ? formatWholeUsd(row.averageUsd) : <NotKnown />}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("winloss")}>
              {row.trades > 0 ? winLossText(row) : <NotKnown />}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("age")}>
              {ageText(row.ageDays)}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("account")}>
              {row.accountValue === null ? <NotKnown /> : formatWholeUsd(row.accountValue)}
            </TableCell>
            <TableCell column="meta" className={cn(COLUMN_CLASS.get("made"), row.made !== null && moneyTone(row.made))}>
              {row.made === null ? <NotKnown /> : formatChange(row.made / 100)}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("stretch")}>
              {row.worstStretch === null ? <NotKnown /> : `-${row.worstStretch.toFixed(1)}%`}
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("style")}>
              <span className="flex items-center gap-1">
                {row.styles.map((key) => (
                  <Chip key={key} muted>
                    {styleLabel(key, list.rules)}
                  </Chip>
                ))}
              </span>
            </TableCell>
            <TableCell column="meta" className={COLUMN_CLASS.get("folder")}>
              <ChoiceCell
                label={`Folder of ${name}: ${filing.nameOf(filing.selected(row.folderId)) ?? "none"}`}
                value={filing.selected(row.folderId)}
                options={filing.options}
                onPick={(picked) => filing.pick(picked, [row.address])}
              >
                {(picked) =>
                  filing.nameOf(picked) ? <Chip muted>{filing.nameOf(picked)}</Chip> : <span className="text-muted-foreground">None</span>
                }
              </ChoiceCell>
            </TableCell>
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )

  return frame({
    header: <ListTabsProvider value={tabs}>{header}</ListTabsProvider>,
    middle: (
      <>
        {table}
        {list.counts[tab] > list.pageSize ? (
          <div className="border-t">
            <DashboardTablePagination
              page={list.page}
              pageSize={list.pageSize}
              total={list.counts[tab]}
              totalPages={Math.ceil(list.counts[tab] / list.pageSize)}
              onPageChange={(page) => change({ page: page > 1 ? page : undefined })}
            />
          </div>
        ) : null}
      </>
    ),
    ids,
    openId,
    right: {
      label: "Trader",
      content: (
        <TraderPanel
          address={openId}
          period={period}
          refreshes={list}
          folders={list.folders}
          onChanged={refresh}
          onPickDay={(day) => go({ ...search, open: openId, full: true, day }, { push: true })}
          onOpenTrader={(address) => go({ ...search, open: address, full: true }, { push: true })}
          onOpenCopy={openCopy}
        />
      ),
    },
    windows: (
      <>
        {filing.window}
        {rowActions.asked}
        {rowMenu && pointed ? (
          <CrmRowMenu
            at={rowMenu}
            massSelect={{ on: massSelect, onToggle: toggleMassSelect }}
            onClose={() => setRowMenu(null)}
            items={rowActions.items(
              traderActions({
                trader: { ...pointed, name: traderName(pointed) },
                running: pointed.running,
                busy,
                act: (work) => void act(work),
                onChanged: refresh,
                onOpenCopy: openCopy,
              })
            )}
          />
        ) : null}
        <SaveViewDialog
          open={saving || makingScan}
          here={here}
          filters={keptTraderFilters(filters)}
          onClose={() => {
            setSaving(false)
            onMakingScan(false)
          }}
        />
        <QuestionDropdown
          open={deletingFolder && folder !== undefined}
          onOpenChange={setDeletingFolder}
          title={`Delete the folder ${folder?.name ?? ""}?`}
          description="Its traders stay in the table, in no folder."
          confirmLabel="Delete folder"
          destructive
          loading={busy}
          onConfirm={() =>
            void run(async () => {
              if (folder) await removeTraderFolder(folder.id)
              setDeletingFolder(false)
              filter({ folder: undefined })
              await refresh()
            })
          }
        />
      </>
    ),
  })
}

function NotKnown() {
  return <span className="text-muted-foreground">Not known</span>
}

/** What Trade still does to the list, or null when it is done. */
function stillReading({ read, toRead, readLimit, toSize, counting }: TraderListState): string | null {
  const most = readLimit === null ? toRead : Math.min(readLimit, toRead)
  const words = [
    read < most ? `Reading ${most.toLocaleString("en-US")} wallets, ${read.toLocaleString("en-US")} done` : null,
    toSize > 0 ? `${toSize.toLocaleString("en-US")} to read again for the smallest trade` : null,
    counting > 0 ? `Counting ${counting.toLocaleString("en-US")} again` : null,
  ]
  return words.filter((one) => one !== null).join(" · ") || null
}

/**
 * How fresh the list is, after the section's name: how far Trade is with the
 * wallets, or when Hyperliquid's file was last read, in amber once that is more
 * than three hours ago. A minute can pass between the server drawing it and the
 * browser, so the two are allowed to differ here.
 */
function ListAge({ state }: { state: TraderListState }) {
  // The age moves on while the page stays open; nothing is read again for it.
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const old = state.fileReadAt !== null && now - state.fileReadAt > FILE_IS_OLD_MS
  if (state.fileReadAt === null) return null
  if (old) {
    return (
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
        <TriangleAlertIcon className="size-4 shrink-0" />
        <span className="truncate" suppressHydrationWarning>
          List from {formatTimeAgo(new Date(state.fileReadAt))}
        </span>
      </span>
    )
  }
  return (
    <span className="min-w-0 truncate text-xs text-muted-foreground @max-5xl:hidden" suppressHydrationWarning>
      {stillReading(state) ?? `Read ${formatTimeAgo(new Date(state.fileReadAt)).toLowerCase()}`}
    </span>
  )
}

function NoTraders({
  list: { state, counts },
  tab,
  filters,
  onClear,
  onShowAll,
}: {
  list: TraderList
  tab: TraderListKey
  filters: TraderFilters
  onClear: () => void
  onShowAll: () => void
}) {
  const elsewhere = tab !== "all" && counts.all > 0
  const narrowed = Object.keys(keptTraderFilters({ ...filters, list: undefined, period: undefined })).length > 0
  if (narrowed) {
    return (
      <span className="grid justify-items-center gap-2">
        {filters.q ? `No traders match "${filters.q}".` : "No traders match those filters."}
        {elsewhere ? (
          <Button type="button" variant="outline" size="sm" onClick={onShowAll}>
            {`Show the ${counts.all.toLocaleString("en-US")} in All`}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </span>
    )
  }
  if (tab === "favorites") {
    return (
      <span className="grid justify-items-center gap-2">
        No favorites yet. The star on a trader's line keeps them here.
        {elsewhere ? (
          <Button type="button" variant="outline" size="sm" onClick={onShowAll}>
            Show every trader
          </Button>
        ) : null}
      </span>
    )
  }
  if (state.fileReadAt === null) {
    return state.fileError
      ? "Hyperliquid's list of traders could not be read. Trade tries again by itself."
      : "Trade is about to read Hyperliquid's list of traders for the first time."
  }
  return state.read < state.toRead
    ? "Nobody ranks for this period yet. Trade is still reading wallets."
    : "Nobody ranks for this period. The rules are in the left ⋮, The list."
}
