import * as React from "react"
import { ChevronDownIcon, type LucideIcon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmGroupRow, CrmTable, CrmTableRow, MainCell, useFolds } from "@/components/crm/crm-table"
import { ActionQuestion } from "@/components/shared/action-question"
import { DragRows, DragTableRow, type RowDrag } from "@/components/shared/drag-rows"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator, type SelectedMenuControls } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { ListPager, prefetchHandlers, PrefetchMark, useOpenFirstRow } from "@/components/shared/three-panel/list-parts"
import { type QuestionWords, readWords, type RecordWork, rowAfter } from "@/components/shared/three-panel/record-actions"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { MiddleHeading, PanelReopenButton, useShutRightPanel } from "@/components/shared/three-panels"
import { useTableColumns } from "@/components/shared/table-columns"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell, TableGroupRow, type TableSortDirection } from "@/components/ui/table"
import { type BulkChange, describeBulkRefusals } from "@/lib/bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { recordShowsBesideList } from "@/lib/layout/wide-screen"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What a list calls its records: "place", "places". */
export type Noun = { one: string; many: string }

/** A heading across the table with the rows under it. */
export type ListGroup<Row> = {
  /** What its fold is kept under. */
  key: string
  label: string
  has: (row: Row) => boolean
  /** Headings one step further in, such as the cities of a country. They share out the rows this one has. */
  groups?: Omit<ListGroup<Row>, "groups">[]
}

/** Which headings are folded, for a dashboard that keeps them between visits. */
export type ListFolds = { folded: (key: string) => boolean; toggle: (key: string) => void }

/** The rows each heading takes, and no heading without any. With `repeats`, each takes all of its own. */
function shareOut<Row, Group extends { has: (row: Row) => boolean }>(rows: readonly Row[], groups: readonly Group[], repeats: boolean) {
  return groups
    .map((group, index) => ({
      group,
      rows: rows.filter((row) => (repeats ? group.has(row) : groups.findIndex((each) => each.has(row)) === index)),
    }))
    .filter((taken) => taken.rows.length > 0)
}

/**
 * The rows under their headings as the table draws them, folded ones left out,
 * for `useRecordsList`'s `shownIds`. `repeats` as the list has it.
 */
export function shownRowIds<Row extends { id: string }>(
  rows: readonly Row[],
  groups: readonly ListGroup<Row>[],
  folds: ListFolds,
  repeats = false
): string[] {
  const shown = shareOut(rows, groups, repeats).flatMap(({ group, rows: its }) => {
    if (folds.folded(group.key)) return []
    return group.groups ? shownRowIds(its, group.groups, folds, repeats) : its.map((row) => row.id)
  })
  return [...new Set(shown)]
}

/**
 * What a dashboard's list remembers while it shows: the rows ticked, the one
 * clicked, the right-click menu. The address, the reads and the saves stay the
 * dashboard's own. Hand it to `RecordsList`, which draws it.
 */
