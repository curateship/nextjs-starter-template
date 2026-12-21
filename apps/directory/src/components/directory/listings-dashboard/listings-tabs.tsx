import * as React from "react"
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { EllipsisVerticalIcon, GripVerticalIcon } from "lucide-react"

import { DashboardTabs } from "@/components/shared/dashboard-tabs"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { TabsCount } from "@/components/ui/tabs"
import { DIRECTORY_LISTING_STATUS_LABELS, type ListingStatus } from "@/lib/directory/listing-status"
import {
  LISTINGS_SECTION_LABELS,
  LISTINGS_TABS_SHOWN,
  type ListingsTab,
  type ListingsTabSection,
} from "@/lib/directory/listings-dashboard-search"
import { cn } from "@/lib/utils"

const isStatus = (tab: ListingsTab): tab is ListingStatus => tab in DIRECTORY_LISTING_STATUS_LABELS

const labelOf = (tab: ListingsTab) => (isStatus(tab) ? DIRECTORY_LISTING_STATUS_LABELS[tab] : LISTINGS_SECTION_LABELS[tab])

export type ListingsTabsApi = {
  /** Every listing by status, and the pill of each other tab. Null while read. */
  counts: (Record<ListingsTabSection, number> & { listingStatuses: Record<ListingStatus, number> }) | null
  /** Every tab in the site's order: the first six are tabs, and the ⋮ holds them all. */
  order: ListingsTab[]
  /** Unset while the site's saved order is read, or could not be: the rows only open then. */
  onReorder?: (order: ListingsTab[]) => void
  /** Opens a tab: a status opens Listings on it, another opens its own row. */
  onPick: (tab: ListingsTab) => void
}

const Context = React.createContext<ListingsTabsApi | null>(null)

