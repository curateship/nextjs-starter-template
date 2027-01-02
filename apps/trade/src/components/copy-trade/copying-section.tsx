import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { PauseIcon, PlayIcon, SquareIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { copyActions } from "@/components/copy-trade/copy-actions"
import { StopCopiesView } from "@/components/copy-trade/copy-dropdown"
import { CopyPanel } from "@/components/copy-trade/copy-panel"
import { CopyRecord } from "@/components/copy-trade/copy-record"
import type { CopyTradeSectionProps } from "@/components/copy-trade/copy-trade-dashboard"
import { NoneYet } from "@/components/copy-trade/empty-words"
import { StopAllCopies } from "@/components/copy-trade/stop-all-copies"
import { useKeptFresh } from "@/components/copy-trade/use-kept-fresh"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ListTabs, ListTabsProvider, type DashboardListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TableCell } from "@/components/ui/table"
import { getCopyTradeErrorMessage, loadMyCopies, pauseCopy, resumeCopy } from "@/lib/api/trade/copy-trade"
import type { CopyListRow } from "@/lib/copy-trade/copies"
import { copyNeedsYou, copyStatus, unpricedWords } from "@/lib/copy-trade/copy-needs"
import { COPY_SHOW_LABELS, COPY_SHOWS, type CopyTradeSearch } from "@/lib/copy-trade/copy-trade-search"
import { hearingWords, type Hearing } from "@/lib/copy-trade/listen-state"
import {
  filterCopies,
  FIRST_COPY_ORDER,
  nextCopyOrder,
  sortCopies,
  speedText,
  type CopySort,
} from "@/lib/copy-trade/sort-copies"
import { traderName } from "@/lib/copy-trade/trader-names"
import { formatDate } from "@/lib/format/format-time"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatChange } from "@/lib/trade/format"
import { moneyTone } from "@/lib/trade/money-tone"
import { cn } from "@/lib/utils"

/**
 * How wide the middle has to be for a column to show. Made / lost always does,
 * and Started drops out first. Without Status, the dot still says how a copy stands.
 */
const COLUMNS: TableHeaderColumn<CopySort>[] = [
  { key: "name", label: "Trader", column: "main", className: "min-w-40 sm:min-w-56" },
  { key: "status", label: "Status", column: "meta", className: "hidden @min-[500px]:table-cell" },
  { key: "wallet", label: "Your wallet", column: "meta", className: "hidden @min-[64.5rem]:table-cell" },
  { key: "made", label: "Made / lost", column: "meta" },
  { key: "trader", label: "The trader", column: "meta", className: "hidden @min-[47.5rem]:table-cell" },
  { key: "copied", label: "Copied", column: "meta", className: "hidden @min-[660px]:table-cell" },
  { key: "skipped", label: "Skipped", column: "meta", className: "hidden @min-[55rem]:table-cell" },
  { key: "speed", label: "Speed", column: "meta", className: "hidden @min-[71rem]:table-cell" },
  { key: "started", label: "Started", column: "meta", className: "hidden @min-[79rem]:table-cell" },
]
const COLUMN_CLASS = new Map(COLUMNS.map((column) => [column.key, column.className]))

/** "0x85ec…2052, practice": the wallet and the money in it, for one cell. */
const walletWords = (copy: CopyListRow) =>
  copy.money === "practice" ? `${copy.walletLabel}, practice` : copy.walletLabel

/**
 * The copies, and the one picked on the right.
 *
 * - **It opens on the ones still running or paused.** Stopped ones show when
 *   Filter's Show row asks for them.
 * - **Needs you** is its second tab: the copies that paused themselves.
 * - **Right-click** on a row lists what its footer does.
 */