export function useRecordsList({
  noun,
  rows,
  shownIds,
  tickable,
  openId,
  filterKey,
  listKey,
  work,
  describeError,
}: {
  noun: Noun
  /** The rows on this page, in their order. */
  rows: readonly { id: string; name: string }[]
  /**
   * The rows in sight, in the order the table draws them, for a list whose
   * folded headings the dashboard keeps (`shownRowIds`). The first row that
   * opens and the one after a deleted one are picked from these.
   */
  shownIds?: string[]
  /** The ones Select can tick, where not every row can be changed. */
  tickable?: string[]
  openId: string | undefined
  /** The tab, the search and the filters. Another one lets the ticks go. */
  filterKey: string
  /** The same with the sort and the page: one more word changed is another list. */
  listKey: string
  work: RecordWork
  describeError: (error: unknown) => string
}) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const { selected, setSelected, toggle, toggleVisible, clear, selectAllState } = useSelection()
  const [selecting, setSelecting] = React.useState(false)
  const [pressedId, setPressedId] = React.useState<string>()
  const [menuAt, setMenuAt] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const rowActions = useRowActions()
  const allIds = rows.map((row) => row.id)
  const ids = shownIds ?? allIds
  useOpenFirstRow(ids, openId, listKey)
  useClearSelectionOnListChange(setSelected, filterKey)
  // A row ticked on another page is still named when it is refused.
  const names = React.useRef(new Map<string, string>())
  React.useEffect(() => {
    for (const row of rows) names.current.set(row.id, row.name)
  })

  const ticked = selecting ? [...selected] : []
  const elsewhere = ticked.filter((id) => !allIds.includes(id)).length

  /** "Of them 3 are on other pages", after what a question says: they can't be seen while it is answered. */
  const withElsewhere = (words: string) =>
    elsewhere ? `${words} ${elsewhere === ticked.length ? "All" : elsewhere} of them ${elsewhere === 1 ? "is" : "are"} on other pages.` : words

  /**
   * Changes these, then says which would not change and leaves them ticked.
   * `leave`: the changed ones go from this list. `could`: what is said of a
   * refused one, when "could not be changed" is the wrong word.
   */
  const changeMany = async (list: readonly string[], job: () => Promise<BulkChange>, { leave = false, could }: { leave?: boolean; could?: string } = {}) => {
    const { done, same, kept } = await work.many(list, job)
    const next = leave ? rowAfter(ids, openId, done) : openId
    await work.readAgain(list)
    if (next !== openId) setListSearch({ open: next })
    setSelected(new Set(kept.map((refusal) => refusal.id)))
    const refusals = describeBulkRefusals(kept, (id) => names.current.get(id) ?? `One ${noun.one}`, could)
    if (!done.length && !same.length) throw new Error(refusals || "Nothing changed. The list has been read again.")
    if (refusals) showErrorToast(refusals)
  }

  /** Deletes these. The row under the open one opens in its place. */
  const deleteMany = async (job: () => Promise<{ done: string[]; kept: string[] }>) => {
    const { done, kept } = await job()
    const next = rowAfter(ids, openId, done)
    // The list is read again first: moving to another record at the same
    // moment would call that reading off and leave the row there.
    await work.refresh()
    if (next !== openId) setListSearch({ open: next })
    setSelected(new Set(kept))
    if (done.length && kept.length) {
      showErrorToast(`${kept.length.toLocaleString()} of them could not be deleted. ${kept.length === 1 ? "It stays" : "They stay"} ticked.`)
    }
    if (!done.length) throw new Error("Nothing was deleted. It may already be gone, and the list has been read again.")
  }

  return {
    noun,
    ids,
    tickable: tickable ?? allIds,
    openId,
    listKey,
    selection: { selected, toggle, toggleVisible, clear, selectAllState },
    selecting,
    ticked,
    busy: work.busy,
    rowActions,
    menuAt,
    setMenuAt,
    open: (id: string) => {
      setPressedId(id)
      setOpen(id)
    },
    /** The open one was clicked and nobody has seen it yet, as on a phone: it comes forward and the address stays. */
    bringForward: () => setPressedId(openId),
    /** For the frame: the record to bring forward on a phone, once it was clicked. */
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    toggleSelecting: (tickId?: string) => {
      if (selecting) clear()
      setSelecting(!selecting)
      if (!selecting && tickId && (tickable ?? allIds).includes(tickId)) setSelected(new Set([tickId]))
    },
    /** Does it, with a refusal said in a toast. */
    change: (job: () => Promise<BulkChange>) => void work.run(() => changeMany(ticked, job)),
    changeMany,
    deleteMany,
    /** The open one was answered, so it leaves this list and the next one opens. */
    answered: async () => {
      const next = rowAfter(ids, openId, openId ? [openId] : [])
      await work.refresh()
      setListSearch({ open: next })
    },
    /** The open one is gone, such as from an old link. */
    skip: () => setListSearch({ open: rowAfter(ids, openId, openId ? [openId] : []) }),
    /** Leaves only these ticked, such as the ones a question left out. */
    keepTicked: (left: readonly string[]) => setSelected(new Set(left)),
    withElsewhere,
    /** "8 places", for what is said of the ticked rows. */
    these: `${ticked.length.toLocaleString()} ${ticked.length === 1 ? noun.one : noun.many}`,
    /** A change to the ticked rows that asks first. It says when some of them are on other pages. */
    ask: ({
      title,
      description,
      confirmLabel,
      job,
      ...action
    }: Pick<RecordAction, "tick" | "label" | "icon" | "destructive"> & {
      title: string
      description: QuestionWords
      confirmLabel: string
      job: () => Promise<unknown>
    }): RecordAction => {
      const { words, before } = readWords(description, describeError)
      return {
        ...action,
        before,
        view: (dropdown) => (
          <ActionQuestion
            {...dropdown}
            title={title}
            description={withElsewhere(words())}
            confirmLabel={confirmLabel}
            destructive={action.destructive ?? false}
            describeError={describeError}
            work={job}
          />
        ),
      }
    },
  }
}

