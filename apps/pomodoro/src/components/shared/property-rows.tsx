import * as React from "react"
import { CheckIcon, SaveIcon } from "lucide-react"

import { keepOpenForInnerBoxes } from "@/components/shared/notes/pick-rows"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { InfoTip } from "@/components/ui/field-label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDate, formatDateTime, formatMonthDay, formatRecentDay } from "@/lib/format/format-time"
import type { SaveState } from "@/lib/hooks/use-auto-save"
import { focusRingInset } from "@/lib/layout/focus-ring"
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
 * edge with shorter dates, then no icons. Under 9.25rem a name and a value
 * can't both fit, and values ran past the card, which Tyler asked to have fixed
 * on 1 Jan 2027. The icon standing in for the name there is how, not his words.
 * Pointing at the icon says the name. What still doesn't fit is cut with "…".
 */
const PROPERTY_ROW = cn(
  "flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm",
  "@max-[9.25rem]/details:justify-start @max-[9.25rem]/details:gap-1.5 @max-[9.25rem]/details:pr-0 @[14.75rem]/details:grid @[14.75rem]/details:grid-cols-[7.25rem_minmax(0,1fr)] @[16rem]/details:grid-cols-[8.5rem_minmax(0,1fr)] @[16rem]/details:gap-3"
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
  empty: "text-muted-foreground",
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

/** Words on one line, which say the whole of themselves when they are cut and pointed at. `icon` stands before them, and for them where they are hidden. */
function OneLine({ full, icon, children }: { full: string; icon?: React.ReactNode; children: React.ReactNode }) {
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
        {icon ? (
          <span className="flex min-w-0 items-center gap-2">
            {icon}
            <span ref={ref} className={NAME_WORDS}>
              {children}
            </span>
          </span>
        ) : (
          <span ref={ref} className="truncate">
            {children}
          </span>
        )}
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
  "flex max-w-full min-w-17 items-center gap-2 text-muted-foreground @max-[9.25rem]/details:min-w-0 @max-[9.25rem]/details:shrink-0 @[14.75rem]/details:min-w-0 [&_svg]:size-4 [&_svg]:shrink-0"

/** The icon and the name take turns: both, then the name alone, then the icon alone. */
const NAME_ICON = "contents @min-[9.25rem]/details:@max-[11rem]/details:hidden"
const NAME_WORDS = "truncate @max-[9.25rem]/details:sr-only"

/** The right of a line. A long name is cut before its value is gone. */
const VALUE =
  "flex max-w-full min-w-14 shrink-[9] items-center justify-end gap-2 @max-[9.25rem]/details:min-w-0 @max-[9.25rem]/details:shrink @max-[9.25rem]/details:justify-start @[14.75rem]/details:min-w-0 @[14.75rem]/details:justify-start [&>a]:min-w-0 [&>a]:truncate"

function NameAndValue({ icon, label, value, tone = "plain", after }: PropertyLook & { after?: React.ReactNode }) {
  return (
    <>
      <span className={NAME}>
        <OneLine full={label} icon={<span className={NAME_ICON}>{icon}</span>}>
          {label}
        </OneLine>
        {after}
      </span>
      <span className={cn(VALUE, TONES[tone])}>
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
 * A line somebody asked to change: the old answer crossed out over the new
 * one, under the record's own icon and name. Both are read to decide, so they
 * wrap in full where every other value stays on one line.
 *
 * An empty answer is the word "None". An old one is left out, so a line that
 * had nothing shows only what is new.
 */
export function PropertyChange({ was, now, ...look }: Omit<PropertyLook, "value" | "tone"> & { was: React.ReactNode; now: React.ReactNode }) {
  return (
    <PropertyLong {...look}>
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
    </PropertyLong>
  )
}

/**
 * Words somebody wrote that have to be read whole, such as a reason: beside the
 * line's name like every other value (Tyler, 31 Dec 2026, of a Description
 * under its name: "it should be here"), wrapping in full. A panel too narrow
 * for a column of values has them under the name.
 */
export function PropertyLong({
  icon,
  label,
  tip,
  stacked = false,
  children,
}: Omit<PropertyLook, "value" | "tone"> & {
  tip?: string
  /** Under the name at every width, for tiles that need the whole line, such as photos. */
  stacked?: boolean
  children: React.ReactNode
}) {
  return (
    <div
      className={cn(
        "grid gap-1 px-2 py-2 text-sm",
        !stacked &&
          "@[14.75rem]/details:grid-cols-[7.25rem_minmax(0,1fr)] @[14.75rem]/details:items-start @[14.75rem]/details:gap-2 @[16rem]/details:grid-cols-[8.5rem_minmax(0,1fr)] @[16rem]/details:gap-3"
      )}
    >
      <span className={NAME}>
        <span className={NAME_ICON}>{icon}</span>
        <span className="truncate">{label}</span>
        {tip ? <InfoTip about={label} tip={tip} /> : null}
      </span>
      <div className="grid min-w-0 whitespace-pre-line wrap-anywhere">{children}</div>
    </div>
  )
}

/**
 * How a record that saves itself stands, as a line of its Details: "Changes,
 * Saved" (Tyler, 30 Dec 2026: "remove all these labels below the header. If
 * its important then put it in the details block"). While a field stops the
 * save the line says why in red, and a click goes to that field.
 */
export function PropertySaveRow({
  state,
  stopped,
}: {
  state: SaveState
  /** What stops the save, in a few words, and the way to it. */
  stopped?: { words: string; fix: () => void } | null
}) {
  const look = { icon: <SaveIcon />, label: "Changes" }
  if (stopped) return <PropertyButton {...look} value={stopped.words} tone="wrong" onClick={stopped.fix} />
  const words = state === "saved" ? "Saved" : state === "failed" ? "Not saved, change something to try again" : "Saving…"
  return (
    <div role="status">
      <PropertyFact {...look} value={words} tone={state === "saved" ? "empty" : state === "failed" ? "wrong" : "plain"} />
    </div>
  )
}

/**
 * A line to click. `busy` is a save on its way: the line fades and does
 * nothing, and keeps the keyboard, which a disabled button would drop.
 */
export const PropertyButton = React.forwardRef<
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
  return (
    <TipOver look={look} tip={tip}>
      <ChoiceDropdown options={options} selected={selected} onPick={onPick} empty={empty} busy={busy} onOpen={onOpen}>
        {(open) => <PropertyButton {...look} busy={busy} open={open} tipRoom={Boolean(tip)} />}
      </ChoiceDropdown>
    </TipOver>
  )
}

/** A line to click with an "i" after its name. The line has `tipRoom`. */
function TipOver({ look: { label, value }, tip, children }: { look: PropertyLook; tip?: string; children: React.ReactNode }) {
  if (!tip) return children
  return (
    <div className="relative">
      {children}
      {/* The line's own shape again, value and all, so the "i" lands after the name at every width. */}
      <div className={cn(PROPERTY_ROW, "pointer-events-none absolute inset-0")}>
        <span className={NAME}>
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden className={NAME_ICON}>
              <span className="size-4 shrink-0" />
            </span>
            <span aria-hidden data-name={label} className={cn(NAME_WORDS, "invisible before:content-[attr(data-name)]")} />
          </span>
          <InfoTip about={label} tip={tip} className="pointer-events-auto" />
        </span>
        {typeof value === "string" ? (
          <span aria-hidden data-value={value} className={cn(VALUE, "invisible before:truncate before:content-[attr(data-value)]")} />
        ) : (
          <span aria-hidden className={cn(VALUE, "invisible")}>
            {value}
          </span>
        )}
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

/**
 * A line with a day: the month drops from it, a pick saves, and `clearLabel`
 * takes the day away. `open` and `onOpenChange` let something elsewhere open
 * it, as on `PropertyBoxRow`.
 */
export function PropertyDayRow({
  tip,
  busy = false,
  day,
  onPick,
  clearLabel,
  open,
  onOpenChange,
  ...look
}: PropertyLook & { tip?: string } & Omit<React.ComponentProps<typeof DayDropdown>, "children" | "align" | "label">) {
  return (
    <TipOver look={look} tip={tip}>
      <DayDropdown day={day} onPick={onPick} clearLabel={clearLabel} label={look.label} busy={busy} align="end" open={open} onOpenChange={onOpenChange}>
        {(shown) => <PropertyButton {...look} busy={busy} open={shown} tipRoom={Boolean(tip)} />}
      </DayDropdown>
    </TipOver>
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
  open: openFromOutside,
  onOpenChange,
  children,
}: {
  day: Date | null
  onPick: (day: Date | null) => void
  /** Left out for a day the record can't be without. */
  clearLabel?: string
  label: string
  busy?: boolean
  align: "start" | "end"
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** The button it drops from. */
  children: (open: boolean) => React.ReactElement
}) {
  const [ownOpen, setOwnOpen] = React.useState(false)
  const open = openFromOutside ?? ownOpen
  const setOpen = (next: boolean) => {
    setOwnOpen(next)
    onOpenChange?.(next)
  }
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
        {day && clearLabel ? (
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
  /** "writing" is for long text with its own toolbar. */
  wide?: boolean | "writing"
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
        className={cn("gap-0 p-0", wide === "writing" ? "w-[min(38rem,calc(100vw-2rem))]" : wide ? "w-[min(26rem,calc(100vw-2rem))]" : "w-[min(20rem,calc(100vw-2rem))]")}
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
  /** Words alone say the whole of themselves when they are cut and pointed at. */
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
      {typeof children === "string" ? <OneLine full={children}>{children}</OneLine> : children}
    </span>
  )
}
