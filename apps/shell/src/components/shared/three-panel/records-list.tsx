import * as React from "react"
import { ChevronDownIcon, type LucideIcon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmGroupRow, CrmTable, CrmTableRow, MainCell, useFolds, useTableSpan } from "@/components/crm/crm-table"
import { ActionQuestion } from "@/components/shared/action-question"
import { FixedValue } from "@/components/shared/cell-tip"
import { ChoiceList, needsSearch } from "@/components/shared/choice-list"
import { DragRows, DragTableRow, type RowDrag } from "@/components/shared/drag-rows"
import { ListFilterButton, ListFilterLine, type ListFilters } from "@/components/shared/list-filters"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator, type SelectedMenuControls } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import type { RowRename } from "@/components/shared/rename-box"
import { StatusLabel } from "@/components/shared/status-label"
import { type ChoiceChange, type KeptValues, KeptValuesProvider } from "@/components/shared/picked-value"
import { ChoiceCell, NarrowValue, NoneCell } from "@/components/shared/table-cells"
import { useHeldOrder } from "@/components/shared/three-panel/held-rows"
import { EnterOnDoubleClick, rowMark } from "@/components/shared/three-panel/enter-on-double-click"
import { type CardPicture, ListCard, ListCardGroup, ListCards, type ListLayout, ListLayoutSwitch } from "@/components/shared/three-panel/list-cards"
import { ListPager, prefetchHandlers, PrefetchMark, useOpenFirstRow } from "@/components/shared/three-panel/list-parts"
import { type QuestionWords, readWords, type RecordWork, rowAfter, type RowNow } from "@/components/shared/three-panel/record-actions"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { MiddleHeading, PanelReopenButton, useShutRightPanel } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell, TableGroupRow, type TableSortDirection } from "@/components/ui/table"
import { announce } from "@/lib/announce"
import { type BulkChange, describeBulkRefusals, inParts } from "@/lib/bulk-change"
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
  openFirst = true,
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
  /** False for a list whose right panel shows something of its own until a row is clicked. */
  openFirst?: boolean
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
  const readIds = rows.map((row) => row.id)
  const held = useHeldOrder(readIds, listKey, openId, work.changed)
  const allIds = held.ids
  const ids = shownIds ?? allIds
  /** Everything the list finds is ticked, over all its pages. */
  const [tickedAll, setTickedAll] = React.useState(false)
  // What was saved here, by row and value, for a row that is no longer read.
  const [kept] = React.useState(() => new Map<string, Map<string, unknown>>())
  useOpenFirstRow(openFirst ? ids : [], openId, listKey)
  useClearSelectionOnListChange(setSelected, filterKey)
  // A row ticked on another page is still named when it is refused.
  const names = React.useRef(new Map<string, string>())
  React.useEffect(() => {
    for (const row of rows) names.current.set(row.id, row.name)
  })

  const ticked = selecting ? [...selected] : []
  const allMatching = tickedAll && ticked.length > 0
  const elsewhere = ticked.filter((id) => !allIds.includes(id)).length

  /** "Of them 3 are on other pages", after what a question says: they can't be seen while it is answered. */
  const withElsewhere = (words: string) =>
    elsewhere ? `${words} ${elsewhere === ticked.length ? "All" : elsewhere} of them ${elsewhere === 1 ? "is" : "are"} on other pages.` : words

  /**
   * Changes these, then says which would not change and leaves them ticked.
   * `job` is handed the ids it is to send, because a long list goes in parts.
   * `leave`: the changed ones go from this list. `now`: what each is after it,
   * for one that no longer belongs here. `could`: what is said of a refused
   * one, when "could not be changed" is the wrong word.
   */
  const changeMany = async (
    list: readonly string[],
    job: (ids: string[]) => Promise<BulkChange>,
    { leave = false, could, now }: { leave?: boolean; could?: string; now?: RowNow } = {}
  ) => {
    const { done, same, kept } = await work.many(list, () => inParts(list, job, describeError))
    const next = leave ? rowAfter(ids, openId, done) : openId
    if (leave) held.letGo(done)
    await work.readAgain(done, now)
    if (done.length) announce(`Saved, ${done.length.toLocaleString()} ${done.length === 1 ? noun.one : noun.many} changed`)
    if (next !== openId) setListSearch({ open: next })
    setSelected(new Set(kept.map((refusal) => refusal.id)))
    setTickedAll(false)
    const refusals = describeBulkRefusals(kept, (id) => names.current.get(id) ?? `One ${noun.one}`, could)
    if (!done.length && !same.length) throw new Error(refusals || "Nothing changed. The list has been read again.")
    if (refusals) showErrorToast(refusals)
  }

  /** Deletes these. The row under the open one opens in its place. */
  const deleteMany = async (job: () => Promise<{ done: string[]; kept: string[] }>) => {
    const { done, kept } = await job()
    const next = rowAfter(ids, openId, done)
    held.letGo(done)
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
    /** Every row on the page, in the order it is drawn: what was changed here stays where it was. */
    order: allIds,
    /** For a row that is no longer read: what it is now, and the values saved here. */
    keptOf: (id: string): KeptValues => {
      const values = kept.get(id) ?? new Map<string, unknown>()
      kept.set(id, values)
      return { stale: !readIds.includes(id), values }
    },
    nowOf: (id: string) => (readIds.includes(id) ? undefined : work.changed?.get(id)),
    tickable: tickable ?? allIds,
    openId,
    listKey,
    selection: {
      selected,
      toggle: (id: string, among?: string[]) => {
        setTickedAll(false)
        toggle(id, among)
      },
      toggleVisible: (visible: string[]) => {
        setTickedAll(false)
        toggleVisible(visible)
      },
      clear: () => {
        setTickedAll(false)
        clear()
      },
      selectAllState,
    },
    allMatching,
    /** Ticks everything the list finds, over all its pages, as it stands now. */
    tickAllMatching: (read: () => Promise<string[]>) =>
      void work.run(async () => {
        setSelected(new Set(await read()))
        setTickedAll(true)
      }),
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
    change: (job: (ids: string[]) => Promise<BulkChange>) => void work.run(() => changeMany(ticked, job)),
    changeMany,
    deleteMany,
    /** The open one was answered, so it leaves this list and the next one opens. */
    answered: async () => {
      const next = rowAfter(ids, openId, openId ? [openId] : [])
      if (openId) held.letGo([openId])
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

/**
 * A column after the first: its heading, and the cell under it. Give each a
 * `width`, and the table shows as many as it has room for.
 *
 * A value picked from a few choices is given as `change`, which the cell and
 * the row's right-click menu both draw. Null for a row whose value can't be
 * changed, which then draws `cell`.
 */
export type ListColumn<Row, Sort extends string> = TableHeaderColumn<Sort> & {
  /** Every cell, beside the heading's `className`. */
  cellClassName?: string
  /** Stands under the name, where the table has no room for columns, as on a phone. One column of a table. */
  narrow?: boolean
  /** Why a value that looks as if it could be changed here can't be. Said when it is pointed at. */
  why?: (row: Row) => string | null | undefined
} & (
    | { cell: (row: Row) => React.ReactNode; change?: (row: Row) => ChoiceChange | null }
    | { cell?: undefined; change: (row: Row) => ChoiceChange | null }
  )

/** The cell of a row: a choice to change, a value that says why it can't be, or plain words. */
function drawValue<Row, Sort extends string>(column: ListColumn<Row, Sort>, row: Row): React.ReactNode {
  const change = column.change?.(row)
  if (change) return <ChoiceCell {...change} />
  const plain = column.cell ? column.cell(row) : <NoneCell />
  const why = column.why?.(row)
  return why ? <FixedValue why={why}>{plain}</FixedValue> : plain
}

/** One field set on every ticked row, a page of the "N selected" menu. */
export type BulkPick = {
  key: string
  /** "Set a type". */
  label: string
  icon: LucideIcon
  content: (menu: SelectedMenuControls) => React.ReactNode
}

/** A list that can be shown as cards too. The choice is the list's own (`useListLayout`), under a key of its own. */
export type ListGrid<Row> = {
  layout: ListLayout
  onLayout: (next: ListLayout) => void
  /** What a card shows, its picture first. The box round it is the shell's. */
  card: (row: Row) => React.ReactNode
  /** The narrowest a card gets. */
  columns?: string
  /** What a click on a card's picture does, where that isn't opening the record. */
  picture?: (row: Row) => CardPicture
  /** The two icons, when the list draws more of them, such as a map's. */
  drawSwitch?: React.ReactNode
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
  filters,
  filter = filters ? <ListFilterButton {...filters} /> : undefined,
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
  rename,
  rowButtons = true,
  onOpenAgain,
  bulk,
  empty,
  body,
  pager,
  prefetch,
  grid,
  onEnter,
  rowIcons = ["copy"],
  instead,
  notice,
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
  /** What Filter offers. Those that are on also stand in a line over the table. */
  filters?: ListFilters
  /** A Filter button of the list's own, in place of `filters`. */
  filter?: React.ReactNode
  view?: React.ReactNode
  primary?: React.ReactNode
  menuItems?: React.ComponentProps<typeof CrmListHeader>["menuItems"]
  /** The first column: the heading named after one record, and how a row's picture, name and line are drawn. */
  main: {
    label: string
    key: Sort
    sortable?: boolean
    /** `lineFor` names the column that says the same as `line`, which goes while it shows. */
    cell: (row: Row) => Omit<React.ComponentProps<typeof MainCell>, "oneLine" | "narrowFor" | "lineFor"> & { lineFor?: Sort | (string & {}) }
  }
  columns: ListColumn<Row, Sort>[]
  sort: Sort
  direction: TableSortDirection
  onSort: (column: Sort) => void
  /** The order the list has before anybody sorts it. In any other, the sorted heading has an × that goes back to it. Every list that sorts needs it. */
  usualSort?: { sort: Sort; direction: TableSortDirection }
  /** Back to the list's usual order, from the × or when the sorted column is hidden. Left out, the sort is taken out of the address; a list that keeps it elsewhere says how. */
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
  /** The row's name, to change from its right-click menu. Null for a row whose name can't be changed. */
  rename?: (row: Row) => RowRename | null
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
    /**
     * Every id the tab, the search and the filters find, over all the pages,
     * for "Select all 1,234 that match". Delete stays a page at a time.
     */
    matching?: () => Promise<string[]>
  } | null
  empty: React.ReactNode
  /** In the table's place under the same header, such as the rows as pictures or on a map. Right-click one with `list.setMenuAt`. */
  body?: React.ReactNode
  pager?: { page: number; pageSize: number; total: number } | null
  /** Reads a record while the pointer is on its way to it. */
  prefetch?: (id: string) => void
  /** Left out, the list is rows alone. */
  grid?: ListGrid<Row>
  /** A double click, or a click on the row already open, goes to the record's own page. */
  onEnter?: (id: string) => void
  /** The ticks of the actions a row shows as icons, before its bin. */
  rowIcons?: readonly string[]
  /** Drawn in place of the rows, such as a board of the same records. Select goes while it shows. */
  instead?: React.ReactNode
  /** A line under the header about the whole list, over its rows or its cards: why nothing new comes in. */
  notice?: React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  const ownFolds = useFolds()
  const folds = keptFolds ?? ownFolds
  const rightShut = useShutRightPanel() !== null
  const { noun, tickable, openId, selection, selecting, ticked, rowActions, menuAt, setMenuAt } = list
  const massSelect = selecting && Boolean(bulk) && !instead
  const plain = bulk?.actions.filter((action) => !action.destructive) ?? []
  const red = list.allMatching ? [] : (bulk?.actions.filter((action) => action.destructive) ?? [])

  // Each row as it was last read, for one that was changed out of the list and stays.
  const [seen, setSeen] = React.useState(() => ({ rows: readRows, byId: new Map(readRows.map((row) => [row.id, row])) }))
  let byId = seen.byId
  if (seen.rows !== readRows) {
    byId = new Map(list.order.flatMap((id) => seen.byId.get(id) ?? []).map((row) => [row.id, row]))
    for (const row of readRows) byId.set(row.id, row)
    setSeen({ rows: readRows, byId })
  }
  const heldRows = [
    // What stands over the list and isn't one of its records, such as a report about one.
    ...readRows.filter((row) => !list.order.includes(row.id)),
    ...list.order.flatMap((id) => {
      const row = byId.get(id)
      if (!row) return []
      // The very row it was handed unless it changed since, so a list can still find its own rows by it.
      const now = list.nowOf(id)?.fields
      return now ? { ...row, ...now } : row
    }),
  ]
  const clickedRow = menuAt ? heldRows.find((row) => row.id === menuAt.id) : undefined

  // Dropped rows stay where they were let go until the list is read again.
  const [dropped, setDropped] = React.useState<{ from: readonly Row[]; ids: string[] } | null>(null)
  const rows =
    dropped?.from === readRows
      ? dropped.ids.flatMap((id) => readRows.find((row) => row.id === id) ?? [])
      : // Its order is the admin's own, so it is always the saved one.
        onOrder
        ? readRows
        : heldRows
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

  const withKept = (id: string, value: React.ReactNode) => <KeptValuesProvider value={list.keptOf(id)}>{value}</KeptValuesProvider>

  const drawRow = (row: Row) =>
    drags ? (
      <DragTableRow key={row.id} id={row.id}>
        {(drag) => drawOne(row, drag)}
      </DragTableRow>
    ) : (
      drawOne(row)
    )

  const drawOne = (row: Row, drag?: RowDrag) => {
    const { children, lead, lineFor, ...first } = main.cell(row)
    const same = lineFor === undefined ? -1 : columns.findIndex((column) => column.key === lineFor)
    const under = columns.findIndex((column) => column.narrow)
    const now = list.nowOf(row.id)?.label
    const offered = actions?.(row) ?? []
    const icons = offered.filter((action) => rowIcons.includes(action.tick))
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
          icons.length
            ? icons.map((action) => ({ label: `${action.label} ${first.name}`, icon: <action.icon className="size-4" />, onPress: () => rowActions.start(action) }))
            : undefined
        }
        onDelete={bin ? () => rowActions.start(bin) : undefined}
        onRightClick={offered.length || bulk || rename ? (x, y) => setMenuAt({ id: row.id, x, y }) : undefined}
      >
        <MainCell
          {...first}
          lineFor={same < 0 ? undefined : same + 1}
          {...(under < 0 ? null : { narrow: <NarrowValue>{withKept(row.id, drawValue(columns[under], row))}</NarrowValue>, narrowFor: under + 1 })}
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
          {now ? <StatusLabel tone="quiet">{now}</StatusLabel> : null}
          {prefetch ? <PrefetchMark id={row.id} /> : null}
          {onEnter ? <span hidden {...rowMark(row.id)} /> : null}
        </MainCell>
        {columns.map((column) => (
          <TableCell key={column.key} column="mutedMeta" className={cn(column.className, column.cellClassName)}>
            {withKept(row.id, drawValue(column, row))}
          </TableCell>
        ))}
      </CrmTableRow>
    )
  }

  const select = massSelect
    ? {
        noun: noun.many,
        disabled: tickable.length === 0,
        checked: selection.selectAllState(tickable),
        onToggle: () => selection.toggleVisible(tickable),
      }
    : null
  const grouped = groups && shareOut(rows, groups, repeats)

  const drawCard = (row: Row) => (
    <ListCard
      key={row.id}
      label={main.cell(row).name}
      open={row.id === openId}
      tick={
        massSelect
          ? {
              ticked: selection.selected.has(row.id),
              none: !tickable.includes(row.id),
              onToggle: (shift) => selection.toggle(row.id, shift ? tickable : undefined),
            }
          : null
      }
      onOpen={() => openRow(row)}
      onEnter={onEnter ? () => onEnter(row.id) : undefined}
      onRightClick={actions || bulk || rename ? (x, y) => setMenuAt({ id: row.id, x, y }) : undefined}
      picture={grid?.picture?.(row)}
    >
      {grid?.card(row)}
    </ListCard>
  )
  const cardWidth = grid?.columns ?? "10rem"
  const cards = (
    <ListCards listKey={list.listKey} empty={rows.length ? null : empty} select={select}>
      {grouped ? (
        // A heading inside a heading is for rows: cards stand under the outer one.
        grouped.map(({ group, rows: its }) => (
          <ListCardGroup
            key={group.key}
            label={group.label}
            count={its.length}
            folded={folds.folded(group.key)}
            onToggle={() => folds.toggle(group.key)}
            columns={cardWidth}
          >
            {its.map(drawCard)}
          </ListCardGroup>
        ))
      ) : (
        <ListCardGroup columns={cardWidth}>{rows.map(drawCard)}</ListCardGroup>
      )}
    </ListCards>
  )

  const allColumns: TableHeaderColumn<Sort>[] = [
    main.sortable === false
      ? { key: main.key, label: main.label, column: "main", className: "min-w-40", sortable: false }
      : { key: main.key, label: main.label, column: "main", className: "min-w-40" },
    ...columns.map((column) => ({ column: "meta" as const, ...column })),
  ]

  const bareTable = (
    <CrmTable<Sort>
      name={name}
      columns={allColumns}
      // Room for each icon and the bin.
      actions={rowButtons && rowIcons.length + 1}
      sort={sort}
      direction={direction}
      onSort={onSort}
      usualSort={usualSort}
      onSortReset={onSortReset ?? (() => setListSearch({ sort: undefined, direction: undefined, page: undefined }))}
      listKey={list.listKey}
      select={select}
      empty={rows.length || above ? null : empty}
    >
      {above}
      {grouped
        ? grouped.map(({ group, rows: its }) => {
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
        // Nothing to tick in a list with no records. A search that finds none keeps it, so the header holds still.
        massSelect={bulk && !instead && (rows.length > 0 || massSelect || search?.value.trim()) ? { on: massSelect, onToggle: () => list.toggleSelecting() } : null}
        filter={filter}
        view={
          grid ? (
            <>
              {view}
              {grid.drawSwitch ?? <ListLayoutSwitch layout={grid.layout} onChange={grid.onLayout} />}
            </>
          ) : (
            view
          )
        }
        primary={primary}
      />
      {filters ? <ListFilterLine {...filters} /> : null}
      {massSelect && bulk?.matching && pager && body === undefined ? (
        <MatchingLine list={list} total={pager.total} onTickAll={bulk.matching} deletes={bulk.actions.some((action) => action.destructive)} />
      ) : null}
      {notice ? <div className="border-b px-6 py-2 text-xs text-muted-foreground">{notice}</div> : null}
      {instead ? (
        instead
      ) : body !== undefined ? (
        body
      ) : grid?.layout === "grid" ? (
        cards
      ) : drags ? (
        // Around the table: it draws words for screen readers, which a table can't hold between its rows.
        <DragRows id={`rows-${name}`} order={rows.map((row) => row.id)} onReorder={(ids) => void saveOrder(ids)}>
          {table}
        </DragRows>
      ) : onEnter ? (
        <EnterOnDoubleClick onEnter={onEnter}>{table}</EnterOnDoubleClick>
      ) : (
        table
      )}
      {pager && !instead && body === undefined ? <ListPager {...pager} /> : null}
      {menuAt && clickedRow ? (
        <CrmRowMenu
          key={`${menuAt.id}-${menuAt.x}-${menuAt.y}`}
          at={menuAt}
          massSelect={bulk ? { on: massSelect, onToggle: () => list.toggleSelecting(menuAt.id) } : null}
          rename={rename?.(clickedRow)}
          changes={columns.flatMap((column) => {
            const change = column.change?.(clickedRow)
            return change ? [{ name: typeof column.label === "string" ? column.label : column.key, change }] : []
          })}
          around={(choices) => withKept(clickedRow.id, choices)}
          items={rowActions.items(actions?.(clickedRow) ?? [])}
          onClose={() => setMenuAt(null)}
        />
      ) : null}
      {rowActions.asked}
    </div>
  )
}

/**
 * Once a page is ticked and more match: "All 50 on this page are ticked", and a
 * button for the rest (Tyler's polish pick, 1 Jan 2027).
 */
function MatchingLine({ list, total, deletes, onTickAll }: { list: RecordsListState; total: number; deletes: boolean; onTickAll: () => Promise<string[]> }) {
  const { noun, tickable, selection, allMatching, ticked, busy } = list
  const pageTicked = tickable.length > 0 && selection.selectAllState(tickable) === true
  if (!allMatching && (!pageTicked || total <= ticked.length)) return null
  return (
    <p role="status" className="flex shrink-0 flex-wrap items-center justify-center gap-x-2 border-b bg-muted/40 px-4 py-1 text-sm text-muted-foreground">
      {allMatching
        ? `All ${ticked.length.toLocaleString()} ${noun.many} that match are ticked.${deletes ? " Delete works on one page at a time." : ""}`
        : `The ${tickable.length.toLocaleString()} ${noun.many} on this page are ticked.`}
      <Button
        type="button"
        variant="link"
        size="sm"
        className="px-0"
        disabled={busy}
        onClick={allMatching ? selection.clear : () => list.tickAllMatching(onTickAll)}
      >
        {allMatching ? "Clear selection" : `Select all ${total.toLocaleString()} that match`}
      </Button>
    </p>
  )
}

/** A heading inside a heading, such as a city under its country: `CrmGroupRow`, one step further in. */
function InnerGroupRow({
  label,
  count,
  folded,
  onToggle,
}: {
  label: string
  count: number
  folded: boolean
  onToggle: () => void
}) {
  const colSpan = useTableSpan()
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
  /** `text` is what a search looks in, where the label isn't bare words. */
  rows: { key: string; label: React.ReactNode; text?: string; value: Value }[]
  /** Said when there is nothing to pick. */
  none?: string
  onPick: (value: Value) => void
}) {
  if (!rows.length) return <p className="px-1.5 py-1 text-sm text-muted-foreground">{none}</p>
  const options = rows.map(({ key, label, text }) => ({ value: key, label, text }))
  if (needsSearch(options)) {
    return (
      <div className="-m-1">
        <ChoiceList
          label="Choices"
          options={options}
          onPick={(key) => {
            menu.close()
            const row = rows.find((each) => each.key === key)
            if (row) onPick(row.value)
          }}
        />
      </div>
    )
  }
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
