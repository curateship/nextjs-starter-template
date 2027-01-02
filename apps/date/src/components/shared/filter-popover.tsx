import { ListFilterIcon } from "lucide-react"
import type * as React from "react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

/**
 * The Filter button of a three-column dashboard's middle header, and the
 * dropdown it opens (UI standard, "Three-column dashboards"). The screen fills
 * it with a row per filter (a label, then its Select) or a builder of its
 * own, and this frame adds Clear and the screen's save button ("Save as
 * view", or Contacts' "Save to segment"). Clear shows only while a filter is
 * set (Tyler's polish pick, 31 Dec 2026). A Group row joins it the day a
 * screen that groups moves onto it. The button counts the filters set, and in a
 * narrow header (`@max-3xl`) keeps its icon and drops its word.
 *
 * Project's `TaskFilterPopover` is the drawing this frame was taken from.
 */
export function FilterPopover({
  count,
  open,
  onOpenChange,
  onClear,
  save,
  contentClassName,
  children,
}: {
  /** How many filters are set, shown after the word. */
  count: number
  open?: boolean
  onOpenChange?: (open: boolean) => void
  onClear: () => void
  /** The save button beside Clear. */
  save: React.ReactNode
  /** Wider than the usual 20rem, for a builder rather than rows. */
  contentClassName?: string
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <DashboardToolbarButton
          type="button"
          variant="ghost"
          aria-label={count ? `Filter, ${count} set` : "Filter"}
        >
          <ListFilterIcon className="size-4" />
          <span className="in-data-[tight=true]:sr-only @max-3xl:sr-only">Filter</span>
          {count ? <span className="text-muted-foreground">{count}</span> : null}
        </DashboardToolbarButton>
      </PopoverTrigger>
      <PopoverContent align="end" className={cn("w-80 gap-0 p-0", contentClassName)}>
        {/* It scrolls on a short screen. The height goes on the scrolling box itself, never its root. */}
        <ScrollArea className="min-h-0" viewportClassName="max-h-(--radix-popover-content-available-height)">
          <div className="grid gap-3 p-3">
            {children}
            {count || save ? (
              <div className="grid auto-cols-fr grid-flow-col gap-2">
                {count ? (
                  <Button type="button" variant="outline" onClick={onClear}>
                    Clear
                  </Button>
                ) : null}
                {save}
              </div>
            ) : null}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
