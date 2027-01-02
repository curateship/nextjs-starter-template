import * as React from "react"
import { ChevronDownIcon, SettingsIcon, Trash2Icon } from "lucide-react"

import { useCellTip } from "@/components/shared/cell-tip"
import type { RowDrag } from "@/components/shared/drag-rows"
import {
  SelectAllTableHead,
  SortableTableHeader,
  type TableHeaderColumn,
} from "@/components/shared/sortable-table-header"
import { TableColumnsMenu, useTableColumns } from "@/components/shared/table-columns"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableGroupRow,
  TableHead,
  TableRow,
  type TableSortDirection,
} from "@/components/ui/table"
import { initialsFor } from "@/lib/crm/inbox-time"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { columnsThatFit } from "@/lib/layout/column-fit"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { pressSlideClassName } from "@/lib/layout/press-motion"
import { SHOWS_RECORD, TICKS_ROW } from "@/lib/layout/right-panel-opens"
import { CELL, cellBelow, ROW } from "@/lib/layout/table-stops"
import { cn } from "@/lib/utils"

/** What the table tells its rows: whether they end in buttons, and which of their cells show, in order. */
const CrmTableRows = React.createContext<{
  actions: boolean
  /** The end column stands with nothing in it, under the ⋮ in the headings. */
  dots: boolean
  cells: { count: number; shown: number[] } | null
  /** The columns the table has no room for, by their place among its own. */
  noRoom: number[]
  /** The columns drawn now, by their place in the table. */
  drawn: number[]
}>({ actions: true, dots: false, cells: null, noRoom: [], drawn: [] })

/** The end column's side space, and each icon in it with the gap after it. */
const END_SPACE = 20
const END_ICON = 32
/** The tick boxes' column. */
const TICKS = 32

/**
 * The CRM's lists as tables, laid out the way Project's middle panel lays out
 * its tasks (Tyler, 7 Nov 2026: "look at the design patter of project middle
 * panel especially how the table are laid out";
 * `apps/project/src/components/project/task-list.tsx`):
 *
 * - **Column headings** straight under the header, the first 16px in where
 *   the tabs' first word starts and the last 12px in, so the table lines up
 *   with the header above it.
 * - **Group headings** across the table, the label and a muted count, that
 *   fold the rows under them when pressed.
 * - **One line per row**, a little tighter than the shell's: the main cell
 *   holds a dot and the name with its small badges, and each other fact is a
 *   chip in its own column. Columns drop out as the panel narrows: where
 *   each says its `width`, the name keeps 220px and the rest show in order
 *   for as long as there is room (`column-fit.ts`).
 * - **Actions** last: copy and a bin, shown while the row is pointed at or has
 *   the keyboard (Tyler's polish picks, 1 Jan 2027). A cog stands before them
 *   only where it does something a click on the row doesn't.
 * - **Select** adds a tick column only as wide as the box. Shift and a
 *   tick takes every row between.
 * - **The ⋮ in the headings** hides, shows and moves the columns
 *   (`table-columns.tsx`), on a table with a `name`. Each row then draws one
 *   cell for every column, in the columns' own order.
 * - **The keyboard** stops at one row. Up and down move between rows, Enter
 *   opens one, and Tab goes on through that row's own buttons (Tyler's polish
 *   pick, 31 Dec 2026). Right and left go through the values that can be
 *   changed, and from one of them up and down keep to its column.
 * - **Pointing at a value** that is cut shows the whole of it (`cell-tip.tsx`).
 */
