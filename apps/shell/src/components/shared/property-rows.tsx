import * as React from "react"
import { CheckIcon } from "lucide-react"

import { useCollapseAllCommand } from "@/components/shared/collapse-all"
import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { FoldArrow } from "@/components/shared/notes/menu-views"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InfoTip } from "@/components/ui/field-label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDate, formatDateTime, formatMonthDay, formatRecentDay } from "@/lib/format/format-time"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { collapseStorageKey, useRememberedCollapse } from "@/lib/remembered-choice"
import { cn } from "@/lib/utils"

/**
 * A record's fields as lines in the right panel: an icon and the name in
 * grey, then the value, with no box, divider or arrow (Tyler, 30 Dec 2026:
 * "All the fields to be out of the 3 dot dropdown into a main block in the
 * right panel like this"). Copied from Directory's `property-rows.tsx`.
 *
 * The value is always beside its name on one line, never under it (Tyler, 30
 * Dec 2026: "make sure it never wrap down to 2 rows", then of values under
 * their names, "its broken when its shrink to the narrowest"). By the panel's
 * own width, never the screen's: a column of values, then values at the right
 * edge with shorter dates, then no icons. What still doesn't fit is cut with "…".
 */
const PROPERTY_ROW = cn(
  "flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm",
  "@[14.75rem]/details:grid @[14.75rem]/details:grid-cols-[7.25rem_minmax(0,1fr)] @[16rem]/details:grid-cols-[8.5rem_minmax(0,1fr)] @[16rem]/details:gap-3"
)

/** A line that goes somewhere: its icon and its words, for a `Link`'s class. */
export const PROPERTY_LINK = cn(
  "flex min-h-9 w-full items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
  focusRingInset
)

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
  return <div data-slot="property-rows" className="@container/details -mx-2 grid grid-cols-[minmax(0,1fr)]">{children}</div>
}

/** Words on one line, which say the whole of themselves when they are cut and pointed at. */
function OneLine({ full, children }: { full: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLSpanElement>(null)
  const cut = () => {
    const words = ref.current
    // innerText leaves out what the panel's width has hidden, such as a time.
    return words !== null && (words.scrollWidth > words.clientWidth || words.innerText !== full)
  }
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger asChild>
        <span ref={ref} className="truncate">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{full}</TooltipContent>
    </Tooltip>
  )
}

/** "Jan 26" for a day this year or less than 11 months away, "Jan 26, 2028" for any other. */
function shortDay(value: string | Date, now = new Date()) {
  const near = Math.abs(new Date(value).getTime() - now.getTime()) < 330 * 86_400_000
  return near ? formatMonthDay(value) : formatRecentDay(value, now)
}

/**
 * A day, with its clock time when `time` is set. As the panel narrows it drops
 * the time, then the year when nobody would wonder which: this year's days, and
 * any day less than 11 months away.
 */
export function PropertyDate({ value, time = false }: { value: string | Date; time?: boolean }) {
  const day = formatDate(value)
  const full = time ? formatDateTime(value) : day
  return (
    <OneLine full={full}>
      <span className="@[14.75rem]/details:hidden">{shortDay(value)}</span>
      <span className="hidden @[14.75rem]/details:inline @[19.5rem]/details:hidden">{day}</span>
      <span className="hidden @[19.5rem]/details:inline">{full}</span>
    </OneLine>
  )
}

/** The left of a line: its icon, its name and its "i". */
const NAME =
  "flex max-w-full shrink-0 items-center gap-2 text-muted-foreground @[14.75rem]/details:min-w-0 [&_svg]:size-4 [&_svg]:shrink-0 @max-[11rem]/details:[&>svg]:hidden"

function NameAndValue({ icon, label, value, tone = "plain", after }: PropertyLook & { after?: React.ReactNode }) {
  return (
    <>
      <span className={NAME}>
        {icon}
        <span className="truncate">{label}</span>
        {after}
      </span>
      <span className={cn("flex min-w-0 items-center gap-2", TONES[tone])}>
        {typeof value === "string" ? <OneLine full={value}>{value}</OneLine> : value}
      </span>
    </>
  )
}

/** A line that only says something. `tip` goes behind an "i", such as why it can't be changed. */
export function PropertyFact({ tip, ...look }: PropertyLook & { tip?: string }) {
  return (
    <div className={PROPERTY_ROW}>
      <NameAndValue {...look} after={tip ? <InfoTip about={look.label} tip={tip} /> : null} />
    </div>
  )
}

/**
 * A line to click. `busy` is a save on its way: the line fades and does
 * nothing, and keeps the keyboard, which a disabled button would drop.
 */
