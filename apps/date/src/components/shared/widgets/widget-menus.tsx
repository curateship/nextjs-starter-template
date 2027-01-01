import * as React from "react"
import { CheckIcon, Columns3Icon, EllipsisVerticalIcon, LayoutGridIcon, PlusIcon, SquareIcon } from "lucide-react"

import { MenuBand, MenuChoiceRow } from "@/components/shared/notes/menu-views"
import { keepOpenForInnerBoxes, PickGroup, PickMenuRow } from "@/components/shared/notes/pick-rows"
import { MenuFooterButton } from "@/components/shared/notes/tabbed-menu"
import { useShowLeftPanel } from "@/components/shared/three-panels"
import { useWidgetMenuOptions } from "@/components/shared/widgets/widget-card"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ErrorRow } from "@/components/ui/error-row"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  BOTTOM_ROW_COLUMNS,
  noWidgetsText,
  offeredWidgets,
  placeWidget,
  setRowColumns,
  TOP_ROW_COLUMNS,
  type WidgetLayout,
  type WidgetRowName,
  type WidgetSource,
} from "@/lib/admin-dashboard/overview-widgets"
import { plural } from "@/lib/format/plural"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** The value a spot's list uses for Empty; never a widget id, which has no spaces. */
const EMPTY = "empty spot"

const ROW_TITLES: Record<WidgetRowName, string> = { top: "Top row", bottom: "Bottom row" }

function columnsLabel(columns: number) {
  if (columns === 0) return "None"
  return `${columns} ${plural(columns, "column")}`
}

/** Every widget on the dashboard now, for marking the ones a pick would move. */
function placedIds(layout: WidgetLayout) {
  return new Set([...layout.top.spots, ...layout.bottom.spots].filter((id): id is string => id !== null))
}

/**
 * The Widgets tab of a dashboard's ⋮, after Plans on Admin (Tyler, 8 Nov
 * 2026: "Move the widgets into the right panel dropdown beside plans"). It
 * sets each row's columns, then which widget sits in each spot. Every pick
 * saves on its own, with no Save button, as every tabbed menu in the design.
 * With no widgets to offer, the spots are left out and it says so.
 */
