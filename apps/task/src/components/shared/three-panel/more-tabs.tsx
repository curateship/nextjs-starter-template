import * as React from "react"
import { EllipsisVerticalIcon } from "lucide-react"

import { DashboardTabs, useDashboardTabStyle } from "@/components/shared/dashboard-tabs"
import { DragRow, DragRows } from "@/components/shared/drag-rows"
import { FoldingMenu, MenuLine } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import { TabsCount } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { cn } from "@/lib/utils"

export type MoreTab<Key extends string> = { key: Key; label: string; count?: number }

/** The ⋮ and the space before it. */
const DOTS_PX = 40

/**
 * How wide a row of tabs may be and how wide each tab is, measured on unseen
 * copies, since the counts and the site's font change. Null before that.
 */
export function useTabWidths(contents: string) {
  const roomRef = React.useRef<HTMLDivElement>(null)
  const rulerRef = React.useRef<HTMLDivElement>(null)
  const [widths, setWidths] = React.useState<{ room: number; tabs: number[] } | null>(null)
  useEffectBeforePaint(() => {
    const room = roomRef.current
    const ruler = rulerRef.current
    if (!room || !ruler || typeof ResizeObserver === "undefined") return
    const measure = () => {
      // Shut away, such as the other tab on a phone.
      if (room.clientWidth === 0) return
      setWidths({ room: room.clientWidth, tabs: [...ruler.children].map((copy) => (copy as HTMLElement).offsetWidth) })
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(room)
    watch.observe(ruler)
    return () => watch.disconnect()
  }, [contents])
  return { roomRef, rulerRef, widths }
}

/**
 * The first of the `wanted` tabs that have room, and always the one showing:
 * the rest are in the ⋮, so no tab is ever cut in half.
 */
export function tabsThatFit<Tab>(
  tabs: readonly Tab[],
  wanted: readonly Tab[],
  current: Tab | undefined,
  measured: { room: number; tabs: number[] } | null
): readonly Tab[] {
  const withCurrent = (list: readonly Tab[]) => (current && !list.includes(current) ? [...list, current] : list)
  if (!measured) return withCurrent(wanted)
  const total = (list: readonly Tab[]) => list.reduce((sum, tab) => sum + (measured.tabs[tabs.indexOf(tab)] ?? 0), 0)
  let drawn = wanted
  while (drawn.length > 0 && total(withCurrent(drawn)) > measured.room) drawn = drawn.slice(0, -1)
  return withCurrent(drawn)
}

/**
 * The tabs that start a list's header when there are more lists than the
 * header shows (Tyler, 21 Dec 2026: "have 6 tabs shown and I want to be able to
 * drag and drop the orders").
 *
 * - **The first `shown`** of the site's order are tabs, as many as have room.
 * - **The ⋮ after them** lists every one, with a line under the ones that are
 *   tabs. Rows drag into any order there, so what is dragged above the line
 *   becomes a tab.
 * - **A tab from below the line,** or one there is no room for, is drawn after
 *   the others while it is showing, so the header still says where you are.
 *
 * Every list under it draws the same row, so switching never moves it.
 */
export function MoreTabs<Key extends string>({
  id,
  value,
  tabs,
  shown,
  menuLabel,
  onPick,
  onReorder,
}: {
  /** Names the drag area, the same on the server and in the browser. */
  id: string
  value: Key
  /** Every tab, in the site's order. */
  tabs: readonly MoreTab<Key>[]
  /** How many are tabs when there is room. */
  shown: number
  /** Read out by screen readers, such as "More for people". */
  menuLabel: string
  onPick: (key: Key) => void
  /** Left out while the site's saved order is not read: the rows only open then. */
  onReorder?: (order: Key[]) => void
}) {
  const [open, setOpen] = React.useState(false)
  const underline = useDashboardTabStyle() === "underline"
  const { roomRef, rulerRef, widths } = useTabWidths(tabs.map((tab) => `${tab.label}${tab.count ?? ""}`).join("|"))

  const current = tabs.find((tab) => tab.key === value)
  const drawn = tabsThatFit(tabs, tabs.slice(0, shown), current, widths && { ...widths, room: widths.room - DOTS_PX })

  const pick = (key: Key) => {
    setOpen(false)
    onPick(key)
  }
  return (
    // The header reads how much room every tab would take (`crm-row.tsx`).
    <div ref={roomRef} data-tabs-room="" className="relative flex min-w-0 flex-1 items-center self-stretch">
      <DashboardTabs
        className="flex-[0_1_auto]"
        value={value}
        onValueChange={(next) => onPick(next as Key)}
        tabs={drawn.map((tab) => ({ value: tab.key, label: tab.label, count: tab.count }))}
      />
      <Tooltip>
        <FoldingMenu
          label={menuLabel}
          align="start"
          fit
          open={open}
          onOpenChange={setOpen}
          trigger={
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon" aria-label={menuLabel} className="ml-2 shrink-0">
                <EllipsisVerticalIcon className="size-4" />
              </Button>
            </TooltipTrigger>
          }
        >
          <DragRows id={id} order={tabs.map((tab) => tab.key)} onReorder={onReorder}>
            {tabs.map((tab, index) => (
              <React.Fragment key={tab.key}>
                {index === shown ? <MenuLine /> : null}
                <DragRow
                  id={tab.key}
                  drags={onReorder !== undefined}
                  lit={tab.key === value}
                  aria-current={tab.key === value ? "true" : undefined}
                  onClick={() => pick(tab.key)}
                >
                  <span className="mr-6">{tab.label}</span>
                  {tab.count === undefined ? null : <TabsCount className="ml-auto">{tab.count.toLocaleString()}</TabsCount>}
                </DragRow>
              </React.Fragment>
            ))}
          </DragRows>
        </FoldingMenu>
        <TooltipContent>Every tab, and the lists that are not tabs</TooltipContent>
      </Tooltip>
      <div aria-hidden inert className="absolute inset-x-0 top-0 h-0 overflow-hidden">
        <div ref={rulerRef} data-tabs-ruler={shown} className="invisible flex w-max text-sm font-medium whitespace-nowrap">
          {tabs.map((tab) => (
            // The space between two tabs is counted with each one.
            <span key={tab.key} className={cn("inline-flex items-center gap-1.5", underline ? "pr-5" : "px-3")}>
              {tab.label}
              {tab.count === undefined ? null : <TabsCount>{tab.count.toLocaleString()}</TabsCount>}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