export function CrmTable<Column extends string>({
  name,
  columns: allColumns,
  sort,
  direction,
  onSort,
  usualSort,
  onSortReset,
  listKey,
  select,
  empty,
  after,
  actions = true,
  children,
}: {
  /** What its columns are saved under, for the whole site. Never renamed. Left out, the columns stay as they are. */
  name?: string
  columns: TableHeaderColumn<Column>[]
  sort: Column
  direction: TableSortDirection
  onSort: (column: Column) => void
  /** The order the list has before anybody sorts it. In any other, the sorted heading has an × that calls `onSortReset`. */
  usualSort?: { sort: Column; direction: TableSortDirection }
  /** Back to the list's usual order: the ×, or the column it is sorted by was hidden. */
  onSortReset?: () => void
  /** The page, search, filters and sort the rows answer to. A new one starts at the first row. */
  listKey?: string
  /** Mass select's tick-all box, while it is on. */
  select?: {
    noun: string
    checked: boolean | "indeterminate"
    disabled?: boolean
    onToggle: () => void
  } | null
  /** Drawn in place of the rows when there are none. */
  empty?: React.ReactNode
  /** Under the table, inside the scroller: Load more. */
  after?: React.ReactNode
  /**
   * The column at the end with each row's icons, and how many it has room for:
   * two, unless it says. Off where a row only opens (Tyler, 9 Nov 2026, of
   * System emails: "remove the action col").
   */
  actions?: boolean | number
  children: React.ReactNode
}) {
  const unusual = usualSort && (sort !== usualSort.sort || direction !== usualSort.direction)
  const arranged = useTableColumns(name, allColumns)
  const dots = name !== undefined && arranged.save !== undefined && allColumns.length > 1
  const ends = Boolean(actions) || dots
  const endWidth = END_SPACE + END_ICON * (actions === true ? 2 : Math.max(1, Number(actions)))
  // A table fits its columns itself once each of them says how wide it is.
  const fits = allColumns.length > 1 && allColumns.slice(1).every((column) => column.width)
  const { bodyRef, bodyProps } = useRowKeys()
  const { tip, tipProps } = useCellTip()
  const { fitting: room, guessed } = useRoom(
    bodyRef,
    fits ? arranged.shown.slice(1).map((index) => allColumns[index].width ?? 0) : null,
    (ends ? endWidth : 0) + (select ? TICKS : 0),
    arranged.shown.slice(1).findIndex((index) => allColumns[index].key === sort)
  )
  const drawn = arranged.shown.filter((_, at) => at === 0 || !room || room.includes(at - 1))
  const noRoom = arranged.shown.filter((index) => !drawn.includes(index))
  const rows = useRowCells({ actions: Boolean(actions), dots, arranges: name !== undefined || fits, count: allColumns.length, drawn: drawn.join(), noRoom: noRoom.join() })
  const columns = drawn.map((index) =>
    fits && (index === 0 || allColumns[index].grows) ? { ...allColumns[index], className: "w-auto min-w-0" } : allColumns[index]
  )
  const phone = usePhone()
  // A heading that spans a hidden column makes the table draw an empty one in its place.
  const colSpan = columns.length + (select ? 1 : 0) + (ends && !phone ? 1 : 0)
  useTopOfNewList(bodyRef, listKey)
  const [pressed, setPressed] = React.useState<object | null>(null)
  // The one record waiting to open: a new press cancels it, and so does the
  // table going away (found by the audit, 8 Nov 2026).
  const pending = React.useRef<number[]>([])
  const cancel = React.useCallback(() => {
    pending.current.forEach((timer) => window.clearTimeout(timer))
    pending.current = []
  }, [])
  React.useEffect(() => cancel, [cancel])
  const schedule = React.useCallback(
    (timers: number[]) => {
      cancel()
      pending.current = timers
    },
    [cancel]
  )
  const presses = React.useMemo(() => ({ pressed, setPressed, schedule, cancel }), [pressed, schedule, cancel])
  return (
    <RowPress.Provider value={presses}>
    <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full">
      <Table
        containerClassName="overflow-visible"
        className={cn(
          "[&_td:first-child]:pl-4 [&_td:last-child]:pr-3 [&_th:first-child]:pl-4 [&_th:last-child]:pr-3 [&_[data-column=select]]:w-8 [&_[data-column=select]]:min-w-8 [&_[data-column=select]+*]:pl-2",
          GROUP_EDGES,
          fits && FITTED,
          // The server's guess is a laptop's, so a phone shows the name alone until it has measured.
          guessed && "max-sm:[&_tr>:nth-child(n+2)]:hidden"
        )}

      >
        <SortableTableHeader
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={onSort}
          onClearSort={unusual ? onSortReset : undefined}
          leading={
            select ? (
              <SelectAllTableHead
                noun={select.noun}
                disabled={select.disabled}
                checked={select.checked}
                onCheckedChange={select.onToggle}
              />
            ) : null
          }
          trailing={
            ends ? (
              <TableHead column="meta" className={cn("text-right", PHONE_HIDES)} style={fits ? { width: endWidth } : undefined}>
                {dots ? (
                  <TableColumnsMenu
                    name={name}
                    columns={allColumns}
                    arranged={arranged}
                    noRoom={fits ? noRoom.map((index) => allColumns[index].key) : undefined}
                    sorting={{
                      by: sort,
                      direction,
                      onSort: (key) => {
                        const column = allColumns.find((each) => each.key === key)
                        if (column && column.sortable !== false) onSort(column.key)
                      },
                      onReset: unusual ? onSortReset : undefined,
                    }}
                    onHide={(key) => {
                      if (key === sort) onSortReset?.()
                    }}
                  />
                ) : (
                  <span className="sr-only">Actions</span>
                )}
              </TableHead>
            ) : null
          }
        />
        <TableBody ref={bodyRef} {...bodyProps} {...tipProps}>
          {empty ? (
            <TableRow>
              <TableCell colSpan={colSpan} className="py-8 text-center text-sm text-muted-foreground">
                {empty}
              </TableCell>
            </TableRow>
          ) : (
            <CrmTableSpan.Provider value={colSpan}>
              <CrmTableRows.Provider value={rows}>{children}</CrmTableRows.Provider>
            </CrmTableSpan.Provider>
          )}
        </TableBody>
      </Table>
      {tip}
      {after ? <div className="grid justify-items-center p-2">{after}</div> : null}
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
    </RowPress.Provider>
  )
}