export function WidgetSettings({
  layout,
  error,
  onRetry,
  onChange,
  flat = false,
  ...source
}: WidgetSource & {
  /** The flat ⋮ look: headings that fold, and each row's choices in the same box. */
  flat?: boolean
  /** Null while it is read, or when the read failed. */
  layout: WidgetLayout | null
  error: string | null
  onRetry: () => void
  onChange: (layout: WidgetLayout) => void
}) {
  if (!layout) {
    return error ? (
      <ErrorRow message={error} onRetry={onRetry} className="py-4" />
    ) : (
      <p className="p-3 text-sm text-muted-foreground">Reading…</p>
    )
  }
  const choices = offeredWidgets(source)
  const labelOf = (id: string | null) => choices.find((choice) => choice.id === id)?.label
  const spotOptions = [
    { value: EMPTY, label: "Empty" },
    ...choices.map((choice) => ({ value: choice.id, label: choice.label })),
  ]
  const rows: WidgetRowName[] = layout.bottom.columns > 0 ? ["top", "bottom"] : ["top"]
  const columnsRow = (name: WidgetRowName) => ({
    label: ROW_TITLES[name],
    value: columnsLabel(layout[name].columns),
    empty: layout[name].columns === 0,
    options: (name === "top" ? TOP_ROW_COLUMNS : BOTTOM_ROW_COLUMNS).map((columns) => ({ value: String(columns), label: columnsLabel(columns) })),
    selected: String(layout[name].columns),
    onPick: (value: string) => onChange(setRowColumns(layout, name, Number(value))),
  })
  const spotRow = (name: WidgetRowName, id: string | null, index: number) => ({
    value: labelOf(id) ?? "Empty",
    empty: !id,
    options: spotOptions,
    selected: id ?? EMPTY,
    onPick: (value: string) => onChange(placeWidget(layout, name, index, value === EMPTY ? null : value)),
  })
  const none = choices.length === 0
  if (flat) {
    return (
      <div className="grid">
        <MenuBand storageId="widget-settings-rows" icon={<LayoutGridIcon />} title="Rows">
          <MenuChoiceRow id="widgets top" icon={<Columns3Icon />} {...columnsRow("top")} />
          <MenuChoiceRow id="widgets bottom" icon={<Columns3Icon />} {...columnsRow("bottom")} />
        </MenuBand>
        {none ? <p className="px-4 py-3 text-sm text-muted-foreground">{noWidgetsText(source)}</p> : null}
        {(none ? [] : rows).map((name) => (
          <MenuBand key={name} storageId={`widget-settings-${name}-row`} icon={<LayoutGridIcon />} title={ROW_TITLES[name]}>
            {layout[name].spots.map((id, index) => (
              <MenuChoiceRow
                key={index}
                id={`widgets ${name} ${index}`}
                icon={<SquareIcon />}
                label={`Spot ${index + 1}`}
                {...spotRow(name, id, index)}
              />
            ))}
          </MenuBand>
        ))}
      </div>
    )
  }
  return (
    <div className="grid gap-3 p-3">
      <PickGroup title="Rows">
        <PickMenuRow {...columnsRow("top")} />
        <PickMenuRow {...columnsRow("bottom")} />
      </PickGroup>
      {none ? <p className="px-1 text-sm text-muted-foreground">{noWidgetsText(source)}</p> : null}
      {(none ? [] : rows).map((name) => (
        <PickGroup key={name} title={ROW_TITLES[name]}>
          {layout[name].spots.map((id, index) => (
            <PickMenuRow key={index} label={`Spot ${index + 1}`} {...spotRow(name, id, index)} />
          ))}
        </PickGroup>
      ))}
    </div>
  )
}

/** Where a widget sits: its row and its spot in the row. */
export type Spot = { row: WidgetRowName; index: number }

/**
 * Opens the page's widget settings: the Widgets tab of the left panel's ⋮.
 * The dashboard that holds that ⋮ provides it; a widget's ⋮ has no Manage
 * widgets row without it.
 */
const ManageWidgets = React.createContext<(() => void) | null>(null)

export const ManageWidgetsProvider = ManageWidgets.Provider

/**
 * A widget's ⋮, at the heading's right end and always shown (Tyler, 8 Nov
 * 2026: "put the 3 dots icon always appear on widgets"). It holds the
 * widget's own options, handed over with `WidgetMenuOptions` (a Filter's
 * groups, a graph's period and dates), then, under a line, Manage widgets,
 * which shows the left panel and opens its ⋮ at Widgets, where widgets are
 * swapped, placed and removed (Tyler, 10 Nov 2026: "remove the widget
 * management out of the widget itself", then "replace delete widget with
 * 'Manage widgets' link that opens up the left top header widget tab").
 */