export function CopyingSection({
  copies: loaded,
  hearing: heard,
  search,
  headingEnd,
  frame,
  go,
}: { copies: CopyListRow[]; hearing: Hearing } & CopyTradeSectionProps) {
  const router = useRouter()
  const refresh = React.useCallback(() => router.invalidate(), [router])
  const first = React.useMemo(() => ({ rows: loaded, hearing: heard }), [loaded, heard])
  const { rows: copies, hearing } = useKeptFresh(first, loadMyCopies)
  const [order, setOrder] = React.useState(FIRST_COPY_ORDER)
  const filters = { show: search.copies, needs: search.needs, q: search.q }
  const rows = sortCopies(filterCopies(copies, filters), order)
  const ids = rows.map((row) => row.id)
  const openId = search.open ?? ids[0]
  const open = copies.find((copy) => copy.id === openId)

  const change = (values: Partial<CopyTradeSearch>) => go({ ...search, ...values })
  const openTrader = (address: string) => go({ view: "traders", open: address, full: true }, { push: true })
  // The new copy of Go real runs, so a list of stopped ones has to let it in.
  const openCopy = (id: string) => go({ view: "copying", open: id, full: search.full }, { push: true })
  const right = {
    label: "Copy",
    content: (
      <CopyPanel
        key={open?.id}
        copy={open}
        hearing={hearing}
        onChanged={refresh}
        onOpenTrader={openTrader}
        onOpenCopy={openCopy}
        day={search.day}
        onPickDay={(day) =>
          go({ ...search, open: openId, full: true, tab: undefined, day, trade: undefined }, { push: !search.full })
        }
      />
    ),
  }

  const rowActions = useRowActions()
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, ids.join("\n"))
  const ticked = rows.filter((row) => selection.selected.has(row.id))
  const toggleMassSelect = () => {
    selection.clear()
    setMassSelect(!massSelect)
  }
  const [rowMenu, setRowMenu] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const pointed = rowMenu ? rows.find((row) => row.id === rowMenu.id) : undefined
  const [busy, setBusy] = React.useState(false)
  // One after another, so the copies that could be changed are, and the rest are named.
  const each = async (list: readonly CopyListRow[], change: (id: string) => Promise<unknown>) => {
    setBusy(true)
    const failed: string[] = []
    for (const copy of list) {
      await change(copy.id).catch((error: unknown) =>
        failed.push(`${traderName(copy)}: ${getCopyTradeErrorMessage(error)}`)
      )
    }
    await refresh().catch(() => undefined)
    setBusy(false)
    if (failed.length) showErrorToast(failed.join("\n"))
  }

  if (search.full && open) {
    return <CopyRecord copy={open} search={search} headingEnd={headingEnd} frame={frame} go={go} right={right} />
  }

  const running = copies.filter((copy) => copy.status !== "stopped")
  const quiet = hearingWords(hearing)
  const clear = () => go({ view: "copying", open: search.open, needs: search.needs })
  const tabs: DashboardListTabs = {
    name: "Copies",
    tabs: [
      { key: "copying", label: "Copying", count: filterCopies(copies, { ...filters, needs: undefined }).length },
      { key: "needs", label: "Needs you", count: copies.filter(copyNeedsYou).length },
    ],
    shown: 2,
    onPick: (key) => go({ ...search, open: undefined, needs: key === "needs" ? true : undefined }),
  }
  const pausable = ticked.filter((copy) => copy.status === "active")
  const resumable = ticked.filter((copy) => copy.status === "paused")
  const stoppable = ticked.filter((copy) => copy.status !== "stopped")

  return frame({
    ids,
    openId: open?.id,
    header: (
      <ListTabsProvider value={tabs}>
      <CrmListHeader
        tabs={
          <>
            <ListTabs value={search.needs ? "needs" : "copying"} />
            {quiet && running.length ? (
              <span className="min-w-0 truncate text-xs text-amber-700 @max-4xl:hidden dark:text-amber-300">{quiet}</span>
            ) : null}
          </>
        }
        end={headingEnd}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <>
                  {pausable.length ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        void each(pausable, pauseCopy)
                      }}
                    >
                      <PauseIcon className="size-4 text-muted-foreground" />
                      {`Pause ${pausable.length}`}
                    </SelectedMenuRow>
                  ) : null}
                  {resumable.length ? (
                    <SelectedMenuRow
                      onClick={() => {
                        menu.close()
                        void each(resumable, resumeCopy)
                      }}
                    >
                      <PlayIcon className="size-4 text-muted-foreground" />
                      {`Resume ${resumable.length}`}
                    </SelectedMenuRow>
                  ) : null}
                  {stoppable.length ? (
                    <SelectedMenuRow
                      className="text-destructive"
                      onClick={() => {
                        menu.close()
                        rowActions.start({
                          tick: "stop",
                          label: "Stop copying",
                          icon: SquareIcon,
                          view: (dropdown) => (
                            <StopCopiesView dropdown={dropdown} copies={stoppable} onDone={refresh} />
                          ),
                        })
                      }}
                    >
                      <SquareIcon className="size-4" />
                      {`Stop copying ${stoppable.length}`}
                    </SelectedMenuRow>
                  ) : null}
                </>
              )}
            />
          ) : null
        }
        filter={
          <FilterPopover count={search.copies ? 1 : 0} onClear={() => change({ copies: undefined })} save={null}>
            <FilterRow id="copy-show" label="Show">
              <Select
                value={search.copies ?? "any"}
                onValueChange={(value) => change({ copies: COPY_SHOWS.find((show) => show === value) })}
              >
                <SelectTrigger id="copy-show" className="h-8 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Active and paused</SelectItem>
                  {COPY_SHOWS.map((show) => (
                    <SelectItem key={show} value={show}>
                      {COPY_SHOW_LABELS[show]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterRow>
          </FilterPopover>
        }
        primary={
          running.length ? (
            <StopAllCopies
              copies={running}
              onDone={refresh}
              trigger={
                <DashboardToolbarButton type="button" variant="destructive" aria-label="Stop all copies">
                  <SquareIcon className="size-4" />
                  <span className="@max-3xl:sr-only">Stop all</span>
                </DashboardToolbarButton>
              }
            />
          ) : null
        }
        menuLabel="More for copies"
        massSelect={{ on: massSelect, onToggle: toggleMassSelect }}
        search={{
          name: "copy-search",
          label: "Search copies",
          placeholder: "Trader or wallet",
          value: search.q ?? "",
          onChange: (text) => change({ q: text.trim() ? text : undefined }),
        }}
      />
      </ListTabsProvider>
    ),
    middle: (
      <CrmTable<CopySort>
        name="copy-copies"
        columns={COLUMNS}
        sort={order.sort}
        direction={order.dir}
        onSort={(sort) => setOrder(nextCopyOrder(order, sort))}
        onSortReset={() => setOrder(FIRST_COPY_ORDER)}
        listKey={JSON.stringify([filters, order])}
        select={
          massSelect
            ? {
                noun: "copies",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length ? null : (
            <NoCopies
              copies={copies}
              search={search}
              onClear={clear}
              onShowEvery={() => change({ copies: "every", needs: undefined, q: undefined })}
              onShowTraders={() => go({ view: "traders" }, { push: true })}
            />
          )
        }
      >
        {rows.map((copy) => {
          const name = traderName(copy)
          const filled = copy.copied > 0
          return (
            <CrmTableRow
              key={copy.id}
              open={copy.id === openId}
              label={`the copy of ${name}`}
              onOpen={() => go({ ...search, open: copy.id, full: true, tab: undefined }, { push: true })}
              tick={
                massSelect
                  ? {
                      shown: true,
                      ticked: selection.selected.has(copy.id),
                      onToggle: () => selection.toggle(copy.id),
                    }
                  : null
              }
              onRightClick={(x, y) => setRowMenu({ id: copy.id, x, y })}
              cog={{
                label: `Show the copy of ${name} on the right`,
                onPress: () => go({ ...search, open: copy.id }, { onRight: true }),
              }}
            >
              <MainCell name={name} line={copy.why ?? unpricedWords(copy) ?? undefined} lead={<Dot className={copyStatus(copy).dot} />} />
              <TableCell column="meta" className={COLUMN_CLASS.get("status")}>
                {copyStatus(copy).label}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("wallet")}>
                {walletWords(copy)}
              </TableCell>
              <TableCell column="meta" className={cn(filled && moneyTone(copy.made))}>
                {filled ? formatChange(copy.made / 100) : <NoneYet />}
              </TableCell>
              <TableCell column="meta" className={cn(COLUMN_CLASS.get("trader"), filled && moneyTone(copy.trader))}>
                {filled ? formatChange(copy.trader / 100) : <NoneYet />}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("copied")}>
                {copy.copied.toLocaleString("en-US")}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("skipped")}>
                {copy.skipped.toLocaleString("en-US")}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("speed")}>
                {copy.laterMs === null ? <NoneYet /> : speedText(copy.laterMs)}
              </TableCell>
              <TableCell column="meta" className={COLUMN_CLASS.get("started")}>
                {formatDate(new Date(copy.startedAt))}
              </TableCell>
            </CrmTableRow>
          )
        })}
      </CrmTable>
    ),
    right,
    windows: (
      <>
        {rowActions.asked}
        {rowMenu && pointed ? (
          <CrmRowMenu
            at={rowMenu}
            massSelect={{ on: massSelect, onToggle: toggleMassSelect }}
            onClose={() => setRowMenu(null)}
            items={rowActions.items(
              copyActions({
                copy: pointed,
                busy,
                act: (work) => void each([pointed], work),
                onChanged: refresh,
                onOpenTrader: openTrader,
                onOpenCopy: openCopy,
              })
            )}
          />
        ) : null}
      </>
    ),
  })
}

function NoCopies({
  copies,
  search,
  onClear,
  onShowEvery,
  onShowTraders,
}: {
  copies: readonly CopyListRow[]
  search: CopyTradeSearch
  onClear: () => void
  onShowEvery: () => void
  onShowTraders: () => void
}) {
  const say = (words: string, button?: { label: string; onClick: () => void }) => (
    <span className="grid justify-items-center gap-2 whitespace-normal">
      {words}
      {button ? (
        <Button type="button" variant="outline" size="sm" onClick={button.onClick}>
          {button.label}
        </Button>
      ) : null}
    </span>
  )
  const showTraders = { label: "Show traders", onClick: onShowTraders }
  if (!copies.length) return say("You copy nobody yet. Open a trader and click Copy, or Try with practice money.", showTraders)
  if (search.q || search.copies) return say("No copy fits.", { label: "Clear filters", onClick: onClear })
  if (search.needs) return say("No copy needs you. One that pauses itself shows here.")
  return say("You copy nobody right now. Every copy you had is stopped.", {
    label: "Show every copy",
    onClick: onShowEvery,
  })
}
