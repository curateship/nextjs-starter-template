import * as React from "react"
import type { LucideIcon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { CrmGroupRow, CrmTable, CrmTableRow, MainCell, useFolds } from "@/components/crm/crm-table"
import { ActionQuestion } from "@/components/shared/action-question"
import { DragRows, DragTableRow, type RowDrag } from "@/components/shared/drag-rows"
import { SelectedMenu, SelectedMenuRow, SelectedMenuSeparator, type SelectedMenuControls } from "@/components/shared/mass-select"
import type { RecordAction } from "@/components/shared/record-footer"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { EnterOnDoubleClick, rowMark } from "@/components/shared/three-panel/enter-on-double-click"
import { type CardPicture, ListCard, ListCardGroup, ListCards, type ListLayout, ListLayoutSwitch } from "@/components/shared/three-panel/list-cards"
import { ListPager, prefetchHandlers, PrefetchMark, useOpenFirstRow } from "@/components/shared/three-panel/list-parts"
import { type QuestionWords, readWords, type RecordWork, rowAfter } from "@/components/shared/three-panel/record-actions"
import { useRowActions } from "@/components/shared/three-panel/row-actions"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TableCell, type TableSortDirection } from "@/components/ui/table"
import { type BulkChange, describeBulkRefusals } from "@/lib/bulk-change"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** What a list calls its records: "place", "places". */
export type Noun = { one: string; many: string }

/**
 * What a dashboard's list remembers while it shows: the rows ticked, the one
 * clicked, the right-click menu. The address, the reads and the saves stay the
 * dashboard's own. Hand it to `RecordsList`, which draws it.
 */