/**
 * On a phone a row is its name: a tap opens it, and what its buttons did is in
 * the record's own ⋮ (Tyler's polish pick, 31 Dec 2026).
 */
const PHONE_HIDES = "max-sm:hidden"

/** Whether the window is as narrow as `PHONE_HIDES` says. The server draws the wide one. */
function usePhone() {
  return React.useSyncExternalStore(watchPhone, () => phoneQuery()?.matches ?? false, () => false)
}
const phoneQuery = () => window.matchMedia?.("not all and (min-width: 40rem)")
const watchPhone = (changed: () => void) => {
  const query = phoneQuery()
  query?.addEventListener("change", changed)
  return () => query?.removeEventListener("change", changed)
}

/** A new page, search, filter or sort starts at the first row. Opening a record moves nothing. */
function useTopOfNewList(bodyRef: React.RefObject<HTMLTableSectionElement | null>, listKey: string | undefined) {
  const shown = React.useRef(listKey)
  React.useEffect(() => {
    if (shown.current === listKey) return
    shown.current = listKey
    bodyRef.current?.closest("[data-slot=scroll-area-viewport]")?.scrollTo({ top: 0 })
  }, [bodyRef, listKey])
}

const numbers = (joined: string) => (joined ? joined.split(",").map(Number) : [])

/** What a row needs to know to draw its cells, the same object until one of them changes, so dragging the panel redraws no row for nothing. */
function useRowCells({ actions, dots, arranges, count, drawn, noRoom }: { actions: boolean; dots: boolean; arranges: boolean; count: number; drawn: string; noRoom: string }) {
  return React.useMemo(() => {
    const shown = numbers(drawn)
    return { actions, dots, cells: arranges ? { count, shown } : null, noRoom: numbers(noRoom), drawn: shown }
  }, [actions, dots, arranges, count, drawn, noRoom])
}

/**
 * A table that gives every column its own width: what doesn't fit its cell is
 * cut with "…". The 20px after a value is where a changeable one keeps its
 * arrow (`CellButton`), so the value itself gets the rest.
 */
const FITTED =
  "table-fixed [&_td]:pl-2.5 [&_th]:pl-2.5 [&_[data-list-row]>td]:overflow-hidden [&_[data-list-row]>td]:text-ellipsis [&_td[data-column=main]]:min-w-0 [&_td[data-column=actions]]:pl-2 [&_th[data-column=meta]:last-child]:pl-2"

/** The middle panel at 1440px. The server cannot measure, and drawing every column until the browser has would squeeze the names first and move them after. */
const ROOM_BEFORE_MEASURING = 888

