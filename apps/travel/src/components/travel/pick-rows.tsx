import * as React from "react"
import { CheckIcon, ChevronRightIcon } from "lucide-react"

import { DayChoices } from "@/components/travel/day-choices"
import { OneLine } from "@/components/travel/one-line"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { PROPERTY_ROW } from "@/lib/travel/property-row"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

/**
 * Copied from Project (`apps/project/src/components/project/pick-rows.tsx`) for
 * the Admin 3 panel design on Travel's menus (Tyler, 6 Nov 2026: "Look at the
 * serttings dropdown, its not ui standard for example. fix them all").
 *
 * A titled group of rows in one bordered list, as Tyler drew the task's ⋮
 * General tab on 6 Nov 2026 (`assets/pasted-image-1793985847218883000.png`):
 * a small muted heading, then the rows with a line between each. `after`
 * sits under the list, such as a hand-over's note.
 */
export function PickGroup({ title, after, children }: { title: string; after?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="grid gap-2" aria-label={title}>
      <h3 className="px-0.5 text-sm font-medium text-muted-foreground">{title}</h3>
      {/* Light grey, as every settings list is (Tyler, 6 Nov 2026: "make this bg light gray"). */}
      <div className="divide-y overflow-hidden rounded-xl border bg-muted/50">{children}</div>
      {after}
    </section>
  )
}

/**
 * The media library, Unsplash, the date picker and selects open their own
 * boxes from inside a row; using them isn't leaving the menu (as Travel's
 * folding menu kept it, 3 Nov 2026).
 */
export function keepOpenForInnerBoxes(event: { target: EventTarget | null; preventDefault: () => void }) {
  const target = event.target
  if (
    target instanceof Element &&
    target.closest("[role=dialog], [role=alertdialog], [data-slot=select-content], [data-slot=popover-content], [data-slot=dropdown-menu-content]")
  ) {
    event.preventDefault()
  }
}

type RowLook = {
  label: string
  value: React.ReactNode
  /** Greys the value, as "None" is. */
  empty?: boolean
  /** Can't be changed here: no arrow, nothing opens. */
  disabled?: boolean
  /**
   * "list" is a row of a grey bordered list, as in Trip settings. "property" is a line of an open
   * activity's details: an icon and the name in a column of their own, then the value, with no box,
   * line or arrow (task "Misc 3", Tyler's drawing of 20 Dec 2026).
   */
  look?: "list" | "property"
  /** The icon before the name, on a "property" row. */
  icon?: React.ReactNode
}

/** A "property" row's name, with its icon. */
export function PropertyName({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      <span className="truncate">{label}</span>
    </span>
  )
}

/** A "property" row that only reads, such as the weather. A link in it still opens. */
export function ReadRow({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className={PROPERTY_ROW}>
      <PropertyName icon={icon} label={label} />
      <OneLine>{children}</OneLine>
    </div>
  )
}

/**
 * A "property" row with a tick box. The box alone says it, with no Yes or No
 * beside it (Tyler, 20 Dec 2026: "the "must do" checkmark makes no sense"),
 * and the whole line ticks it.
 */
export function TickRow({
  id,
  icon,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string
  icon: React.ReactNode
  label: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label htmlFor={id} className={cn(PROPERTY_ROW, !disabled && "cursor-pointer hover:bg-muted")}>
      <PropertyName icon={icon} label={label} />
      <span className="flex items-center">
        {/* Black, not the site's main colour (Tyler, 20 Dec 2026: "the must do checkbox should be black"), and no
            taller than the words on the other lines (28 Dec 2026: "the checkbox is pussing the items out"). */}
        <Checkbox
          id={id}
          className="size-3.5 rounded-[4px] border-foreground data-checked:border-foreground data-checked:bg-foreground data-checked:text-background dark:data-checked:bg-foreground"
          checked={checked}
          disabled={disabled}
          onCheckedChange={(next) => onChange(next === true)}
        />
      </span>
    </label>
  )
}

