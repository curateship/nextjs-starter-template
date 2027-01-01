import * as React from "react"
import { ChevronRightIcon, EllipsisVerticalIcon } from "lucide-react"

import {
  DropdownViews,
  DropdownViewsContent,
} from "@/components/shared/dropdown-view"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PopoverTrigger } from "@/components/ui/popover"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { cn } from "@/lib/utils"

/**
 * One line in the middle panel's ⋮: a picture, a word, and sometimes a quiet
 * detail such as the wallet in use, or chips such as the market's folders. It
 * is the height every dropdown's rows are, and an arrow shows only while it is pointed
 * at (Tyler, 1 Jan 2027, picking "The chart header's ⋮").
 */
export const MenuRow = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<"button"> & {
    icon: React.ReactNode
    label: string
    detail?: string
    /**
     * Names drawn as chips at the row's end, in place of `detail`. The first
     * shows, and a count such as "+1" stands for the rest, since the menu has
     * room for one.
     */
    chips?: readonly string[]
    /** Opens a view in the same menu, which the arrow at its end says. */
    opensView?: boolean
  }
>(({ icon, label, detail, chips, opensView, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    {...props}
    className={cn(
      dropdownRow,
      focusRingInset,
      "group/arrow gap-2 disabled:pointer-events-none disabled:opacity-50 aria-expanded:bg-accent",
      className
    )}
  >
    <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4">
      {icon}
    </span>
    <span className="shrink-0">{label}</span>
    {chips?.length ? (
      <span className="flex min-w-0 flex-1 items-center justify-end gap-1">
        <Badge variant="secondary" className="min-w-0 shrink justify-start">
          <span className="truncate">{chips[0]}</span>
        </Badge>
        {chips.length > 1 ? (
          <Badge variant="secondary">+{chips.length - 1}</Badge>
        ) : null}
      </span>
    ) : detail ? (
      <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">
        {detail}
      </span>
    ) : opensView ? (
      <span className="flex-1" />
    ) : null}
    {opensView ? (
      <ChevronRightIcon
        className={cn("size-4 shrink-0 text-muted-foreground", HOVER_ARROW)}
        aria-hidden
      />
    ) : null}
  </button>
))
MenuRow.displayName = "MenuRow"

/** A row of the ⋮ that opens a view in the menu's place. */
export type MiddleMenuView = Pick<
  React.ComponentProps<typeof MenuRow>,
  "icon" | "label" | "detail" | "chips"
> & {
  id: string
  /** `onBack` returns to the menu's rows. */
  content: (onBack: () => void) => React.ReactNode
}

/**
 * The ⋮ at the end of the dashboard's one middle header (Tyler, 7 Nov 2026:
 * "Move the close all into a 3 dotted dropdown in the middle header", then
 * "Move the wallet into the 3 dotted dropdown"), and since 8 Nov 2026 the
 * market's Folders and Pin to top, from the right panel that went. It is the
 * last thing in the header, as the Admin 3 panel design puts it.
 *
 * Wallet and Folders open as views in the menu's place, under a back arrow
 * (Tyler, 30 Dec 2026). Close all still opens its own box over the menu.
 * The box is one width for the rows and every view, so it never jumps (Tyler,
 * 30 Dec 2026: "the wallet and folder should keep teh same width").
 */
export function MiddleMenu({
  views = [],
  children,
}: {
  views?: readonly MiddleMenuView[]
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const [viewId, setViewId] = React.useState<string | null>(null)
  const [cameFrom, setCameFrom] = React.useState<string | null>(null)
  // Looked up on every render: Folders goes away with the market it is about.
  const view = views.find((one) => one.id === viewId)
  return (
    <DropdownViews
      open={open}
      onOpenChange={(next) => {
        // Put back to the rows as it opens, not as it closes, or the rows
        // would flash while the menu fades out.
        if (next) {
          setViewId(null)
          setCameFrom(null)
        }
        setOpen(next)
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="More for this dashboard"
              // The panel header nudges a ⋮ into the gaps beside it, so it
              // sits 24px from the icons before it (`DashboardCardHeader`).
              data-more-button=""
              className={cn("shrink-0 rounded-lg", open && "bg-muted")}
            >
              <EllipsisVerticalIcon className="size-4" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Wallet, Folders, Pin to top and Close all</TooltipContent>
      </Tooltip>
      <DropdownViewsContent
        align="end"
        aria-label={view?.label ?? "More for this dashboard"}
      >
        {view ? (
          view.content(() => {
            setCameFrom(view.id)
            setViewId(null)
          })
        ) : (
          <div className="grid p-1.5">
            {views.map((one) => (
              <MenuRow
                key={one.id}
                icon={one.icon}
                label={one.label}
                detail={one.detail}
                chips={one.chips}
                opensView
                autoFocus={cameFrom === one.id}
                onClick={() => setViewId(one.id)}
              />
            ))}
            {children}
          </div>
        )}
      </DropdownViewsContent>
    </DropdownViews>
  )
}
