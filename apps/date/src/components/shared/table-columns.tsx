import * as React from "react"
import { CheckIcon, EllipsisVerticalIcon } from "lucide-react"

import { DragRow, DragRows } from "@/components/shared/drag-rows"
import { FoldingMenu } from "@/components/shared/folding-menu"
import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import { useOptionalShellRuntime } from "@/components/shell/shell-layout"
import { Button } from "@/components/ui/button"
import type { TableColumns } from "@/lib/layout/styling-values"
import { cn } from "@/lib/utils"

/** Every key in the saved order. One added since then stands where the table itself puts it. */
export function arrangedKeys(own: readonly string[], saved: readonly string[] | undefined): string[] {
  const order = [...new Set(saved)].filter((key) => own.includes(key))
  own.forEach((key, index) => {
    if (!order.includes(key)) order.splice(Math.min(index, order.length), 0, key)
  })
  return order
}

/**
 * A table's columns as the site's admin arranged them. The first is the
 * row's name, which is always first and always there. `shown` is which of the
 * table's own columns to draw, in order; a row picks its cells by the same
 * numbers.
 */
export function useTableColumns<Column extends string>(name: string | undefined, columns: readonly TableHeaderColumn<Column>[]) {
  const runtime = useOptionalShellRuntime()
  const saved = name ? runtime?.config.styling.tableColumns?.[name] : undefined
  const keys = columns.slice(1).map((column) => column.key as string)
  const order = arrangedKeys(keys, saved?.order)
  const hidden = keys.filter((key) => saved?.hidden.includes(key))
  const shown = [0, ...order.filter((key) => !hidden.includes(key)).map((key) => keys.indexOf(key) + 1)]
  const save =
    runtime && name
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
 * runs the site.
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
