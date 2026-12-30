import * as React from "react"
import { CheckIcon } from "lucide-react"

import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A record's fields as lines in the right panel: an icon and the name in
 * grey, then the value, with no box, divider or arrow (Tyler, 21 Dec 2026: "I
 * want to bring it out into the right panel. I want to list things like
 * this", of Travel's open activity). Copied from Travel's "property" look
 * (`apps/travel/src/components/travel/pick-rows.tsx`), because the shell's own
 * `pick-rows.tsx` draws the grey bordered rows of a ⋮ and an app never edits it.
 *
 * The value sits under its name in a narrow panel and beside it from 17.5rem,
 * by the panel's own width, never the screen's. The names' column is wider
 * than Travel's 7rem, so "Street address" and a site's own longer names fit on one
 * line, and it starts at a wider panel for the same reason.
 */
const PROPERTY_ROW =
  "grid min-h-9 w-full grid-cols-1 items-center gap-x-3 rounded-md px-2 py-1 text-left text-sm @[17.5rem]/details:grid-cols-[9.75rem_minmax(0,1fr)]"

/** How a value reads: grey for nothing there, amber for something missing, red for what blocks the save. */
export type PropertyTone = "plain" | "empty" | "missing" | "wrong"

const TONES: Record<PropertyTone, string> = {
  plain: "",
  empty: "text-muted-foreground/70",
  missing: "text-amber-700 dark:text-amber-300",
  wrong: "text-destructive",
}

type PropertyLook = {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
  tone?: PropertyTone
}

/** The box the lines sit in: it measures the panel, and lets a pointed-at line reach past its words. */
export function PropertyRows({ children }: { children: React.ReactNode }) {
  return <div className="@container/details -mx-2 grid">{children}</div>
}

function NameAndValue({ icon, label, value, tone = "plain" }: PropertyLook) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-2 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
        {icon}
        <span className="min-w-0 [overflow-wrap:anywhere]">{label}</span>
      </span>
      <span className={cn("flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]", TONES[tone])}>{value}</span>
    </>
  )
}

/** A line that only says something. */
export function PropertyFact(look: PropertyLook) {
  return (
    <div className={PROPERTY_ROW}>
      <NameAndValue {...look} />
    </div>
  )
}

/**
 * A line somebody asked to change: the old answer crossed out over the new
 * one, under the same icon and name as the record's own line. Every waiting
 * change is drawn with it: a person's page, a listing, a deal, a job and a
 * property (Tyler, 30 Dec 2026: "the spacing and font is all different size").
 *
 * An empty answer is the word "None". An old one is left out, so a line that
 * had nothing shows only what is new, and a new one reads in grey.
 */
export function PropertyChange({ icon, label, was, now }: Omit<PropertyLook, "value" | "tone"> & { was: React.ReactNode; now: React.ReactNode }) {
  return (
    <div className={cn(PROPERTY_ROW, "items-start")}>
      <NameAndValue
        icon={icon}
        label={label}
        value={
          <div className="grid min-w-0 flex-1 whitespace-pre-line">
            {was === "None" ? null : (
              <div className="min-w-0 text-muted-foreground line-through [&_img]:opacity-50">
                <span className="sr-only">Was: </span>
                {was}
              </div>
            )}
            <div className={cn("min-w-0", now === "None" && TONES.empty)}>
              <span className="sr-only">Now: </span>
              {now}
            </div>
          </div>
        }
      />
    </div>
  )
}

/** A line to click. */
export const PropertyButton = React.forwardRef<
  HTMLButtonElement,
  PropertyLook & { open?: boolean } & Omit<React.ComponentProps<"button">, "value">
>(function PropertyButton({ icon, label, value, tone, open = false, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(PROPERTY_ROW, "cursor-pointer hover:bg-muted", open && "bg-muted", focusRingInset, className)}
      {...props}
    >
      <NameAndValue icon={icon} label={label} value={value} tone={tone} />
    </button>
  )
})

/** A line whose choices drop at once: one click picks, and the current one is ticked. */
export function PropertyMenuRow({
  options,
  selected,
  onPick,
  empty,
  ...look
}: PropertyLook & {
  options: { value: string; label: React.ReactNode }[]
  selected: string
  onPick: (value: string) => void
  /** Said in the menu's place when there is nothing to choose, such as where to make the first one. */
  empty?: string
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <PropertyButton {...look} open={open} />
      </DropdownMenuTrigger>
      {/* As wide as its longest choice, from the line's left, not the line's whole width. */}
      <DropdownMenuContent align="start" collisionPadding={16} className="w-max max-w-[calc(100vw-2rem)] min-w-40">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} onSelect={() => option.value !== selected && onPick(option.value)}>
            {option.label}
            {option.value === selected ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
          </DropdownMenuItem>
        ))}
        {options.length === 0 && empty ? <p className="px-2 py-1.5 text-sm text-muted-foreground">{empty}</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * A line that opens a small box holding its own fields. `open` and
 * `onOpenChange` let something elsewhere open it, such as the footer's "Fix
 * the rating to save". `wide` is for a week of hours or a list of links.
 */
export function PropertyBoxRow({
  id,
  open: openFromOutside,
  onOpenChange,
  wide = false,
  children,
  ...look
}: PropertyLook & {
  /** The line's own id, for whatever scrolls to it before opening it. */
  id?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  wide?: boolean
  children: React.ReactNode
}) {
  const [ownOpen, setOwnOpen] = React.useState(false)
  const open = openFromOutside ?? ownOpen
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOwnOpen(next)
        onOpenChange?.(next)
      }}
    >
      <PopoverTrigger asChild>
        <PropertyButton {...look} id={id} open={open} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        collisionPadding={16}
        aria-label={look.label}
        onInteractOutside={keepOpenForInnerBoxes}
        className={cn("gap-0 p-0", wide ? "w-[min(26rem,calc(100vw-2rem))]" : "w-[min(20rem,calc(100vw-2rem))]")}
      >
        {/* The height goes on the scrolling box itself, never its root, or a tall box spills past the screen. */}
        <ScrollArea className="min-h-0" viewportClassName="max-h-(--radix-popover-content-available-height)">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 p-3">{children}</div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}

/** A value of words somebody typed: two lines at most, then cut with "…". */
export function PropertyText({ children }: { children: string }) {
  return <span className="line-clamp-2 min-w-0">{children}</span>
}

/** A picked value, on a light wash of its colour. `small` is for a column of a list. */
export function PropertyChip({
  className,
  small = false,
  children,
}: {
  className: string
  small?: boolean
  children: React.ReactNode
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-1",
        small ? "rounded-sm px-1.5 py-px text-xs" : "rounded-md px-2 py-0.5 text-sm",
        className
      )}
    >
      {children}
    </span>
  )
}