const PropertyButton = React.forwardRef<
  HTMLButtonElement,
  PropertyLook & {
    open?: boolean
    busy?: boolean
    /** Keeps room after the name for an "i" laid over it. */
    tipRoom?: boolean
  } & Omit<React.ComponentProps<"button">, "value">
>(function PropertyButton({ icon, label, value, tone, open = false, busy = false, tipRoom = false, className, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-disabled={busy || undefined}
      className={cn(
        PROPERTY_ROW,
        "cursor-pointer hover:bg-muted aria-disabled:cursor-default aria-disabled:opacity-60",
        open && "bg-muted",
        focusRingInset,
        className
      )}
      {...props}
    >
      <NameAndValue
        icon={icon}
        label={label}
        value={value}
        tone={tone}
        after={tipRoom ? <span className="size-4 shrink-0" /> : null}
      />
    </button>
  )
})

/**
 * A line whose choices drop at once (`ChoiceDropdown`). `tip` says what a pick
 * does, behind an "i" after the line's name. The "i" is a button of its own
 * laid over the line, since a button can't hold another.
 */
export function PropertyMenuRow({
  tip,
  options,
  selected,
  onPick,
  empty,
  busy = false,
  onOpen,
  ...look
}: PropertyLook & { tip?: string } & Omit<React.ComponentProps<typeof ChoiceDropdown>, "children">) {
  const line = (
    <ChoiceDropdown options={options} selected={selected} onPick={onPick} empty={empty} busy={busy} onOpen={onOpen}>
      {(open) => <PropertyButton {...look} busy={busy} open={open} tipRoom={Boolean(tip)} />}
    </ChoiceDropdown>
  )
  if (!tip) return line
  return (
    <div className="relative">
      {line}
      {/* The line's own shape again, so the "i" lands after the name at every width. */}
      <div className={cn(PROPERTY_ROW, "pointer-events-none absolute inset-0")}>
        <span className={NAME}>
          <span aria-hidden className="size-4 shrink-0 @max-[11rem]/details:hidden" />
          <span aria-hidden data-name={look.label} className="invisible truncate before:content-[attr(data-name)]" />
          <InfoTip about={look.label} tip={tip} className="pointer-events-auto" />
        </span>
      </div>
    </div>
  )
}

/**
 * The choices that drop from a line of Details or a table's cell: plain words,
 * the current one ticked at the right, one click picks. Drawn as Project's
 * Priority column drops its own (Tyler, 30 Dec 2026: "the ui for the table
 * dropdown is wrong. it should be like this", then "side panel too").
 */