export function WidgetMenu({ title }: { title: string }) {
  const [open, setOpen] = React.useState(false)
  // Set by Manage widgets: the keyboard is not sent back to this ⋮, which
  // would count as a press outside the left ⋮ it opens and shut it again.
  const handingOver = React.useRef(false)
  const options = useWidgetMenuOptions()
  const manage = React.useContext(ManageWidgets)
  const showLeft = useShowLeftPanel()
  if (!options && !manage) return null
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`More for ${title}`}
          className={cn("ml-auto shrink-0 text-muted-foreground", open && "bg-muted text-foreground")}
        >
          <EllipsisVerticalIcon className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        aria-label={`More for ${title}`}
        onInteractOutside={keepOpenForInnerBoxes}
        onCloseAutoFocus={(event) => {
          if (!handingOver.current) return
          handingOver.current = false
          event.preventDefault()
        }}
        // 18rem, then 30% narrower (Tyler, 10 Nov 2026: "reduce the widgets
        // dropdown by 30%").
        className="w-[12.6rem] gap-0 p-0"
      >
        {options ? (
          <ScrollArea className="min-h-0" viewportClassName="max-h-[min(60vh,28rem)]">
            {options}
          </ScrollArea>
        ) : null}
        {manage ? (
          <div className={cn("p-1.5", options && "border-t")}>
            <MenuFooterButton
              icon={<LayoutGridIcon />}
              onClick={() => {
                handingOver.current = true
                setOpen(false)
                showLeft?.()
                // The left panel may have been shut, or behind its pill on a
                // narrow screen: its ⋮ opens once it is drawn.
                requestAnimationFrame(() => requestAnimationFrame(manage))
              }}
            >
              Manage widgets
            </MenuFooterButton>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/**
 * An empty spot, pressed to put a widget right there (Tyler, 8 Nov 2026:
 * "This part should be clickable to add a widget right there"). On a
 * dashboard with no widgets to offer it is only the dashed box saying so,
 * with nothing to press.
 */
export function EmptySpot({
  layout,
  spot,
  onChange,
  ...source
}: WidgetSource & {
  layout: WidgetLayout
  spot: Spot
  onChange: (layout: WidgetLayout) => void
}) {
  const [open, setOpen] = React.useState(false)
  if (offeredWidgets(source).length === 0) {
    return (
      <div className="grid min-h-32 place-items-center rounded-[var(--shell-widget-radius,1rem)] border border-dashed p-4 text-sm text-muted-foreground">
        {noWidgetsText(source)}
      </div>
    )
  }
  // The menu hangs from the words in the middle, not from the whole box. A
  // spot in a one-row Overview is as tall as the screen, and a menu hung from
  // it had no room above or below, so it opened off the top of the screen
  // (25 Nov 2026). The whole box still opens it.
  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <div
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(true)
        }}
        className={cn(
          "grid min-h-32 cursor-pointer place-items-center rounded-[var(--shell-widget-radius,1rem)] border border-dashed p-4 text-sm text-muted-foreground hover:bg-muted/40 hover:text-foreground",
          open && "bg-muted/40 text-foreground"
        )}
      >
        <DropdownMenuTrigger asChild>
          <button type="button" className={cn("flex items-center gap-2 rounded-md px-2 py-1", focusRingInset)}>
            <PlusIcon className="size-4" />
            Add a widget
          </button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent align="center" collisionPadding={16} className="max-h-[min(60vh,24rem)] w-max min-w-60">
        <WidgetChoices source={source} layout={layout} current={null} onPick={(id) => onChange(placeWidget(layout, spot.row, spot.index, id))} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Every widget there is. The one in this spot is ticked; one already shown
 * elsewhere says so, and picking it moves it here.
 */
function WidgetChoices({
  source,
  layout,
  current,
  onPick,
}: {
  source: WidgetSource
  layout: WidgetLayout
  current: string | null
  onPick: (id: string) => void
}) {
  const placed = placedIds(layout)
  return (
    <>
      {offeredWidgets(source).map((choice) => {
        const Icon = choice.icon
        return (
          // One line a row: the menu is as wide as its longest name and
          // note (Tyler, 8 Nov 2026: "fix the spacing issue", where names
          // and "Moves here" wrapped).
          <DropdownMenuItem
            key={choice.id}
            className="whitespace-nowrap"
            onSelect={() => choice.id !== current && onPick(choice.id)}
          >
            <Icon className="size-4" />
            {choice.label}
            {choice.id === current ? (
              <CheckIcon className="ml-auto size-4" aria-label="Picked" />
            ) : placed.has(choice.id) ? (
              <span className="ml-auto shrink-0 pl-4 text-xs text-muted-foreground">Moves here</span>
            ) : null}
          </DropdownMenuItem>
        )
      })}
    </>
  )
}
