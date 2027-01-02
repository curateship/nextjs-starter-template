import * as React from "react"
import { CheckIcon, CircleDotIcon, ShapesIcon } from "lucide-react"

import { PropertyBoxRow, PropertyButton, PropertyFact, PropertyMenuRow, PropertyRows } from "@/components/shared/property-rows"
import type { RecordTab } from "@/components/shared/record-tabs"
import { useAskedFields } from "@/components/travel/copy-question"
import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { OneLine } from "@/components/travel/one-line"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon, TypeChip } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { focusRingInset } from "@/lib/layout/focus-ring"
import type { ActivityType } from "@/lib/travel/activity-types"
import { todaysDay } from "@/lib/travel/dates"
import type { CopiedField } from "@/lib/travel/place-copies"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

/**
 * The lines an open activity, an open repeat and a picked place are drawn
 * with, over the shell's (`property-rows.tsx`). Each only reads with
 * `readOnly`, such as with no signal, where the shell's would still open.
 */

type Look = Pick<React.ComponentProps<typeof PropertyFact>, "icon" | "label" | "value"> & {
  /** Greys the value, as "None" is. */
  empty?: boolean
  readOnly?: boolean
  /** The detail of a place it holds, so a question about that detail hangs from it. */
  field?: CopiedField
  /** Behind an "i" after the name. */
  tip?: string
}

const toneOf = (empty?: boolean) => (empty ? ("empty" as const) : undefined)

/** Marks where a question about this detail hangs (`copy-question.tsx`). */
function Spot({ field, children }: { field?: CopiedField; children: React.ReactNode }) {
  return field ? <div data-copied-field={field}>{children}</div> : children
}

/** A line whose choices drop at once. */
export function ChoiceLine({
  readOnly = false,
  empty,
  field,
  options,
  selected,
  onPick,
  ...look
}: Look & Pick<React.ComponentProps<typeof PropertyMenuRow>, "options" | "selected" | "onPick">) {
  return (
    <Spot field={field}>
      {readOnly ? (
        <PropertyFact {...look} tone={toneOf(empty)} />
      ) : (
        <PropertyMenuRow {...look} tone={toneOf(empty)} options={options} selected={selected} onPick={onPick} />
      )}
    </Spot>
  )
}

/** A line that opens a small box of fields, each saving as it is left. `children` can be given `close`. */
export function BoxLine({
  readOnly = false,
  empty,
  field,
  children,
  ...look
}: Look & { children: React.ReactNode | ((close: () => void) => React.ReactNode) }) {
  const [open, setOpen] = React.useState(false)
  // Enter saves and leaves the box open, and the question about what was saved takes its place.
  const asked = useAskedFields()
  const [seen, setSeen] = React.useState(asked)
  if (seen !== asked) {
    setSeen(asked)
    if (field && asked?.includes(field)) setOpen(false)
  }
  return (
    <Spot field={field}>
      {readOnly ? (
        <PropertyFact {...look} tone={toneOf(empty)} />
      ) : (
        <PropertyBoxRow {...look} tone={toneOf(empty)} open={open} onOpenChange={setOpen}>
          {typeof children === "function" ? children(() => setOpen(false)) : children}
        </PropertyBoxRow>
      )}
    </Spot>
  )
}

/**
 * A line with a tick box. The box alone says it, with no Yes or No beside it
 * (Tyler, 20 Dec 2026: "the "must do" checkmark makes no sense"), and the
 * whole line ticks it.
 */
export function TickLine({
  id,
  icon,
  label,
  checked,
  readOnly = false,
  more,
  tip,
  onChange,
}: {
  id: string
  icon: React.ReactNode
  label: string
  checked: boolean
  readOnly?: boolean
  /** In grey after the box, such as "Off since Day 4". */
  more?: string | null
  /** Behind an "i" after the name. */
  tip?: string
  onChange: (checked: boolean) => void
}) {
  return (
    <label htmlFor={id} className={cn("block rounded-md", !readOnly && "cursor-pointer hover:bg-muted")}>
      <PropertyFact
        icon={icon}
        label={label}
        tip={tip}
        value={
          <>
            {/* Black, not the site's main colour (Tyler, 20 Dec 2026: "the must do checkbox should be black"). */}
            <Checkbox
              id={id}
              className="size-3.5 rounded-[4px] border-foreground data-checked:border-foreground data-checked:bg-foreground data-checked:text-background dark:data-checked:bg-foreground"
              checked={checked}
              disabled={readOnly}
              onCheckedChange={(next) => onChange(next === true)}
            />
            {more ? <span className="truncate text-muted-foreground">{more}</span> : null}
          </>
        }
      />
    </label>
  )
}

/** How a record stands, in words after the dot its header has. */
export function DotWords({ dot, children }: { dot: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", dot)} />
      <span className="truncate">{children}</span>
    </span>
  )
}

const DONE = { label: "Done", dot: "bg-green-600 dark:bg-green-500" }
const NOT_DONE = { label: "Not done yet", dot: "bg-muted-foreground/50" }

