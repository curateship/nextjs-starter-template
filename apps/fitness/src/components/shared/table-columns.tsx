import * as React from "react"
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EllipsisVerticalIcon, Undo2Icon } from "lucide-react"

import { DragRow, DragRows } from "@/components/shared/drag-rows"
import { FoldingMenu, MenuAction, MenuLine, MenuSection } from "@/components/shared/folding-menu"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { Button } from "@/components/ui/button"
import type { TableSortDirection } from "@/components/ui/table"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import type { TableColumns } from "@/lib/layout/styling-values"
import { cn } from "@/lib/utils"

/** A dashboard's columns, by its tables' names, and its records' footer buttons, by their kinds. */
type Arranged = { columns: Record<string, TableColumns>; footers: Record<string, string[]> }

const NOTHING_ARRANGED: Arranged = { columns: {}, footers: {} }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const words = (value: unknown) => (Array.isArray(value) ? value.filter((word): word is string => typeof word === "string") : [])

/** What this browser kept, with anything it can't read left out. */
function readArranged(storageKey: string): Arranged {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "null")
    if (!isRecord(kept)) return NOTHING_ARRANGED
    return {
      columns: Object.fromEntries(
        Object.entries(isRecord(kept.columns) ? kept.columns : {}).flatMap(([name, table]) =>
          isRecord(table) ? [[name, { order: words(table.order), hidden: words(table.hidden) }]] : []
        )
      ),
      footers: Object.fromEntries(
        Object.entries(isRecord(kept.footers) ? kept.footers : {}).flatMap(([kind, ticks]) => (Array.isArray(ticks) ? [[kind, words(ticks)]] : []))
      ),
    }
  } catch {
    return NOTHING_ARRANGED
  }
}

const ArrangedHere = React.createContext<{
  arranged: Arranged
  change: (edit: (now: Arranged) => Arranged) => void
} | null>(null)

/**
 * Keeps a dashboard's columns and footer buttons for each person, in their own
 * browser, in place of for the whole site. For a dashboard that members use as
 * well: the site's settings are saved by admins only. Put it round the whole
 * dashboard. `storageKey` names the person and the site, and is never renamed.
 */
export function ArrangedHereProvider({ storageKey, children }: { storageKey: string; children: React.ReactNode }) {
  const [arranged, setArranged] = React.useState(NOTHING_ARRANGED)
  // Before the first frame, so a hidden column never shows for a moment.
  useEffectBeforePaint(() => setArranged(readArranged(storageKey)), [storageKey])
  const change = React.useCallback(
    (edit: (now: Arranged) => Arranged) => {
      // Read again first: another tab may have changed a table of its own since.
      const next = edit(readArranged(storageKey))
      setArranged(next)
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        // A browser that won't store it still shows the change until the page is closed.
      }
    },
    [storageKey]
  )
  const value = React.useMemo(() => ({ arranged, change }), [arranged, change])
  return <ArrangedHere.Provider value={value}>{children}</ArrangedHere.Provider>
}

/** What the person arranged here, and null on a dashboard arranged for the whole site. */
export function useArrangedHere() {
  return React.useContext(ArrangedHere)
}

/** Every key in the saved order. One added since then stands where the table itself puts it. */
export function arrangedKeys(own: readonly string[], saved: readonly string[] | undefined): string[] {
  const order = [...new Set(saved)].filter((key) => own.includes(key))
  own.forEach((key, index) => {
    if (!order.includes(key)) order.splice(Math.min(index, order.length), 0, key)
  })
  return order
}

/**
 * A new arrangement with the saved one's other columns kept in it: a tab that
 * leaves a column out, as Jobs' Draft leaves out Views, must not forget where
 * it stood or that it was hidden.
 */
export function withOtherColumns(next: TableColumns, saved: TableColumns | undefined, own: readonly string[]): TableColumns {
  const order = [...next.order]
  saved?.order.forEach((key, index) => {
    if (own.includes(key) || order.includes(key)) return
    order.splice(order.indexOf(saved.order[index - 1]) + 1, 0, key)
  })
  return { order, hidden: [...next.hidden, ...(saved?.hidden.filter((key) => !own.includes(key)) ?? [])] }
}

/**
 * A table's columns as the site's admin arranged them, or the person in an
 * `ArrangedHereProvider`. The first is the row's name, which is always first and always there. `shown` is which of the
 * table's own columns to draw, in order; a row picks its cells by the same
 * numbers. `reset` is there once something was changed, and puts them back.
 */
export function useTableColumns<Column extends string>(name: string | undefined, columns: readonly TableHeaderColumn<Column>[]) {
  const runtime = useOptionalShellRuntime()
  const here = useArrangedHere()
  const saved = !name ? undefined : here ? here.arranged.columns[name] : runtime?.config.styling.tableColumns?.[name]
  const others = columns.slice(1)
  const keys = others.map((column) => column.key as string)
  const order = arrangedKeys(keys, saved?.order)
  // One added after the order was saved isn't in it, so it still starts as the table says.
  const hidden = others
    .filter((column) => saved?.hidden.includes(column.key) || (column.startsHidden && !saved?.order.includes(column.key)))
    .map((column) => column.key as string)
  const shown = [0, ...order.filter((key) => !hidden.includes(key)).map((key) => keys.indexOf(key) + 1)]
  const write = !name
    ? undefined
    : here
      ? (next: TableColumns | undefined) => here.change((now) => ({ ...now, columns: withEntry(now.columns, name, next) }))
      : runtime
        ? (next: TableColumns | undefined) =>
            runtime.onConfigChange({
              ...runtime.config,
              styling: { ...runtime.config.styling, tableColumns: withEntry(runtime.config.styling.tableColumns, name, next) },
            })
        : undefined
  return {
    order,
    hidden,
    shown,
    save: write && ((next: TableColumns) => write(withOtherColumns(next, saved, keys))),
    reset: write && saved ? () => write(undefined) : undefined,
    /** The person's own, and nobody else's. */
    own: here !== null,
  }
}