export function ListingsTabsProvider({ value, children }: { value: ListingsTabsApi; children: React.ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}

/**
 * The tabs that start the header of Listings and of the twelve rows that
 * moved under it (Tyler, 4 Dec 2026: "All these should be moved from the
 * dashboard links to the listings tabs", and 21 Dec 2026: "move all these into
 * the dropdown as well").
 *
 * - **Six tabs show**, and the ⋮ after them lists every one, the six first
 *   and a line under them. Rows drag into any order there, so what is dragged
 *   above the line becomes a tab (Tyler, 21 Dec 2026: "have 6 tabs shown and I
 *   want to be able to drag and drop the orders"). The order is the site's.
 * - **A tab from below the line** that is showing is drawn as a seventh, so
 *   the header still says where you are.
 * - **The ⋮ stays put** when a narrow header has the tabs scroll sideways.
 *
 * Every one of the thirteen headers draws the same row, so switching never
 * moves it.
 *
 * Listings hands in its own status counts, which follow its search and
 * category. The others show the site's whole counts. A row's own count is the
 * Dashboards block's old pill: what is waiting, every pair, every listing
 * that needs work, every guide, saved list, deal and award, and the
 * placements running.
 */
export function ListingsTabs({
  value,
  statusCounts,
  onStatus,
}: {
  value: ListingsTab
  /** Listings' own counts for its search and category. */
  statusCounts?: Record<ListingStatus, number>
  /** Listings changes its own status in place, keeping its search. */
  onStatus?: (status: ListingStatus) => void
}) {
  const api = React.useContext(Context)
  const statuses = statusCounts ?? api?.counts?.listingStatuses
  const order = api?.order ?? []
  const shown = order.slice(0, LISTINGS_TABS_SHOWN)
  if (!shown.includes(value)) shown.push(value)
  const countOf = (tab: ListingsTab) => (isStatus(tab) ? statuses?.[tab] : api?.counts?.[tab])
  const pick = (tab: ListingsTab) => {
    if (onStatus && isStatus(tab)) onStatus(tab)
    else api?.onPick(tab)
  }
  // Each row draws its own header, so a narrow header's strip starts
  // scrolled to its first tab. Scroll the picked tab into sight, and again
  // whenever the strip's box changes size: the header is drawn before its
  // panel settles on a width, and a scroll made then is lost.
  const strip = React.useRef<HTMLSpanElement>(null)
  React.useEffect(() => {
    const tab = strip.current?.querySelector('[role="tab"][data-state="active"]')
    const viewport = tab?.closest('[data-slot="scroll-area-viewport"]')
    if (!tab || !viewport) return
    const watch = new ResizeObserver(() => tab.scrollIntoView({ block: "nearest", inline: "nearest" }))
    watch.observe(viewport)
    return () => watch.disconnect()
  }, [value])
  return (
    <span ref={strip} className="contents">
      <PanelReopenButton side="left" label="Show the page" />
      {/* Straight in the header, as the CRM's Broadcasts and Sequences
          tabs are, so their line sits on its bottom line. As wide as its
          tabs, so the ⋮ follows the last one, and the first thing to give
          way when the header is narrow. */}
      <DashboardTabs
        className="flex-[0_100_auto]"
        value={value}
        onValueChange={(next) => pick(next as ListingsTab)}
        tabs={shown.map((tab) => ({ value: tab, label: labelOf(tab), count: countOf(tab) }))}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label="More for listings" data-listings-tabs="" className="shrink-0">
            <EllipsisVerticalIcon className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-52">
          <TabRows order={order} countOf={countOf} onPick={pick} onReorder={api?.onReorder} />
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}

/** The ⋮'s rows, dragged as the Dashboards block's own ⋮ drags its rows (`block-card.tsx`). */
function TabRows({
  order,
  countOf,
  onPick,
  onReorder,
}: {
  order: ListingsTab[]
  countOf: (tab: ListingsTab) => number | undefined
  onPick: (tab: ListingsTab) => void
  onReorder?: (order: ListingsTab[]) => void
}) {
  const dragged = React.useRef(false)
  // The pointer only: the menu's own keys move between rows and press one.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))
  // Letting go also clicks the row, which must not open it.
  const settle = () => {
    window.setTimeout(() => {
      dragged.current = false
    }, 0)
  }
  const end = ({ active, over }: DragEndEvent) => {
    settle()
    const from = order.indexOf(active.id as ListingsTab)
    const to = over ? order.indexOf(over.id as ListingsTab) : -1
    if (from >= 0 && to >= 0 && from !== to) onReorder?.(arrayMove(order, from, to))
  }
  return (
    <DndContext
      id="listings-tab-rows"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => {
        dragged.current = true
      }}
      onDragCancel={settle}
      onDragEnd={end}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        {order.map((tab, index) => (
          <React.Fragment key={tab}>
            {index === LISTINGS_TABS_SHOWN ? <DropdownMenuSeparator /> : null}
            <TabRow tab={tab} count={countOf(tab)} dragged={dragged} drags={onReorder !== undefined} onPick={() => onPick(tab)} />
          </React.Fragment>
        ))}
      </SortableContext>
    </DndContext>
  )
}

function TabRow({
  tab,
  count,
  dragged,
  drags,
  onPick,
}: {
  tab: ListingsTab
  count: number | undefined
  dragged: React.RefObject<boolean>
  drags: boolean
  onPick: () => void
}) {
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: tab, disabled: !drags })
  return (
    <DropdownMenuItem
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("touch-none", isDragging && "relative z-10 bg-accent")}
      // Only the pointer handlers: the drag's own role and tab stop would
      // take the row's place in the menu for a screen reader.
      {...listeners}
      onSelect={(event) => {
        if (dragged.current) event.preventDefault()
        else onPick()
      }}
    >
      {drags ? <GripVerticalIcon aria-hidden className="-ml-1 size-3.5 text-muted-foreground/60" /> : null}
      {labelOf(tab)}
      {count === undefined ? null : <TabsCount className="ml-auto">{count.toLocaleString()}</TabsCount>}
    </DropdownMenuItem>
  )
}