export type RecordsListState = ReturnType<typeof useRecordsList>

/** A column after the first: its heading, and the cell under it. */
export type ListColumn<Row, Sort extends string> = TableHeaderColumn<Sort> & {
  /** Every cell, beside the heading's `className`, which says when the column shows. */
  cellClassName?: string
  cell: (row: Row) => React.ReactNode
}

/** One field set on every ticked row, a page of the "N selected" menu. */
export type BulkPick = {
  key: string
  /** "Set a type". */
  label: string
  icon: LucideIcon
  content: (menu: SelectedMenuControls) => React.ReactNode
}

const isPick = (pick: BulkPick | RecordAction): pick is BulkPick => "content" in pick

/**
 * A dashboard's list, whole: the tabs, the search, Select, Filter and New, the
 * table, the page numbers and the right-click menu (Tyler's polish picks,
 * 31 Dec 2026). A dashboard gives it its columns, its filters and what can be
 * done to a row, and one change here changes every list.
 */
export function RecordsList<Row extends { id: string }, Sort extends string>({
  name,
  list,
  rows: readRows,
  onOrder,
  tabs,
  heading,
  search,
  filter,
  view,
  primary,
  menuItems,
  main,
  columns,
  sort,
  direction,
  onSort,
  usualSort,
  onSortReset,
  groups,
  repeats = false,
  folds: keptFolds,
  around,
  above,
  actions,
  rowButtons = true,
  onOpenAgain,
  bulk,
  empty,
  body,
  pager,
  prefetch,
}: {
  /** What its columns are saved under, for the whole site. Never renamed. */
  name: string
  list: RecordsListState
  rows: readonly Row[]
  /**
   * Saves the order the rows were dragged into, for a short list whose order
   * means something, all on one page. False puts them back. While a search
   * hides some of them there is nothing to drag between, so the grips go.
   */
  onOrder?: (ids: string[]) => Promise<boolean>
  tabs?: React.ReactNode
  /** The section's icon and name, for a list with no tabs. */
  heading?: React.ComponentProps<typeof MiddleHeading>
  /** Without the words, which say what is searched: "Search places by name or address". */
  search: { value: string; label: string } | null
  filter?: React.ReactNode
  view?: React.ReactNode
  primary?: React.ReactNode
  menuItems?: React.ComponentProps<typeof CrmListHeader>["menuItems"]
  /** The first column: the heading named after one record, and how a row's picture, name and line are drawn. */
  main: { label: string; key: Sort; sortable?: boolean; cell: (row: Row) => Omit<React.ComponentProps<typeof MainCell>, "oneLine"> }
  columns: ListColumn<Row, Sort>[]
  sort: Sort
  direction: TableSortDirection
  onSort: (column: Sort) => void
  /** The order the list has before anybody sorts it. In any other, the sorted heading has an × that goes back to it. Every list that sorts needs it. */
  usualSort?: { sort: Sort; direction: TableSortDirection }
  /** Back to the list's usual order. Only for a list whose address names its sort in words of its own. */
  onSortReset?: () => void
  /** Headings across the table. Each row stands under the first that takes it, and one with no rows isn't drawn. */
  groups?: ListGroup<Row>[]
  /** A row stands under every heading that takes it, such as a trip under each of its two countries. */
  repeats?: boolean
  /** The dashboard's own folds, where they are kept between visits. Without them every heading starts open. */
  folds?: ListFolds
  /** Draws something beside the table, such as a month over it with a handle to drag. It is handed the table and has to draw it. */
  around?: (table: React.ReactNode) => React.ReactNode
  /** `CrmWideRow`s over the first row, for what is not a record yet, such as a draft being written. */
  above?: React.ReactNode
  /** What can be done to a row: its right-click, its copy icon and its bin. The record's footer offers the same. */
  actions?: (row: Row) => RecordAction[]
  /** Off, a row has no cog, copy icon or bin at its end. Its right-click and the record's footer have them. */
  rowButtons?: boolean
  /**
   * What a click on the row already open does, where its record has a page of
   * its own. The first click still shows the record: one the list opened by
   * itself, behind a shut right panel or on a phone, hasn't been seen yet.
   */
  onOpenAgain?: (row: Row) => void
  /** What can be done to the ticked rows. Null where rows are answered one at a time. */
  bulk?: {
    /** The fields they set, first. One that needs more than a click, such as a category, is an action with its own form. */
    picks?: (BulkPick | RecordAction)[]
    /** Publish, Unpublish and the like, then Delete, which stands apart. */
    actions: RecordAction[]
  } | null
  empty: React.ReactNode
  /** In the table's place under the same header, such as the rows as pictures or on a map. Right-click one with `list.setMenuAt`. */
  body?: React.ReactNode
  pager?: { page: number; pageSize: number; total: number } | null
  /** Reads a record while the pointer is on its way to it. */
  prefetch?: (id: string) => void
}) {
  const setListSearch = useListSearchNavigate()
  const ownFolds = useFolds()
  const folds = keptFolds ?? ownFolds
  const rightShut = useShutRightPanel() !== null
  const { noun, tickable, openId, selection, selecting, ticked, rowActions, menuAt, setMenuAt } = list
  const massSelect = selecting && Boolean(bulk)
  const clickedRow = menuAt ? readRows.find((row) => row.id === menuAt.id) : undefined
  const plain = bulk?.actions.filter((action) => !action.destructive) ?? []
  const red = bulk?.actions.filter((action) => action.destructive) ?? []

  // Dropped rows stay where they were let go until the list is read again.
  const [dropped, setDropped] = React.useState<{ from: readonly Row[]; ids: string[] } | null>(null)
  const rows =
    dropped?.from === readRows ? dropped.ids.flatMap((id) => readRows.find((row) => row.id === id) ?? []) : readRows
  const drags = Boolean(onOrder) && !search?.value.trim() && rows.length > 1
  const saveOrder = async (ids: string[]) => {
    setDropped({ from: readRows, ids })
    if (!(await onOrder?.(ids))) setDropped(null)
  }

  // The frame hears a click on a row and opens a shut right panel for it. It can't hear Enter, which goes in.
  const byKeyboard = React.useRef(false)
  const openRow = (row: Row) => {
    if (!onOpenAgain || row.id !== openId) return list.open(row.id)
    const seen = byKeyboard.current || !rightShut
    if (seen && (recordShowsBesideList() || list.showRightFor === row.id)) return onOpenAgain(row)
    list.bringForward()
  }

  const drawRow = (row: Row) =>
    drags ? (
      <DragTableRow key={row.id} id={row.id}>
        {(drag) => drawOne(row, drag)}
      </DragTableRow>
    ) : (
      drawOne(row)
    )

  const drawOne = (row: Row, drag?: RowDrag) => {
    const { children, lead, ...first } = main.cell(row)
    const offered = actions?.(row) ?? []
    const copy = offered.find((action) => action.tick === "copy")
    const bin = offered.find((action) => action.tick === "delete")
    return (
      <CrmTableRow
        key={row.id}
        open={row.id === openId}
        label={first.name}
        drag={drag}
        tick={{
          shown: massSelect,
          ticked: selection.selected.has(row.id),
          none: !tickable.includes(row.id),
          onToggle: (shift) => selection.toggle(row.id, shift ? tickable : undefined),
        }}
        onOpen={() => openRow(row)}
        buttons={
          copy ? [{ label: `${copy.label} ${first.name}`, icon: <copy.icon className="size-4" />, onPress: () => rowActions.start(copy) }] : undefined
        }
        onDelete={bin ? () => rowActions.start(bin) : undefined}
        onRightClick={offered.length || bulk ? (x, y) => setMenuAt({ id: row.id, x, y }) : undefined}
      >
        <MainCell
          {...first}
          lead={
            drag ? (
              <>
                {drag.grip}
                {lead}
              </>
            ) : (
              lead
            )
          }
        >
          {children}
          {prefetch ? <PrefetchMark id={row.id} /> : null}
        </MainCell>
        {columns.map((column) => (
          <TableCell key={column.key} column="mutedMeta" className={cn(column.className, column.cellClassName)}>
            {column.cell(row)}
          </TableCell>
        ))}
      </CrmTableRow>
    )
  }

  const allColumns: TableHeaderColumn<Sort>[] = [
    main.sortable === false
      ? { key: main.key, label: main.label, column: "main", className: "min-w-40", sortable: false }
      : { key: main.key, label: main.label, column: "main", className: "min-w-40" },
    ...columns.map((column) => ({ column: "meta" as const, ...column })),
  ]
  // How many columns a heading inside a heading spans: the ones shown, the tick boxes and the end one.
  const arranged = useTableColumns(name, allColumns)
  const span = arranged.shown.length + (massSelect ? 1 : 0) + (rowButtons || (arranged.save && allColumns.length > 1) ? 1 : 0)

  const bareTable = (
    <CrmTable<Sort>
      name={name}
      columns={allColumns}
      actions={rowButtons}
      sort={sort}
      direction={direction}
      onSort={onSort}
      usualSort={usualSort}
      onSortReset={onSortReset ?? (() => setListSearch({ sort: undefined, direction: undefined, page: undefined }))}
      listKey={list.listKey}
      select={
        massSelect
          ? {
              noun: noun.many,
              disabled: tickable.length === 0,
              checked: selection.selectAllState(tickable),
              onToggle: () => selection.toggleVisible(tickable),
            }
          : null
      }
      empty={rows.length || above ? null : empty}
    >
      {above}
      {groups
        ? shareOut(rows, groups, repeats).map(({ group, rows: its }) => {
            const folded = folds.folded(group.key)
            return (
              <React.Fragment key={group.key}>
                <CrmGroupRow label={group.label} count={its.length} folded={folded} onToggle={() => folds.toggle(group.key)} />
                {folded
                  ? null
                  : group.groups
                    ? shareOut(its, group.groups, repeats).map(({ group: inner, rows: inside }) => (
                        <React.Fragment key={inner.key}>
                          <InnerGroupRow
                            label={inner.label}
                            count={inside.length}
                            colSpan={span}
                            folded={folds.folded(inner.key)}
                            onToggle={() => folds.toggle(inner.key)}
                          />
                          {folds.folded(inner.key) ? null : inside.map(drawRow)}
                        </React.Fragment>
                      ))
                    : its.map(drawRow)}
              </React.Fragment>
            )
          })
        : rows.map(drawRow)}
    </CrmTable>
  )
  const table = around ? around(bareTable) : bareTable

  return (
    <div
      className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card"
      onKeyDownCapture={() => {
        byKeyboard.current = true
      }}
      onClickCapture={() => {
        byKeyboard.current = false
      }}
      {...(prefetch ? prefetchHandlers(prefetch) : null)}
    >
      <CrmListHeader
        tabs={
          heading ? (
            <MiddleHeading {...heading} />
          ) : (
            <>
              <PanelReopenButton side="left" label="Show the menu" />
              {tabs}
            </>
          )
        }
        end={<PanelReopenButton side="right" label={`Show the ${noun.one}`} />}
        selected={
          massSelect && bulk && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={list.busy}
              onClear={selection.clear}
              pages={Object.fromEntries((bulk.picks ?? []).flatMap((pick) => (isPick(pick) ? [[pick.key, { title: pick.label, content: pick.content }]] : [])))}
              main={(menu) => {
                const actionRow = (action: RecordAction) => (
                  <SelectedMenuRow
                    key={action.tick}
                    className={action.destructive ? "text-destructive" : undefined}
                    onClick={() => {
                      menu.close()
                      rowActions.start(action)
                    }}
                  >
                    <action.icon className="size-4" />
                    {action.label}
                  </SelectedMenuRow>
                )
                return (
                  <>
                    {bulk.picks?.map((pick) =>
                      isPick(pick) ? (
                        <SelectedMenuRow key={pick.key} page={pick.key} onClick={() => menu.step(pick.key)}>
                          <pick.icon className="size-4" />
                          {pick.label}
                        </SelectedMenuRow>
                      ) : (
                        actionRow(pick)
                      )
                    )}
                    {plain.map(actionRow)}
                    {red.length && (plain.length || bulk.picks?.length) ? <SelectedMenuSeparator /> : null}
                    {red.map(actionRow)}
                  </>
                )
              }}
            />
          ) : null
        }
        menuLabel={`More for ${noun.many}`}
        menuItems={menuItems}
        search={
          search
            ? {
                name: `${name}-search`,
                label: search.label,
                placeholder: `Search ${noun.many}`,
                value: search.value,
                onChange: (text) => setListSearch({ q: text.trim() ? text : undefined, page: undefined }),
              }
            : null
        }
        massSelect={bulk ? { on: massSelect, onToggle: () => list.toggleSelecting() } : null}
        filter={filter}
        view={view}
        primary={primary}
      />
      {body !== undefined ? (
        body
      ) : drags ? (
        // Around the table: it draws words for screen readers, which a table can't hold between its rows.
        <DragRows id={`rows-${name}`} order={rows.map((row) => row.id)} onReorder={(ids) => void saveOrder(ids)}>
          {table}
        </DragRows>
      ) : (
        table
      )}
      {pager && body === undefined ? <ListPager {...pager} /> : null}
      {menuAt && clickedRow ? (
        <CrmRowMenu
          key={`${menuAt.id}-${menuAt.x}-${menuAt.y}`}
          at={menuAt}
          massSelect={bulk ? { on: massSelect, onToggle: () => list.toggleSelecting(menuAt.id) } : null}
          items={rowActions.items(actions?.(clickedRow) ?? [])}
          onClose={() => setMenuAt(null)}
        />
      ) : null}
      {rowActions.asked}
    </div>
  )
}