function withEntry(all: Record<string, TableColumns> | undefined, name: string, next: TableColumns | undefined) {
  const { [name]: _gone, ...rest } = all ?? {}
  return next ? { ...rest, [name]: next } : rest
}

/** The order a list is in, and the ways to change it. */
type Sorting = {
  by: string
  direction: TableSortDirection
  onSort: (key: string) => void
  /** Back to the usual order. Left out while the list is in it. */
  onReset?: () => void
}

/**
 * The ⋮ at the end of a table's headings (Tyler, 31 Dec 2026: "Every table
 * should have a 3 dot dropdown here to hide/unhide and rearrange cols"). A
 * click on a column hides or shows it, and a drag moves it, for everybody who
 * runs the site, or for the person alone in an `ArrangedHereProvider`. Over
 * them it says what the list is sorted by, which a hidden column can't.
 */
export function TableColumnsMenu<Column extends string>({
  name,
  columns,
  arranged: { order, hidden, save, reset, own },
  noRoom,
  sorting,
  onHide,
}: {
  name: string
  columns: readonly TableHeaderColumn<Column>[]
  arranged: ReturnType<typeof useTableColumns>
  /** The ones the table has no room for. Left out, they are looked up as the menu opens. */
  noRoom?: readonly string[]
  sorting?: Sorting
  /** A column was hidden, which may be the one the table is sorted by. */
  onHide: (key: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [choosingSort, setChoosingSort] = React.useState(false)
  const [lookedUp, setLookedUp] = React.useState<readonly string[]>([])
  const cramped = noRoom ?? lookedUp
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  if (!save || !order.length) return null
  const labelOf = (key: string) => {
    const label = columns.find((column) => column.key === key)?.label
    return typeof label === "string" ? label : key
  }
  const sortable = sorting ? columns.filter((column) => column.sortable !== false) : []
  const SortArrow = sorting?.direction === "asc" ? ArrowUpIcon : ArrowDownIcon
  return (
    <FoldingMenu
      label="Columns"
      fit
      open={open}
      onOpenChange={(next) => {
        const heads = triggerRef.current?.closest("tr")?.querySelectorAll<HTMLElement>("[data-column-key]") ?? []
        setLookedUp([...heads].filter((head) => head.offsetWidth === 0).map((head) => head.dataset.columnKey!))
        setOpen(next)
        setChoosingSort(false)
      }}
      trigger={
        <Button ref={triggerRef} type="button" variant="ghost" size="icon-sm" aria-label="Choose the columns">
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      }
    >
      {sorting && sortable.length ? (
        <>
          <MenuSection
            label="Sorted by"
            value={sortable.some((column) => column.key === sorting.by) ? labelOf(sorting.by) : "The usual order"}
            open={choosingSort}
            onToggle={() => setChoosingSort(!choosingSort)}
          >
            <div className="-my-1 grid">
              {sortable.map((column) => {
                const on = column.key === sorting.by
                return (
                  <button key={column.key} type="button" aria-pressed={on} className={cn(dropdownRow, focusRingInset)} onClick={() => sorting.onSort(column.key)}>
                    <span className="mr-4">{column.label}</span>
                    {on ? <SortArrow aria-label={sorting.direction === "asc" ? "Lowest first" : "Highest first"} className="ml-auto size-4" /> : null}
                  </button>
                )
              })}
              {sorting.onReset ? (
                <button type="button" className={cn(dropdownRow, focusRingInset, "text-muted-foreground")} onClick={sorting.onReset}>
                  Back to the usual order
                </button>
              ) : null}
            </div>
          </MenuSection>
          <MenuLine />
        </>
      ) : null}
      <DragRows id={`columns-${name}`} order={order} onReorder={(next) => save({ order: next, hidden })}>
        {order.map((key) => {
          const shows = !hidden.includes(key)
          const waits = shows && cramped.includes(key)
          return (
            <DragRow
              key={key}
              id={key}
              drags
              aria-pressed={shows}
              onClick={() => {
                save({ order, hidden: shows ? [...hidden, key] : hidden.filter((other) => other !== key) })
                if (shows) onHide(key)
              }}
            >
              <span className={cn("mr-4", !shows && "text-muted-foreground")}>{labelOf(key)}</span>
              {waits ? <span className="mr-2 ml-auto text-xs text-muted-foreground">Needs more room</span> : null}
              <CheckIcon aria-hidden className={cn("size-4", !waits && "ml-auto", !shows && "invisible")} />
            </DragRow>
          )
        })}
      </DragRows>
      {reset ? (
        <>
          <MenuLine />
          <MenuAction icon={<Undo2Icon />} onClick={reset}>
            Put the columns back
            <span className="ml-auto pl-4 text-xs text-muted-foreground">{own ? "For you" : "For the whole site"}</span>
          </MenuAction>
        </>
      ) : null}
    </FoldingMenu>
  )
}