export function ChoiceDropdown({
  options,
  selected,
  onPick,
  empty,
  busy = false,
  onOpen,
  children,
}: {
  options: { value: string; label: React.ReactNode }[]
  selected: string
  onPick: (value: string) => void
  /** Said in the menu's place when there is nothing to choose, such as where to make the first one. */
  empty?: string
  busy?: boolean
  /** The menu opened, for choices read only then. */
  onOpen?: () => void
  /** The button it drops from. */
  children: (open: boolean) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        setOpen(next && !busy)
        if (next && !busy) onOpen?.()
      }}
    >
      <DropdownMenuTrigger asChild>{children(open)}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-max max-w-64 min-w-40">
        {options.map((option) => (
          <DropdownMenuItem key={option.value} onSelect={() => option.value !== selected && onPick(option.value)}>
            <span className="truncate">{option.label}</span>
            {option.value === selected ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
          </DropdownMenuItem>
        ))}
        {options.length === 0 && empty ? <p className="px-1.5 py-1 text-sm text-muted-foreground">{empty}</p> : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A line with a day: the month drops from it, a pick saves, and `clearLabel` takes the day away. */
export function PropertyDayRow({
  day,
  onPick,
  clearLabel,
  busy = false,
  ...look
}: PropertyLook & { day: Date | null; onPick: (day: Date | null) => void; clearLabel: string; busy?: boolean }) {
  return (
    <DayDropdown day={day} onPick={onPick} clearLabel={clearLabel} label={look.label} busy={busy} align="end">
      {(open) => <PropertyButton {...look} busy={busy} open={open} />}
    </DayDropdown>
  )
}

/** The month that drops from a day, in a line of Details or a table's cell. A pick saves, and `clearLabel` takes the day away. */
export function DayDropdown({
  day,
  onPick,
  clearLabel,
  label,
  busy = false,
  align,
  children,
}: {
  day: Date | null
  onPick: (day: Date | null) => void
  clearLabel: string
  label: string
  busy?: boolean
  align: "start" | "end"
  /** The button it drops from. */
  children: (open: boolean) => React.ReactElement
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={(next) => setOpen(next && !busy)}>
      <PopoverTrigger asChild>{children(open)}</PopoverTrigger>
      <PopoverContent align={align} collisionPadding={16} aria-label={label} className="grid w-auto gap-1 p-0 pb-2">
        <Calendar
          mode="single"
          autoFocus
          selected={day ?? undefined}
          defaultMonth={day ?? undefined}
          onSelect={(picked) => {
            setOpen(false)
            if (picked && picked.getTime() !== day?.getTime()) onPick(picked)
          }}
        />
        {day ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="mx-2"
            onClick={() => {
              setOpen(false)
              onPick(null)
            }}
          >
            {clearLabel}
          </Button>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/**
 * A line that opens a small box holding its own fields, which save when they
 * are left. `open` and `onOpenChange` let something elsewhere open it. `wide`
 * is for a list of links.
 */
export function PropertyBoxRow({
  id,
  open,
  onOpenChange,
  wide,
  busy = false,
  children,
  ...look
}: PropertyLook & {
  /** The line's own id, for whatever scrolls to it before opening it. */
  id?: string
} & Pick<React.ComponentProps<typeof BoxDropdown>, "open" | "onOpenChange" | "wide" | "busy" | "children">) {
  return (
    <BoxDropdown
      label={look.label}
      open={open}
      onOpenChange={onOpenChange}
      wide={wide}
      busy={busy}
      align="end"
      trigger={(shown) => <PropertyButton {...look} id={id} busy={busy} open={shown} />}
    >
      {children}
    </BoxDropdown>
  )
}

/** The small box of fields that drops from a line of Details or a table's cell. */
export function BoxDropdown({
  label,
  open: openFromOutside,
  onOpenChange,
  wide = false,
  busy = false,
  align,
  trigger,
  children,
}: {
  label: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  wide?: boolean
  busy?: boolean
  align: "start" | "end"
  /** The button it drops from. */
  trigger: (open: boolean) => React.ReactElement
  children: React.ReactNode
}) {
  const [ownOpen, setOwnOpen] = React.useState(false)
  const open = openFromOutside ?? ownOpen
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next && busy) return
        // Leaving a field saves it, so closing first leaves the field being typed in.
        if (!next && document.activeElement instanceof HTMLElement) document.activeElement.blur()
        setOwnOpen(next)
        onOpenChange?.(next)
      }}
    >
      <PopoverTrigger asChild>{trigger(open)}</PopoverTrigger>
      <PopoverContent
        align={align}
        side="bottom"
        collisionPadding={16}
        aria-label={label}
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

/** A picked value, on a light wash of its colour. `small` is for a column of a list. */
export function PropertyChip({
  className,
  small = false,
  children,
}: {
  className: string
  small?: boolean
  children: string
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-1",
        small ? "rounded-sm px-1.5 py-px text-xs" : "rounded-md px-2 py-0.5 text-sm",
        className
      )}
    >
      <OneLine full={children}>{children}</OneLine>
    </span>
  )
}

/**
 * One group of lines inside a record's main card, under a heading that folds
 * and remembers it (Tyler's picture of 30 Dec 2026). A line runs edge to edge
 * between groups. `tip` goes behind an "i" beside the heading.
 */
export function PropertyGroup({
  storageId,
  title,
  meta,
  tip,
  action,
  startShut = false,
  openWhen = false,
  children,
}: {
  /** Plain characters only; it names the group's remembered open or shut state. */
  storageId: string
  title: string
  /** Muted, after a dot: "Pro", "4". */
  meta?: React.ReactNode
  tip?: React.ReactNode
  /** Folded until somebody opens it, for a list read only while it shows. */
  startShut?: boolean
  /** A button at the heading's right, such as adding one more. */
  action?: React.ReactNode
  /** Opens it each time this turns true, whatever was remembered, such as when a field in it has to be fixed. */
  openWhen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen, noFlashKey] = useRememberedCollapse(collapseStorageKey.settingsCard(storageId), !startShut)
  useCollapseAllCommand(setOpen, open)
  React.useEffect(() => {
    if (openWhen) setOpen(true)
  }, [openWhen, setOpen])
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="-mx-4 border-t px-4 first:border-t-0">
      <div className="group/arrow flex min-h-11 items-center gap-1.5">
        <h3 className="min-w-0 text-sm font-semibold">
          <CollapsibleTrigger asChild>
            <button type="button" className={cn("block min-h-8 max-w-full cursor-pointer truncate rounded-md text-left select-none", focusRingInset)}>
              {title}
              {meta === undefined ? null : <span className="font-normal text-muted-foreground"> · {meta}</span>}
            </button>
          </CollapsibleTrigger>
        </h3>
        {tip ? <InfoTip about={title} tip={tip} /> : null}
        <FoldArrow open={open} />
        {action}
      </div>
      <CollapsibleContent data-collapse-key={noFlashKey} className="pb-3">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