/** Which of these columns there is room for, as the panel is dragged wider and narrower. Null is all of them. */
function useRoom(bodyRef: React.RefObject<HTMLElement | null>, widths: number[] | null, taken: number, sorted: number) {
  const [room, setRoom] = React.useState<string | null>(null)
  const asked = widths?.join()
  useEffectBeforePaint(() => {
    // The box the table scrolls in, never the table, whose width answers to what is measured here.
    const box = bodyRef.current?.closest<HTMLElement>("[data-slot=scroll-area-viewport]")
    if (asked === undefined || !box) return
    const measure = () => {
      // Nothing to measure where nothing is laid out, as in a test: every column is drawn.
      setRoom(box.clientWidth ? columnsThatFit(numbers(asked), box.clientWidth, taken, sorted).join() : "all")
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [bodyRef, asked, taken, sorted])
  if (!widths || room === "all") return { fitting: null, guessed: false }
  return room === null
    ? { fitting: columnsThatFit(widths, ROOM_BEFORE_MEASURING, taken, sorted), guessed: true }
    : { fitting: numbers(room), guessed: false }
}

/** Where the arrow keys already mean something. */
const TYPES = "input, textarea, select, [contenteditable=true], [role=combobox], [role=slider]"

/**
 * One stop for Tab in the whole list, on the row last used, or else the open
 * one, or the first. Its buttons come after it; every other row's are passed.
 */
function useRowKeys() {
  const bodyRef = React.useRef<HTMLTableSectionElement>(null)
  const used = React.useRef<Element | null>(null)
  const settle = () => {
    const rows = [...(bodyRef.current?.querySelectorAll<HTMLElement>(ROW) ?? [])]
    const stop = rows.find((row) => row === used.current) ?? rows.find((row) => row.ariaCurrent === "true") ?? rows[0]
    for (const row of rows) {
      row.tabIndex = row === stop ? 0 : -1
      row.querySelectorAll<HTMLElement>("a, button").forEach((control) => {
        if (row === stop) control.removeAttribute("tabindex")
        else control.tabIndex = -1
      })
    }
  }
  // After every draw: rows come, go and gain buttons.
  React.useEffect(settle)
  return {
    bodyRef,
    bodyProps: {
      onFocus: (event: React.FocusEvent) => {
        const row = event.target.closest(ROW)
        if (!row || row === used.current) return
        used.current = row
        settle()
      },
      // Before the cell hears it: a cell's dropdown would open on the down arrow.
      onKeyDownCapture: (event: React.KeyboardEvent<HTMLTableSectionElement>) => {
        const { key, target, currentTarget } = event
        const down = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0
        const along = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0
        if ((!down && !along) || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        if (!(target instanceof Element) || !currentTarget.contains(target)) return
        const cell = target.closest(CELL)
        const row = target.closest(ROW)
        if (!row || (!cell && target !== row) || (down && !cell)) return
        const stops = [row, ...row.querySelectorAll(CELL)]
        const next = down ? cell && cellBelow(cell, down) : stops[stops.indexOf(cell ?? row) + along]
        event.preventDefault()
        event.stopPropagation()
        if (next instanceof HTMLElement) next.focus()
      },
      onKeyDown: (event: React.KeyboardEvent<HTMLTableSectionElement>) => {
        const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
        if (!step || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
        const { target, currentTarget } = event
        // In a cell's own dropdown, which is drawn elsewhere on the page.
        if (!(target instanceof Element) || !currentTarget.contains(target) || target.closest(TYPES)) return
        const rows = [...currentTarget.querySelectorAll<HTMLElement>(ROW)]
        const next = rows[rows.findIndex((row) => row.contains(target)) + step]
        event.preventDefault()
        next?.focus()
      },
    },
  }
}

/** A row's cells as the table arranges its columns. A fragment's are its row's. */
function arrangedCells(children: React.ReactNode, cells: { count: number; shown: number[] } | null): React.ReactNode {
  if (!cells) return children
  const drawn = React.Children.toArray(children).flatMap((child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment
      ? React.Children.toArray(child.props.children)
      : [child]
  )
  if (drawn.length === cells.count) return cells.shown.map((index) => drawn[index])
  if (import.meta.env.DEV) console.error(`A row draws ${drawn.length} cells for a table of ${cells.count} columns, so its columns can't be moved.`)
  return children
}

/**
 * Room at a group's edges (Tyler, 9 Nov 2026: "Add some spacing for the top
 * item and add a bit bigger spacing for bottom item"). The first row under a
 * group heading gets 8px above it in place of 4px, and a group's last row
 * gets 12px below it, before the next heading or the table's end. Rows in
 * the middle keep their 4px. A folded group, with one heading straight under
 * another, an ungrouped table and the empty line change nothing.
 */
const GROUP_EDGES = [
  "[&_[data-slot=table-group-row]+tr:not([data-slot=table-group-row])>td]:pt-2",
  "[&_tr:not([data-slot=table-group-row]):has(+[data-slot=table-group-row])>td]:pb-3",
  "[&_[data-slot=table-group-row]~tr:not([data-slot=table-group-row]):last-child>td]:pb-3",
].join(" ")

/** How many columns a group heading spans, handed down from the table. */
const CrmTableSpan = React.createContext(1)
export const useTableSpan = () => React.useContext(CrmTableSpan)

/** One row across the whole table, for something that is not one of its records yet. */
export function CrmWideRow({ children }: { children: React.ReactNode }) {
  const colSpan = useTableSpan()
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="px-4">
        {children}
      </TableCell>
    </TableRow>
  )
}

/**
 * A group heading across the table: its label and a muted count, folding the
 * rows under it when pressed, as Project's headings do.
 */
export function CrmGroupRow({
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
    <TableGroupRow
      colSpan={colSpan}
      inset="1rem"
      label={label}
      className="cursor-pointer select-none"
      onClick={onToggle}
    >
      <span className="text-muted-foreground">{count}</span>
      {/* Project's fold button (`task-list-heading.tsx`): faint until the
          heading is pointed at, always there on a phone. */}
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

/** Whether the row drawing a cell is the one open on the right, for `OpenBar`. */
const RowOpen = React.createContext(false)

/**
 * The row pressed, shown open at once while the record waits to open, held
 * by the table so every other row's bar can shrink at the same moment.
 */
const RowPress = React.createContext<{
  pressed: object | null
  setPressed: React.Dispatch<React.SetStateAction<object | null>>
  /** Keeps the timers of the press waiting to open its record, cancelling any before. */
  schedule: (timers: number[]) => void
  cancel: () => void
} | null>(null)

/** How long a row's bar takes to grow; the record opens after it. */
const BAR_MS = 220

/**
 * The small dark bar before an open row's name, grown in as Admin's
 * Dashboards block does (Tyler, 8 Nov 2026: "For the table like the users. I
 * want to add the pill sliding in ui to the table items"). Every row has one,
 * with no width until its row opens: then its width grows over 220ms on
 * cubic-bezier(0.2, 0.8, 0.2, 1), sliding the name over, while the last
 * row's shrinks away. Closed, its margin cancels the cell's 8px gap, so the
 * name sits where it always did. It slides only when a press finds it on
 * screen; one drawn after, as on a refresh, snaps open (`press-motion.ts`).
 * `flex: none`, so it never shrinks. Put it first in a main cell's row of
 * parts; `MainCell` does.
 */
export function OpenBar() {
  const open = React.useContext(RowOpen)
  return (
    <span
      aria-hidden
      data-open-bar=""
      className={cn(
        "h-1.5 flex-none rounded-full bg-foreground",
        pressSlideClassName,
        open ? "mr-0 w-3" : "-mr-2 w-0"
      )}
    />
  )
}

/**
 * One row. Pressing it opens the record on the right. A right-click opens the row's own menu at the
 * pointer, unless words are selected, when the browser's own menu stays for
 * Copy. With Mass select on, a tick box comes first and pressing the row
 * ticks it.
 */
export function CrmTableRow({
  open,
  label,
  tick,
  onOpen,
  onDelete,
  onRightClick,
  cog,
  buttons,
  drag,
  children,
}: {
  /** The row drags into order, by a grip its main cell draws (`drag-rows.tsx`). */
  drag?: RowDrag
  /**
   * A cog, for a row whose click goes somewhere else: a Pages row's opens the
   * page's own panel. A row whose click opens its record has none (Tyler's
   * polish pick, 1 Jan 2027). `icon` draws something other than the cog, as
   * Trade's Backtests rows draw a chart (11 Nov 2026).
   */
  cog?: { label: string; onPress: () => void; icon?: React.ReactNode } | false
  /** More icon buttons after the cog and before the bin, each with its name. */
  buttons?: readonly { label: string; icon: React.ReactNode; onPress: () => void }[]
  /** A bin after the open button, as Project's rows have; the caller asks first, in a dropdown hung from the bin if it likes. */
  onDelete?: (bin: HTMLElement) => void
  open: boolean
  /** What the row is, for its open button and tick box: "Jane Okafor". */
  label: string
  /** `none`: the row keeps the tick column's place but has no box, as a lead does. */
  tick?: {
    shown: boolean
    ticked: boolean
    /** `shift` takes every row since the last tick, with `useSelection`'s `toggle(id, ids)`. */
    onToggle: (shift: boolean) => void
    none?: boolean
  } | null
  onOpen: () => void
  onRightClick?: (x: number, y: number) => void
  children: React.ReactNode
}) {
  // Pressed, a row shows open at once and the record opens after the bar
  // has grown (Tyler, 8 Nov 2026: "the pill sliding in ui to the table
  // items"). Opening a record redraws the right panel, which kept the
  // browser busy for about 170ms and froze a bar growing at the same time.
  // With less motion asked for, it opens at once.
  const presses = React.useContext(RowPress)
  const { actions: withActions, dots, cells } = React.useContext(CrmTableRows)
  const ticks = Boolean(tick?.shown && !tick.none)
  // This row's own mark, made once, which the table holds while it is pressed.
  const [token] = React.useState(() => ({}))
  const shownOpen = presses?.pressed ? presses.pressed === token : open
  const setPressed = presses?.setPressed
  React.useEffect(() => {
    if (open && presses?.pressed === token) setPressed?.(null)
  }, [open, presses?.pressed, setPressed, token])
  const press = () => {
    if (!presses || !setPressed || open || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Straight away: any other press waiting is dropped, and nothing is
      // left looking open that is not.
      presses?.cancel()
      setPressed?.(null)
      onOpen()
      return
    }
    const row = token
    setPressed(row)
    // Opens only if the page is still where it was pressed: Back or a link
    // taken meanwhile wins.
    const from = window.location.href
    presses.schedule([
      window.setTimeout(() => {
        if (window.location.href === from) onOpen()
      }, BAR_MS),
      // A record that never opens lets the address show the truth again.
      window.setTimeout(() => setPressed((current) => (current === row ? null : current)), BAR_MS + 2000),
    ])
  }
  return (
    <TableRow
      ref={drag?.ref}
      style={drag?.style}
      // Drawn as Project's rows are: no line between rows and no shade on the
      // open one (Tyler, 7 Nov 2026: "THe one you made is inconsistence and a
      // bit off"). The open one has `OpenBar` before its name (8 Nov 2026),
      // and says so to a screen reader.
      aria-current={open ? "true" : undefined}
      className={cn(
        "group group/arrow [&>td]:py-1",
        // As tall as a row whose cog sets its height, so a table with no
        // cog column keeps the same spacing (Tyler, 9 Nov 2026: "the items
        // sit too close together").
        !withActions && "h-9",
        tick?.ticked && "bg-muted/40",
        drag?.moving && "relative z-10 bg-muted",
        // The name grey, black while pointed at and while open (Tyler,
        // 8 Nov 2026: "change the items to gray and if hover over it turns
        // black and when selected it stays black").
        "[&_[data-row-name]]:text-muted-foreground [&_[data-row-name]]:transition-colors hover:[&_[data-row-name]]:text-foreground",
        shownOpen && "[&_[data-row-name]]:text-foreground"
      )}
      data-list-row=""
      rowAction={ticks ? () => tick?.onToggle(false) : press}
      rowShiftAction={ticks ? () => tick?.onToggle(true) : undefined}
      // Shift and a click would otherwise select the words between the two.
      onMouseDown={(event) => {
        if (ticks && event.shiftKey) event.preventDefault()
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return
        if (event.key === "Enter" || (ticks && event.key === " ")) {
          event.preventDefault()
          if (ticks) tick?.onToggle(event.shiftKey)
          else press()
        }
      }}
      {...(ticks ? TICKS_ROW : null)}
      onContextMenu={(event) => {
        if (!onRightClick) return
        // In a cell's own dropdown, which is drawn elsewhere on the page.
        if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
        const selected = window.getSelection()
        if (selected && !selected.isCollapsed) return
        event.preventDefault()
        onRightClick(event.clientX, event.clientY)
      }}
    >
      {tick?.shown ? (
        <TableCell column="select">
          {tick.none ? null : (
            <Checkbox
              checked={tick.ticked}
              aria-label={`Tick ${label}`}
              onClick={(event) => {
                // The box's own change doesn't say whether Shift was held.
                event.preventDefault()
                tick.onToggle(event.shiftKey)
              }}
            />
          )}
        </TableCell>
      ) : null}
      <RowOpen.Provider value={shownOpen}>{arrangedCells(children, cells)}</RowOpen.Provider>
      {withActions ? (
      <TableCell column="actions" className={PHONE_HIDES}>
        {cog ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={cog.label}
            onClick={cog.onPress}
            // The cog itself shows the row on the right; another picture in its place has a job of its own.
            {...(cog.icon ? null : SHOWS_RECORD)}
          >
            {cog.icon ?? <SettingsIcon className="size-4" />}
          </Button>
        ) : null}
        {buttons?.map((button) => (
          <Button
            key={button.label}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={button.label}
            className={HOVER_ARROW}
            onClick={button.onPress}
          >
            {button.icon}
          </Button>
        ))}
        {onDelete ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${label}`}
            className={cn(HOVER_ARROW, "hover:text-destructive")}
            onClick={(event) => onDelete(event.currentTarget)}
          >
            <Trash2Icon className="size-4" />
          </Button>
        ) : null}
      </TableCell>
      ) : dots ? (
        <TableCell column="actions" className={PHONE_HIDES} />
      ) : null}
    </TableRow>
  )
}

/** The main cell: an optional dot or mark, the name, then its small badges, one line. */
export function MainCell({
  lead,
  name,
  line: lineFact,
  narrow: narrowFact,
  narrowFor,
  lineFor,
  avatar,
  strong = false,
  oneLine = false,
  children,
}: {
  lead?: React.ReactNode
  name: string
  /** A muted second line under the name, such as a subscriber's address. */
  line?: React.ReactNode
  /** On a narrow table, the fact its column has no room for, before the line: an event's day, a job's pay. */
  narrow?: React.ReactNode
  /** Which column `narrow` stands in for, by its place in the table: it then shows for as long as that one has no room. */
  narrowFor?: number
  /** Which column says the same as `line`, by its place in the table: the line goes while that one shows. */
  lineFor?: number
  /**
   * A person's row: their initials in a small round avatar between the dot
   * and the name (Tyler, 9 Nov 2026: "Users, inbox, subscribers and leads
   * should have its avatar beside it"), as the right panel's header draws it.
   */
  avatar?: { name: string | null | undefined; email: string }
  /** Unread: full weight. */
  strong?: boolean
  /**
   * Keep the whole name on one line, up to 10rem, once the table's container
   * is `@2xl` wide. For a column sized to its names (`w-px`) beside one that
   * takes the rest (`w-full`), as Users and the Inbox lay out Name and Email:
   * a name allowed to break anywhere is one letter wide to the table, so the
   * column fell to its 160px floor and every name read "Test..." (Tyler,
   * 25 Nov 2026: "users col got cut off"). Below `@2xl` the name wraps and
   * clamps as any other, so a phone's table still fits its screen.
   */
  oneLine?: boolean
  children?: React.ReactNode
}) {
  const { noRoom, drawn } = React.useContext(CrmTableRows)
  const line = lineFor !== undefined && drawn.includes(lineFor) ? null : lineFact
  const narrow = narrowFor === undefined || noRoom.includes(narrowFor) ? narrowFact : null
  const narrowOnly = narrowFor === undefined && "@md:hidden"
  const wrap = cn(
    "line-clamp-1 break-all whitespace-normal",
    oneLine && "@2xl:block @2xl:max-w-40 @2xl:truncate @2xl:break-normal"
  )
  return (
    <TableCell column="main" className="min-w-40">
      {/* The name is clamped to one line rather than kept on one line
          (`line-clamp-1`, breaking anywhere): the table then sizes the column
          by the whole name when there is room, and cuts it short with "…"
          only when there is not. A long name never widens the table past a
          row's last buttons (Trade's Backtests, 11 Nov 2026), and a short
          table never squeezes names to the 160px floor while other columns
          are cut as well (the Users table read "Bet...", Tyler, 11 Nov
          2026). `whitespace-normal` because the cell itself is
          `whitespace-nowrap`: with nothing allowed to wrap there was no second
          line to clamp, so a long name was clipped mid-word with no "…"
          (Directory's "Two-for-one pasta Tuesd", 24 Nov 2026). A column sized
          to its names passes `oneLine` instead, see the prop. */}
      <span className="flex min-w-0 items-center gap-2">
        <OpenBar />
        {lead}
        {avatar ? (
          <Avatar aria-hidden className="size-7">
            <AvatarFallback className="text-[0.5625rem] font-medium">{initialsFor(avatar.name, avatar.email)}</AvatarFallback>
          </Avatar>
        ) : null}
        {line || narrow ? (
          <span className="grid min-w-0 leading-tight">
            <span data-row-name="" className={cn("min-w-0", wrap, strong ? "font-semibold" : "font-medium")}>
              {name}
            </span>
            {narrow && typeof narrow !== "string" ? (
              // A value to tap, beside the line and never inside it, so only the value takes the tap.
              <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                {/* The line gives way first, so a price or a day is read whole. */}
                <span data-row-line="" className={cn("min-w-0 truncate has-data-[cell]:overflow-visible", line && "max-w-3/4 shrink-0")}>{narrow}</span>
                {line ? <span className={cn("min-w-0", wrap)}>· {line}</span> : null}
              </span>
            ) : (
              <span className={cn("min-w-0 text-xs text-muted-foreground", wrap, !line && narrowOnly)}>
                {narrow ? (
                  <span className={cn(narrowOnly)}>
                    {narrow}
                    {line ? " · " : null}
                  </span>
                ) : null}
                {line}
              </span>
            )}
          </span>
        ) : (
          <span data-row-name="" className={cn("min-w-0", wrap, strong ? "font-semibold" : "font-medium")}>
            {name}
          </span>
        )}
        {children}
      </span>
    </TableCell>
  )
}

/** A fact as a chip in its own column, the way Project's Status and Priority read. */
export function Chip({
  children,
  muted = false,
  className,
}: {
  children: React.ReactNode
  muted?: boolean
  className?: string
}) {
  return (
    <Badge variant="outline" className={cn("max-w-44", muted && "text-muted-foreground", className)}>
      <span className="truncate">{children}</span>
    </Badge>
  )
}

/**
 * The coloured dot every row starts with, Project's status dot: 10px, solid,
 * one colour per state. Never an icon in its place and never an empty ring.
 */
export function Dot({ className, label }: { className: string; label?: string }) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      className={cn("inline-block size-2.5 shrink-0 rounded-full", className)}
    />
  )
}

/** Remembers which headings are folded while the screen is open. */
export function useFolds() {
  const [folded, setFolded] = React.useState<Set<string>>(() => new Set())
  return {
    folded: (key: string) => folded.has(key),
    toggle: (key: string) =>
      setFolded((current) => {
        const next = new Set(current)
        if (next.has(key)) next.delete(key)
        else next.add(key)
        return next
      }),
  }
}

/**
 * The dot colours, in Project's palette (amber to do, blue under way, green
 * done, red stuck, grey nothing to do), so a dot means the same on every tab.
 */
export const DOT = {
  unread: "bg-blue-500",
  read: "bg-muted-foreground/40",
  quiet: "bg-muted-foreground/40",
  stage: {
    new: "bg-amber-500",
    contacted: "bg-blue-500",
    quoted: "bg-violet-500",
    won: "bg-green-600",
    lost: "bg-muted-foreground/50",
  },
  broadcast: {
    draft: "bg-amber-500",
    scheduled: "bg-blue-500",
    sending: "bg-blue-500",
    paused: "bg-red-500",
    sent: "bg-green-600",
  },
} as const
