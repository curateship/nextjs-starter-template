import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { BookmarkPlusIcon, EyeIcon, EyeOffIcon, FolderIcon, StarIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react"

import { AddWalletDropdown } from "@/components/copy-trade/add-wallet-dropdown"
import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { useTraderFiling } from "@/components/copy-trade/folder-cell"
import { TraderFilterFields } from "@/components/copy-trade/trader-filter-fields"
import { TraderPanel } from "@/components/copy-trade/trader-panel"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { SavedViewsControls, SaveViewDialog, type SavedViewsScreen } from "@/components/shared/saved-views"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ChoiceCell } from "@/components/shared/table-cells"
import { ViewMenu } from "@/components/shared/view-menu"
import { ColumnsMenu } from "@/components/trade/columns-menu"
import { Button } from "@/components/ui/button"
import { TableCell } from "@/components/ui/table"
import {
  followTraderList,
  getCopyTradeErrorMessage,
  removeTraderFolder,
  saveTraderColumns,
  setTradersHidden,
} from "@/lib/api/trade/copy-trade"
import { traderFiltersOf, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import {
  describeTraderFilters,
  firstDirection,
  keptTraderFilters,
  readTraderFilters,
  type TraderFilters,
  type TraderSort,
} from "@/lib/copy-trade/filters"
import { hearingWords } from "@/lib/copy-trade/listen-state"
import { winRateText } from "@/lib/copy-trade/ranking"
import {
  DEFAULT_TRADER_PERIOD,
  TRADER_PERIOD_LABELS,
  TRADER_PERIODS,
  type TraderPeriod,
} from "@/lib/copy-trade/rules"
import { TRADER_VIEWS_SCREEN, type TraderScan } from "@/lib/copy-trade/scans"
import { ageText, sortTraders } from "@/lib/copy-trade/sort-traders"
import { styleLabel } from "@/lib/copy-trade/style-labels"
import type { TraderList, TraderListState } from "@/lib/copy-trade/trader"
import { TRADER_COLUMNS, type HidableTraderColumn, type TraderColumn } from "@/lib/copy-trade/trader-columns"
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

/**
 * How wide the middle has to be for a column to show. Win rate, Trades,
 * Average trade and Account age always do: they are what the list is ranked
 * on. Folder drops out first, then Style, then Account size. Each width is the
 * columns before it added up, so a row's star and cog always stay in view.
 */
const COLUMN_CLASS: Partial<Record<TraderColumn, string>> = {
  name: "min-w-60",
  made: "hidden @min-[61rem]:table-cell",
  stretch: "hidden @min-[70.5rem]:table-cell",
  account: "hidden @min-[80rem]:table-cell",
  style: "hidden @min-[100.5rem]:table-cell",
  folder: "hidden @min-[105.5rem]:table-cell",
}

const HIDABLE = TRADER_COLUMNS.filter(
  (column): column is Extract<(typeof TRADER_COLUMNS)[number], { key: HidableTraderColumn }> => column.key !== "name"
)

/** Hyperliquid's file is read every hour, so past this something is wrong. */
const FILE_IS_OLD_MS = 3 * 60 * 60_000

/**
 * The Traders table: Hyperliquid's wallets with the highest win rate for the
 * period picked (Tyler, 31 Dec 2026: "top 500 traders with highest win rate,
 * average amounts in trade and account age").
 *
 * - **A line** opens the trader's trades in the middle. Its cog shows them on
 *   the right, its star follows them.
 * - **Filter** holds the slices, folders, floors and style labels. The set can
 *   be saved as a view, which is also a scan on the left page.
 * - **The rows** are the highest win rates whatever the heading picked, and a
 *   heading only orders them.
 */
export function TradersSection({
  list,
  hiddenColumns: savedHidden,
  scans,
  fresh,
  onOpenView,
  makingScan,
  onMakingScan,
  search,
  heading,
  headingEnd,
  frame,
  go,
}: {
  list: TraderList
  hiddenColumns: HidableTraderColumn[]
  scans: TraderScan[]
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
  const sort: TraderSort = search.sort ?? "win"
  const direction = search.dir ?? firstDirection(sort)
  const rows = React.useMemo(() => sortTraders(list.rows, sort, direction), [list.rows, sort, direction])
  const ids = rows.map((row) => row.address)
  const openId = search.open ?? ids[0]

  const change = (values: Partial<CopyTradeSearch>) => go({ ...search, ...values })
  const filter = (values: Partial<TraderFilters>) => change(values)
  const setFilters = (next: TraderFilters) => go({ view: "traders", open: search.open, sort: search.sort, dir: search.dir, ...next })
  // The period is a choice of its own in the header, not a filter that is set.
  const setCount = Object.keys(keptTraderFilters({ ...filters, period: undefined, q: undefined })).length
  const clearFilters = () => setFilters({ period: filters.period })
  const toggleSort = (column: TraderSort) => {
    const next = column === sort ? (direction === "asc" ? "desc" : "asc") : firstDirection(column)
    change({
      sort: column === "win" ? undefined : column,
      dir: next === firstDirection(column) ? undefined : next,
    })
  }

  const [hidden, setHidden] = React.useState(savedHidden)
  const toggleColumn = (key: HidableTraderColumn) => {
    const next = hidden.includes(key) ? hidden.filter((one) => one !== key) : [...hidden, key]
    setHidden(next)
    saveTraderColumns(next).catch((error: unknown) => {
      setHidden(hidden)
      showErrorToast(getCopyTradeErrorMessage(error))
    })
  }
  const shows = (key: TraderColumn) => key === "name" || !hidden.includes(key)
  const columns = TRADER_COLUMNS.filter((column) => shows(column.key)).map((column): TableHeaderColumn<TraderSort> => {
    const look = { label: column.label, className: COLUMN_CLASS[column.key] }
    if (column.key === "style" || column.key === "folder") {
      return { ...look, key: column.key, sortable: false, column: "meta" }
    }
    return { ...look, key: column.key, column: column.key === "name" ? "main" : "meta" }
  })

  const [run, busy] = useAsyncAction(getCopyTradeErrorMessage)
  const act = (work: () => Promise<unknown>) =>
    run(async () => {
      await work()
      await refresh()
    })
  const filing = useTraderFiling(list.folders, refresh)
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
          {heading}
          {filters.show === "following" && list.state.hearing !== "hearing" ? (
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
                    {follow ? "Follow" : "Stop following"}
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
        <>
          <FilterPopover
            count={setCount}
            onClear={clearFilters}
            save={
              <Button type="button" disabled={setCount === 0} onClick={() => setSaving(true)}>
                <BookmarkPlusIcon className="size-4" />
                Save as view
              </Button>
            }
          >
            <TraderFilterFields filters={filters} folders={list.folders} rules={list.rules} onChange={filter} />
            {folder ? (
              <Button type="button" variant="ghost" className="justify-start text-destructive" onClick={() => setDeletingFolder(true)}>
                <Trash2Icon className="size-4" />
                Delete the folder {folder.name}
              </Button>
            ) : null}
          </FilterPopover>
          <SavedViewsControls
            here={here}
            views={scans}
            filters={keptTraderFilters(filters)}
            saveButton={false}
            buttonVariant="ghost"
            onOpen={onOpenView}
            onClose={() => setFilters({})}
            editFields={({ filters: editing, change: edit }) => (
              <TraderFilterFields
                filters={readTraderFilters(editing)}
                folders={list.folders}
                rules={list.rules}
                onChange={edit}
              />
            )}
          />
        </>
      }
      view={
        <ViewMenu
          label="Period"
          value={period}
          onValueChange={(value) =>
            filter({ period: value === DEFAULT_TRADER_PERIOD ? undefined : (value as TraderPeriod) })
          }
          choices={TRADER_PERIODS.map((one) => ({ value: one, label: TRADER_PERIOD_LABELS[one] }))}
        />
      }
      primary={
        <>
          <AddWalletDropdown
            onAdded={(address) => go({ view: "traders", show: "added", open: address, full: true }, { push: true })}
          />
          <ColumnsMenu columns={HIDABLE} hidden={hidden} onToggle={toggleColumn} />
        </>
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
      columns={columns}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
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
      empty={rows.length ? null : <NoTraders state={list.state} filters={filters} onClear={clearFilters} />}
      after={
        list.matches > rows.length ? (
          <p className="px-6 py-3 text-sm text-muted-foreground">
            {`The ${rows.length.toLocaleString("en-US")} highest win rates of ${list.matches.toLocaleString("en-US")} traders. Filter to see others, or show more in Settings, Copy trade.`}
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
                label: row.following ? `Stop following ${name}` : `Follow ${name}`,
                icon: <StarIcon className={cn("size-4", row.following && "fill-amber-400 text-amber-500")} />,
                onPress: () => void act(() => followTraderList([row.address], !row.following)),
              },
            ]}
            onRightClick={(x, y) => setRowMenu({ address: row.address, x, y })}
          >
            <MainCell name={name} line={row.whyNot ?? undefined}>
              {row.name ? <span className="shrink-0 text-xs text-muted-foreground">{shortAddress(row.address)}</span> : null}
              {row.vault ? <Chip muted>Vault</Chip> : null}
              {fresh?.has(row.address) ? <Chip>New</Chip> : null}
            </MainCell>
            {shows("win") ? <TableCell column="meta">{winRateText(row.won, row.trades)}</TableCell> : null}
            {shows("trades") ? <TableCell column="meta">{row.trades.toLocaleString("en-US")}</TableCell> : null}
            {shows("average") ? (
              <TableCell column="meta">{row.trades > 0 ? formatWholeUsd(row.averageUsd) : <NotKnown />}</TableCell>
            ) : null}
            {shows("age") ? <TableCell column="meta">{ageText(row.ageDays)}</TableCell> : null}
            {shows("account") ? (
              <TableCell column="meta" className={COLUMN_CLASS.account}>
                {row.accountValue === null ? <NotKnown /> : formatWholeUsd(row.accountValue)}
              </TableCell>
            ) : null}
            {shows("made") ? (
              <TableCell column="meta" className={cn(COLUMN_CLASS.made, row.made !== null && moneyTone(row.made))}>
                {row.made === null ? <NotKnown /> : formatChange(row.made / 100)}
              </TableCell>
            ) : null}
            {shows("stretch") ? (
              <TableCell column="meta" className={COLUMN_CLASS.stretch}>
                {row.worstStretch === null ? <NotKnown /> : `-${row.worstStretch.toFixed(1)}%`}
              </TableCell>
            ) : null}
            {shows("style") ? (
              <TableCell column="meta" className={COLUMN_CLASS.style}>
                <span className="flex items-center gap-1">
                  {row.styles.map((key) => (
                    <Chip key={key} muted>
                      {styleLabel(key, list.rules)}
                    </Chip>
                  ))}
                </span>
              </TableCell>
            ) : null}
            {shows("folder") ? (
              <TableCell column="meta" className={COLUMN_CLASS.folder}>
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
            ) : null}
          </CrmTableRow>
        )
      })}
    </CrmTable>
  )

  return frame({
    header,
    middle: table,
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
          onOpenTrader={(address) => go({ ...search, open: address, full: true }, { push: true })}
          onOpenCopy={(id) => go({ view: "copying", open: id, full: true }, { push: true })}
        />
      ),
    },
    windows: (
      <>
        {filing.window}
        {rowMenu && pointed ? (
          <CrmRowMenu
            at={rowMenu}
            massSelect={{ on: massSelect, onToggle: toggleMassSelect }}
            onClose={() => setRowMenu(null)}
            items={[
              {
                label: pointed.following ? "Stop following" : "Follow",
                icon: <StarIcon className="size-4" />,
                onSelect: () => void act(() => followTraderList([pointed.address], !pointed.following)),
              },
              {
                label: pointed.hidden ? "Show again" : "Hide",
                icon: pointed.hidden ? <EyeIcon className="size-4" /> : <EyeOffIcon className="size-4" />,
                onSelect: () => void act(() => setTradersHidden([pointed.address], !pointed.hidden)),
              },
            ]}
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

/**
 * How fresh the list is, after the section's name: how far the first read has
 * got, or when Hyperliquid's file was last read, in amber once that is more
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
  const most = state.readLimit === null ? state.toRead : Math.min(state.readLimit, state.toRead)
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
      {state.read < most
        ? `Reading ${most.toLocaleString("en-US")} wallets, ${state.read.toLocaleString("en-US")} done`
        : `Read ${formatTimeAgo(new Date(state.fileReadAt)).toLowerCase()}`}
    </span>
  )
}

function NoTraders({
  state,
  filters,
  onClear,
}: {
  state: TraderListState
  filters: TraderFilters
  onClear: () => void
}) {
  if (Object.keys(keptTraderFilters({ ...filters, period: undefined })).length > 0) {
    return (
      <span className="grid justify-items-center gap-2">
        {filters.q ? `No traders match "${filters.q}".` : "No traders match those filters."}
        <Button type="button" variant="outline" size="sm" onClick={onClear}>
          Clear filters
        </Button>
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
    : "Nobody ranks for this period. The rules are in Settings, Copy trade."
}
