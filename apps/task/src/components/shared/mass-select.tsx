import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ListChecksIcon } from "lucide-react"
import * as React from "react"

import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { RainbowEdge } from "@/components/shared/rainbow-edge"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { HOVER_ARROW } from "@/lib/layout/hover-arrow"
import { cn } from "@/lib/utils"

/**
 * Mass select on a three-column dashboard's middle list (UI standard,
 * "Three-column dashboards"; Tyler, 19 Oct 2026: "the mass select function as
 * well"). Project's `TaskList` and `TaskBulkMenu` are where these started.
 *
 * `MassSelectButton` sits in the dashboard's header, left of the search
 * (Tyler, 5 Nov 2026: "Move the mass select button to here"). Pressed, the
 * tick boxes appear and it reads "Hide select", which hides them again. The
 * caller clears the ticks when it turns off.
 *
 * `MassSelectChip` is the older place, beside the first column's heading,
 * shown while that heading is pointed at (`group/title` on the heading
 * cell). Lists an app drew for itself still use it until they move.
 */
export function MassSelectButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const label = on ? "Hide select" : "Select"
  return (
    <DashboardToolbarButton type="button" variant={on ? "secondary" : "ghost"} aria-pressed={on} aria-label={label} onClick={onToggle}>
      <ListChecksIcon className="size-4" />
      {/* The header is the container, as for Filter: on a narrow one the icon stays and the words go. */}
      <span className="@max-4xl:sr-only">{label}</span>
    </DashboardToolbarButton>
  )
}

export function MassSelectChip({
  on,
  onToggle,
}: {
  on: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      variant={on ? "secondary" : "outline"}
      size="xs"
      aria-pressed={on}
      onClick={onToggle}
      className={cn(
        "rounded-full",
        !on &&
          "opacity-0 group-hover/title:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      )}
    >
      {on ? "Hide select" : "Select"}
    </Button>
  )
}

export type SelectedMenuControls = {
  /** Steps into one of `pages`. */
  step: (page: string) => void
  /** Closes the menu, as a change does before it runs. */
  close: () => void
}

/**
 * The ticked rows as one "N selected" button in the middle header, left of
 * the search, with a 1px moving rainbow edge so the eye finds it; it holds
 * still for anyone whose device asks for less motion. Its menu holds the
 * screen's `main` rows (the most common change first, then rows that step
 * into one of `pages` with a back arrow), then Clear selection. Escape on a
 * page goes back; on the first page it closes.
 */
export function SelectedMenu({
  count,
  busy = false,
  main,
  pages,
  holdWhileBusy = false,
  contentClassName,
  onClear,
}: {
  count: number
  busy?: boolean
  main: (menu: SelectedMenuControls) => React.ReactNode
  pages: Record<string, { title: string; content: (menu: SelectedMenuControls) => React.ReactNode }>
  /** Nothing closes the menu or goes back while `busy`, for a page that asks a question and does the work itself. */
  holdWhileBusy?: boolean
  contentClassName?: string
  onClear: () => void
}) {
  const [open, setOpen] = React.useState(false)
  const [page, setPage] = React.useState<string | null>(null)
  const content = React.useRef<HTMLDivElement>(null)
  const cameFrom = React.useRef<string | null>(null)

  // A page change takes away the row that had focus, so focus moves into the
  // new page: its back row, or on the way back the row it was opened from.
  React.useEffect(() => {
    const from = cameFrom.current
    cameFrom.current = page
    if (from === page) return
    const target =
      page === null
        ? content.current?.querySelector<HTMLElement>(`[data-page="${from}"]`)
        : content.current?.querySelector<HTMLElement>("button")
    target?.focus()
  }, [page])

  const held = holdWhileBusy && busy
  function openChange(next: boolean) {
    if (!next && held) return
    setOpen(next)
    if (!next) setPage(null)
  }
  const controls: SelectedMenuControls = {
    step: setPage,
    // The work's own close, so it is never held.
    close: () => {
      setOpen(false)
      setPage(null)
    },
  }
  const current = page === null ? null : pages[page]

  return (
    <Popover open={open} onOpenChange={openChange}>
      <RainbowEdge>
        <PopoverTrigger asChild>
          <DashboardToolbarButton
            type="button"
            variant="outline"
            disabled={busy}
            // Inset, so the ring isn't cut off by the rainbow's edge.
            className="relative border-transparent bg-background hover:bg-muted focus-visible:ring-inset dark:bg-background"
          >
            {count.toLocaleString()} selected
            <ChevronDownIcon className="size-4 text-muted-foreground" />
          </DashboardToolbarButton>
        </PopoverTrigger>
      </RainbowEdge>
      <PopoverContent
        ref={content}
        align="end"
        className={cn("w-60 gap-0 p-1", contentClassName)}
        onEscapeKeyDown={(event) => {
          if (page === null) return
          event.preventDefault()
          if (!held) setPage(null)
        }}
      >
        {current ? (
          <>
            <SelectedMenuRow
              className="w-fit max-w-full font-medium"
              onClick={(event) => {
                // The second click of a double-click on the row that opened this page lands here.
                if (!held && event.detail < 2) setPage(null)
              }}
            >
              <ChevronLeftIcon className="size-4 text-muted-foreground" />
              {current.title}
            </SelectedMenuRow>
            <SelectedMenuSeparator />
            {current.content(controls)}
          </>
        ) : (
          <>
            {main(controls)}
            <SelectedMenuSeparator />
            <SelectedMenuRow
              onClick={() => {
                openChange(false)
                onClear()
              }}
            >
              Clear selection
            </SelectedMenuRow>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

/** A line across the menu between groups of rows. */
export function SelectedMenuSeparator() {
  return <div className="-mx-1 my-1 h-px bg-border" />
}

/** One line of the menu, drawn like the shell's dropdown items. */
export function SelectedMenuRow({
  page,
  className,
  children,
  onClick,
}: {
  /** The page it steps into, so it ends in an arrow and focus can come back to it. */
  page?: string
  className?: string
  children: React.ReactNode
  onClick: (event: React.MouseEvent) => void
}) {
  return (
    <button
      type="button"
      data-page={page}
      onClick={onClick}
      className={cn(
        "group/arrow flex w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground",
        className
      )}
    >
      {children}
      {page ? <ChevronRightIcon className={cn("ml-auto size-4 text-muted-foreground", HOVER_ARROW)} /> : null}
    </button>
  )
}