/** An activity's status, for its header's dot. Done is the only one there is, since bookings went on 2 Nov 2026. */
export const doneStatus = (done: boolean) => (done ? DONE : NOT_DONE)

/** The same as the first of its lines, which changes it (Travel trips 4, part 6). */
export function DoneLine({ done, readOnly, onPress }: { done: boolean; readOnly?: boolean; onPress: () => void }) {
  const { label, dot } = doneStatus(done)
  return (
    <ChoiceLine
      icon={<CircleDotIcon />}
      label="Status"
      readOnly={readOnly}
      value={<DotWords dot={dot}>{label}</DotWords>}
      selected={done ? "done" : "open"}
      options={[
        { value: "open", label: <DotWords dot={NOT_DONE.dot}>{NOT_DONE.label}</DotWords> },
        { value: "done", label: <DotWords dot={DONE.dot}>{DONE.label}</DotWords> },
      ]}
      onPick={(next) => ((next === "done") === done ? undefined : onPress())}
    />
  )
}

export const NO_TYPE = "none"

/** The types to pick from, None first, in a line and in a table's cell. */
export const typeChoices = (types: readonly ActivityType[]) => [
  { value: NO_TYPE, label: <span className="text-muted-foreground">None</span> },
  ...types.map((each) => ({
    value: each.id,
    // The list cuts long words, so the icon and the name hold their own line.
    label: (
      <span className="flex min-w-0 items-center gap-1.5">
        <ActivityTypeIcon type={each} />
        <span className="truncate">{each.name}</span>
      </span>
    ),
  })),
]

/** A record's type, as a chip in its colour. */
export function TypeLine({
  type,
  types,
  readOnly,
  onPick,
}: {
  type: ActivityType | null | undefined
  types: readonly ActivityType[]
  readOnly?: boolean
  onPick: (typeId: string | null) => void
}) {
  return (
    <ChoiceLine
      icon={<ShapesIcon />}
      label="Type"
      field="typeId"
      readOnly={readOnly}
      empty={!type}
      value={type ? <TypeChip type={type} className="max-w-full py-0" /> : "None"}
      selected={type?.id ?? NO_TYPE}
      options={typeChoices(types)}
      onPick={(typeId) => onPick(typeId === NO_TYPE ? null : typeId)}
    />
  )
}

/** The main words, then the rest in grey after a dot, as Tyler drew "8:10 AM · 3h". */
export function Value({ main, more }: { main: React.ReactNode; more?: (string | null)[] }) {
  const rest = (more ?? []).filter(Boolean).join(" · ")
  return (
    <OneLine>
      {main}
      {rest ? <span className="text-muted-foreground"> · {rest}</span> : null}
    </OneLine>
  )
}

/** A link as a line's value: a website, a menu, a phone number, or the trip a place was on. */
export const VALUE_LINK = cn(
  "min-w-0 truncate rounded-sm underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-foreground",
  focusRingInset
)

const showTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/** The day an activity is on. Its list has a box to find one in, since a trip can have 365 (Travel trips 4, part 16). */
export function DayLine({ day, readOnly = false, onPick, ...look }: Look & { day: number | null; onPick: (day: number | null) => void }) {
  const [open, setOpen] = React.useState(false)
  const dayLabel = useDayLabel()
  const { trip } = useTrip().page
  if (readOnly) return <PropertyFact {...look} />
  const pick = (next: number | null) => {
    setOpen(false)
    if (next !== day) onPick(next)
  }
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <PropertyButton {...look} open={open} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" collisionPadding={16} className="w-64 overflow-hidden" onKeyDownCapture={typeToFind}>
        <DayFinder
          first="Ideas"
          days={Array.from({ length: trip.days }, (_, index) => index + 1)}
          startDate={trip.startDate}
          onPick={pick}
          viewportClassName="max-h-[min(20rem,calc(var(--radix-dropdown-menu-content-available-height)-4rem))]"
        >
          {(each) => (
            <DropdownMenuItem ref={each === day ? showTicked : undefined} onSelect={() => pick(each)}>
              <span className="truncate">{each === null ? "Ideas" : dayLabel(each, trip.startDate, todaysDay(trip))}</span>
              {each === day ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
            </DropdownMenuItem>
          )}
        </DayFinder>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * Where a place is and how to reach it. Three lines or more are the Contact tab
 * of Details, and fewer stay in its first tab, as on every record (Tyler,
 * 1 Jan 2027: "Combine relevant blocks into one big block with horizontal
 * tabs"). Decided as the record opens, so a line that is added or emptied never
 * moves the box it is being typed in.
 */
export function useContactTab(lines: readonly React.ReactNode[]) {
  const shown = lines.filter(Boolean)
  const [apart] = React.useState(shown.length > 2)
  const tab: RecordTab | null = apart ? { key: "contact", name: "Contact", lines: <PropertyRows>{shown}</PropertyRows> } : null
  return { inGeneral: apart ? null : shown, tab }
}

/** The first tab of a record's Details: its status, its type and the lines that belong to no other tab. */
export const generalTab = (lines: React.ReactNode): RecordTab => ({ key: "general", name: "General", lines })