/** The row itself: its name on the left, its value on the right with an arrow. */
const RowButton = React.forwardRef<HTMLButtonElement, RowLook & { open: boolean } & Omit<React.ComponentProps<"button">, "value">>(
  function RowButton({ label, value, empty = false, disabled = false, look = "list", icon, open, className, ...props }, ref) {
    if (look === "property") {
      return (
        <button
          ref={ref}
          type="button"
          disabled={disabled}
          className={cn(PROPERTY_ROW, "enabled:hover:bg-muted disabled:cursor-default", open && "bg-muted", focusRingInset, className)}
          {...props}
        >
          <PropertyName icon={icon} label={label} />
          <span className={cn("min-w-0", empty && "text-muted-foreground/70")}>
            <OneLine>{value}</OneLine>
          </span>
        </button>
      )
    }
    return (
      <button
        ref={ref}
        type="button"
        disabled={disabled}
        className={cn(
          "flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm enabled:hover:bg-muted disabled:cursor-default",
          open && "bg-muted",
          focusRingInset,
          className
        )}
        {...props}
      >
        <span className="shrink-0 text-muted-foreground">{label}</span>
        <span className={cn("flex min-w-0 flex-1 items-center justify-end gap-2 truncate", empty && "text-muted-foreground/70")}>
          {value}
        </span>
        {disabled ? null : <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70" aria-hidden />}
      </button>
    )
  }
)

const showTicked = tickedRowRef('[data-slot="dropdown-menu-content"]')

/**
 * A row whose choices open at once, one press to pick (Tyler, 6 Nov 2026: "It
 * doesnt need 2 steps to select. It should be one step to select"): the list
 * drops from the row, the current one ticked, and a pick saves and closes.
 * A long list opens on the ticked row (Travel polish 4, part 23).
 * `foot` is a line that stays at the list's foot while the choices scroll.
 */
export function PickMenuRow({
  options,
  selected,
  onPick,
  foot,
  ...look
}: RowLook & {
  options: { value: string; label: React.ReactNode }[]
  selected: string
  foot?: string
  onPick: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const footId = React.useId()
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild disabled={look.disabled}>
        <RowButton {...look} open={open} />
      </DropdownMenuTrigger>
      {/* On a details line the list is as wide as its longest choice, from the line's left, not the line's
          whole width (Tyler, 20 Dec 2026: "reduce the width"). */}
      <DropdownMenuContent
        align={look.look === "property" ? "start" : "end"}
        collisionPadding={16}
        className={cn("max-h-[min(60vh,24rem)]", look.look === "property" ? "w-max min-w-40" : "min-w-48")}
        aria-describedby={foot ? footId : undefined}
      >
        {options.map((option) => (
          <DropdownMenuItem
            key={option.value}
            ref={option.value === selected ? showTicked : undefined}
            onSelect={() => option.value !== selected && onPick(option.value)}
          >
            {option.label}
            {option.value === selected ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
          </DropdownMenuItem>
        ))}
        {foot ? (
          <p id={footId} className="sticky -bottom-1 -mx-1 -mb-1 border-t bg-popover px-2.5 py-2 text-xs text-muted-foreground">
            {foot}
          </p>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * A row that opens straight onto its choices drawn by `children`, such as a
 * calendar or a searchable list of time zones. `children` gets `close`, to
 * call as a pick is made.
 */
export function PickChoicesRow({
  contentClassName,
  children,
  ...look
}: RowLook & { contentClassName?: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={look.disabled}>
        <RowButton {...look} open={open} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={16}
        onInteractOutside={keepOpenForInnerBoxes}
        className={cn("w-auto gap-0 p-0", contentClassName)}
      >
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  )
}

/**
 * A row whose calendar opens at once: the quick days, the month, and with
 * `clearLabel` a button that empties the day. A pick saves and closes.
 */
export function PickDayRow({
  day,
  onPick,
  clearLabel,
  from,
  to,
  ...look
}: RowLook & { day: string | null; onPick: (day: string | null) => void; clearLabel?: string; from?: string; to?: string }) {
  return (
    <PickChoicesRow {...look}>
      {(close) => (
        <DayChoices
          value={day}
          clearLabel={clearLabel}
          from={from}
          to={to}
          onPick={(next) => {
            close()
            if (next !== day) onPick(next)
          }}
        />
      )}
    </PickChoicesRow>
  )
}

/**
 * A row that opens a small box holding its own fields, for what is more than
 * one choice: a typed address, or a whole card such as the Plan. Leaving a
 * field saves it, and Escape closes the box only. A box taller than the room
 * scrolls, such as a repeat's time for each weekday. `children` can be given
 * `close`, for a box that is done with once its button has worked.
 */
export function PickRow({
  children,
  ...look
}: RowLook & { children: React.ReactNode | ((close: () => void) => React.ReactNode) }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild disabled={look.disabled}>
        <RowButton {...look} open={open} />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="bottom"
        collisionPadding={16}
        onInteractOutside={keepOpenForInnerBoxes}
        className="w-[min(20rem,calc(100vw-2rem))] gap-0 p-0"
      >
        <ScrollArea viewportClassName="max-h-[max(10rem,var(--radix-popover-content-available-height))]">
          <div className="grid gap-4 p-3">{typeof children === "function" ? children(() => setOpen(false)) : children}</div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  )
}