export function useRecordsList({
  noun,
  rows,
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
  const ids = rows.map((row) => row.id)
  useOpenFirstRow(openFirst ? ids : [], openId, listKey)
  useClearSelectionOnListChange(setSelected, filterKey)
  // A row ticked on another page is still named when it is refused.
  const names = React.useRef(new Map<string, string>())
  React.useEffect(() => {
    for (const row of rows) names.current.set(row.id, row.name)
  })

  const ticked = selecting ? [...selected] : []
  const elsewhere = ticked.filter((id) => !ids.includes(id)).length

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
    tickable: tickable ?? ids,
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
    /** For the frame: the record to bring forward on a phone, once it was clicked. */
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    toggleSelecting: (tickId?: string) => {
      if (selecting) clear()
      setSelecting(!selecting)
      if (!selecting && tickId && (tickable ?? ids).includes(tickId)) setSelected(new Set([tickId]))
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
  filter,
  view,
  primary,
  menuItems,
  main,
  columns,
  sort,
  direction,
  onSort,
  onSortReset,
  groups,
  above,
  actions,
  bulk,
  empty,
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
  /** The sorted column was hidden. Left out, the sort is taken out of the address; a list that keeps it elsewhere says how. */
  onSortReset?: () => void
  /** Headings across the table. Each row stands under the first that takes it, and one with no rows isn't drawn. */
  groups?: { key: string; label: string; has: (row: Row) => boolean }[]
  /** `CrmWideRow`s over the first row, for what is not a record yet, such as a draft being written. */
  above?: React.ReactNode
  /** What can be done to a row: its right-click, its copy icon and its bin. The record's footer offers the same. */
  actions?: (row: Row) => RecordAction[]
  /** What can be done to the ticked rows. Null where rows are answered one at a time. */
  bulk?: {
    /** The fields they set, first. One that needs more than a click, such as a category, is an action with its own form. */
    picks?: (BulkPick | RecordAction)[]
    /** Publish, Unpublish and the like, then Delete, which stands apart. */
    actions: RecordAction[]
  } | null
  empty: React.ReactNode
  pager?: { page: number; pageSize: number; total: number } | null
  /** Reads a record while the pointer is on its way to it. */
  prefetch?: (id: string) => void
  /** Left out, the list is rows alone. */
  grid?: ListGrid<Row>
  /** A double click, or a click on the row already open, goes to the record's own page. The row then has no cog. */
  onEnter?: (id: string) => void
  /** The ticks of the actions a row shows as icons, before its bin. */
  rowIcons?: readonly string[]
  /** Drawn in place of the rows, such as a board of the same records. Select goes while it shows. */
  instead?: React.ReactNode
  /** A line under the header about the whole list, over its rows or its cards: why nothing new comes in. */
  notice?: React.ReactNode
}) {
  const setListSearch = useListSearchNavigate()
  const folds = useFolds()
  const { noun, tickable, openId, selection, selecting, ticked, rowActions, menuAt, setMenuAt } = list
  const massSelect = selecting && Boolean(bulk) && !instead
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
        onOpen={() => list.open(row.id)}
        buttons={
          icons.length
            ? icons.map((action) => ({ label: `${action.label} ${first.name}`, icon: <action.icon className="size-4" />, onPress: () => rowActions.start(action) }))
            : undefined
        }
        cog={onEnter ? false : undefined}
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
          {onEnter ? <span hidden {...rowMark(row.id)} /> : null}
        </MainCell>
        {columns.map((column) => (
          <TableCell key={column.key} column="mutedMeta" className={cn(column.className, column.cellClassName)}>
            {column.cell(row)}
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
  const grouped = groups?.flatMap((group, index) => {
    const its = rows.filter((row) => groups.findIndex((each) => each.has(row)) === index)
    return its.length ? [{ ...group, its, folded: folds.folded(group.key) }] : []
  })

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
      onOpen={() => list.open(row.id)}
      onEnter={onEnter ? () => onEnter(row.id) : undefined}
      onRightClick={actions || bulk ? (x, y) => setMenuAt({ id: row.id, x, y }) : undefined}
      picture={grid?.picture?.(row)}
    >
      {grid?.card(row)}
    </ListCard>
  )
  const cardWidth = grid?.columns ?? "10rem"
  const cards = (
    <ListCards listKey={list.listKey} empty={rows.length ? null : empty} select={select}>
      {grouped ? (
        grouped.map((group) => (
          <ListCardGroup
            key={group.key}
            label={group.label}
            count={group.its.length}
            folded={group.folded}
            onToggle={() => folds.toggle(group.key)}
            columns={cardWidth}
          >
            {group.its.map(drawCard)}
          </ListCardGroup>
        ))
      ) : (
        <ListCardGroup columns={cardWidth}>{rows.map(drawCard)}</ListCardGroup>
      )}
    </ListCards>
  )

  const table = (
    <CrmTable<Sort>
      name={name}
      columns={[
        main.sortable === false
          ? { key: main.key, label: main.label, column: "main", className: "min-w-40", sortable: false }
          : { key: main.key, label: main.label, column: "main", className: "min-w-40" },
        ...columns.map((column) => ({ column: "meta" as const, ...column })),
      ]}
      sort={sort}
      direction={direction}
      onSort={onSort}
      onSortReset={onSortReset ?? (() => setListSearch({ sort: undefined, direction: undefined, page: undefined }))}
      listKey={list.listKey}
      select={select}
      empty={rows.length || above ? null : empty}
    >
      {above}
      {grouped
        ? grouped.map((group) => (
            <React.Fragment key={group.key}>
              <CrmGroupRow label={group.label} count={group.its.length} folded={group.folded} onToggle={() => folds.toggle(group.key)} />
              {group.folded ? null : group.its.map(drawRow)}
            </React.Fragment>
          ))
        : rows.map(drawRow)}
    </CrmTable>
  )

  return (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card" {...(prefetch ? prefetchHandlers(prefetch) : null)}>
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
        massSelect={bulk && !instead ? { on: massSelect, onToggle: () => list.toggleSelecting() } : null}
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
      {notice ? <div className="border-b px-6 py-2 text-xs text-muted-foreground">{notice}</div> : null}
      {instead ? (
        instead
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
      {pager && !instead ? <ListPager {...pager} /> : null}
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
