import * as React from "react"
import { EllipsisVerticalIcon, GripVerticalIcon } from "lucide-react"

import { FoldingMenu } from "@/components/shared/folding-menu"
import { Button } from "@/components/ui/button"
import { TabsCount } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

/**
 * A ⋮ that holds plain rows, with no settings in it: the ⋮ after the tabs of
 * Listings and People, and the ⋮ of a record that has only actions. It is the
 * shell's `FoldingMenu`, as wide as its longest row, as the UI standard's
 * "The one dropdown look" asks, with a tooltip on its button.
 */
export function DotsMenu({
  label,
  hint = label,
  align = "start",
  children,
  ...trigger
}: {
  /** Read out by screen readers, such as "More for people". */
  label: string
  /** The button's tooltip, when it says more than the label. */
  hint?: string
  align?: "start" | "end"
  /** Handed a function that closes the menu, for a row that was picked. */
  children: (close: () => void) => React.ReactNode
} & { "data-listings-tabs"?: string; "data-more-button"?: string }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Tooltip>
      <FoldingMenu
        label={label}
        align={align}
        fit
        open={open}
        onOpenChange={setOpen}
        trigger={
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label={label} className="shrink-0" {...trigger}>
              <EllipsisVerticalIcon className="size-4" />
            </Button>
          </TooltipTrigger>
        }
      >
        {children(() => setOpen(false))}
      </FoldingMenu>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )
}

/** One list in the ⋮ after the tabs: its name, and its count in a grey pill. `grip` shows it can be dragged. */
export function TabsMenuRow({
  label,
  count,
  grip = false,
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "children"> & { label: string; count?: number; grip?: boolean }) {
  return (
    <Button
      type="button"
      variant="ghost"
      className={cn("w-full justify-start text-[13px] font-normal", className)}
      {...props}
    >
      {grip ? <GripVerticalIcon aria-hidden className="-ml-1 size-3.5 text-muted-foreground/60" /> : null}
      <span className="mr-6">{label}</span>
      {count === undefined ? null : <TabsCount className="ml-auto">{count.toLocaleString()}</TabsCount>}
    </Button>
  )
}