/** A heading inside a heading, such as a city under its country: `CrmGroupRow`, one step further in. */
function InnerGroupRow({
  label,
  count,
  colSpan,
  folded,
  onToggle,
}: {
  label: string
  count: number
  colSpan: number
  folded: boolean
  onToggle: () => void
}) {
  return (
    <TableGroupRow colSpan={colSpan} inset="2rem" label={label} className="cursor-pointer select-none" onClick={onToggle}>
      <span className="text-muted-foreground">{count}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={folded ? `Open ${label}` : `Fold ${label}`}
        aria-expanded={!folded}
        className="opacity-0 group-hover/table-group:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
        onClick={(event) => {
          event.stopPropagation()
          onToggle()
        }}
      >
        <ChevronDownIcon className={cn("size-3.5 transition-transform", folded && "-rotate-90")} />
      </Button>
    </TableGroupRow>
  )
}

/** The rows of a `BulkPick`: what the field can be set to. */
export function BulkPickRows<Value>({
  menu,
  rows,
  none,
  onPick,
}: {
  menu: SelectedMenuControls
  rows: { key: string; label: React.ReactNode; value: Value }[]
  /** Said when there is nothing to pick. */
  none?: string
  onPick: (value: Value) => void
}) {
  if (!rows.length) return <p className="px-1.5 py-1 text-sm text-muted-foreground">{none}</p>
  return (
    <ScrollArea viewportClassName="max-h-64">
      {rows.map((row) => (
        <SelectedMenuRow
          key={row.key}
          onClick={() => {
            menu.close()
            onPick(row.value)
          }}
        >
          {row.label}
        </SelectedMenuRow>
      ))}
    </ScrollArea>
  )
}
