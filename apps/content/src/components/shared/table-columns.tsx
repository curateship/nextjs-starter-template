import * as React from "react"
import { CheckIcon, EllipsisVerticalIcon } from "lucide-react"

import { DragRow, DragRows } from "@/components/shared/drag-rows"
import { FoldingMenu } from "@/components/shared/folding-menu"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { Button } from "@/components/ui/button"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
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
 * A table's columns as the site's admin arranged them, or the person in an
 * `ArrangedHereProvider`. The first is the row's name, which is always first and always there. `shown` is which of the
 * table's own columns to draw, in order; a row picks its cells by the same
 * numbers.
 */
export function useTableColumns<Column extends string>(name: string | undefined, columns: readonly TableHeaderColumn<Column>[]) {
  const runtime = useOptionalShellRuntime()
  const here = useArrangedHere()
  const saved = !name ? undefined : here ? here.arranged.columns[name] : runtime?.config.styling.tableColumns?.[name]
  const keys = columns.slice(1).map((column) => column.key as string)
  const order = arrangedKeys(keys, saved?.order)
  const hidden = keys.filter((key) => saved?.hidden.includes(key))
  const shown = [0, ...order.filter((key) => !hidden.includes(key)).map((key) => keys.indexOf(key) + 1)]
  const save = !name
    ? undefined
    : here
      ? (next: TableColumns) => here.change((now) => ({ ...now, columns: { ...now.columns, [name]: next } }))
      : runtime
        ? (next: TableColumns) =>
            runtime.onConfigChange({
              ...runtime.config,
              styling: { ...runtime.config.styling, tableColumns: { ...runtime.config.styling.tableColumns, [name]: next } },
            })
        : undefined
  return { order, hidden, shown, save }
}

/**
 * The ⋮ at the end of a table's headings (Tyler, 31 Dec 2026: "Every table
 * should have a 3 dot dropdown here to hide/unhide and rearrange cols"). A
 * click on a column hides or shows it, and a drag moves it, for everybody who
 * runs the site, or for the person alone in an `ArrangedHereProvider`.
 */
export function TableColumnsMenu<Column extends string>({
  name,
  columns,
  arranged: { order, hidden, save },
  onHide,
}: {
  name: string
  columns: readonly TableHeaderColumn<Column>[]
  arranged: ReturnType<typeof useTableColumns>
  /** A column was hidden, which may be the one the table is sorted by. */
  onHide: (key: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  /** The ones the table has no room for as it stands. */
  const [cramped, setCramped] = React.useState<string[]>([])
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  if (!save || !order.length) return null
  const labelOf = (key: string) => {
    const label = columns.find((column) => column.key === key)?.label
    return typeof label === "string" ? label : key
  }
  return (
    <FoldingMenu
      label="Columns"
      fit
      open={open}
      onOpenChange={(next) => {
        const heads = triggerRef.current?.closest("tr")?.querySelectorAll<HTMLElement>("[data-column-key]") ?? []
        setCramped([...heads].filter((head) => head.offsetWidth === 0).map((head) => head.dataset.columnKey!))
        setOpen(next)
      }}
      trigger={
        <Button ref={triggerRef} type="button" variant="ghost" size="icon-sm" aria-label="Choose the columns">
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      }
    >
      <DragRows id={`columns-${name}`} order={order} onReorder={(next) => save({ order: next, hidden })}>
        {order.map((key) => {
          const shows = !hidden.includes(key)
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
              {shows && cramped.includes(key) ? <span className="mr-2 ml-auto text-xs text-muted-foreground">Needs more room</span> : null}
              <CheckIcon aria-hidden className={cn("size-4", !cramped.includes(key) && "ml-auto", !shows && "ml-auto invisible")} />
            </DragRow>
          )
        })}
      </DragRows>
    </FoldingMenu>
  )
}
