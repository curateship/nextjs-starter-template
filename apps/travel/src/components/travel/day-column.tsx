import * as React from "react"
import { useDroppable } from "@dnd-kit/core"
import { useSortable } from "@dnd-kit/sortable"
import {
  ChevronsLeftRightIcon,
  ChevronsRightLeftIcon,
  CircleCheckIcon,
  EllipsisVerticalIcon,
  Loader2Icon,
  PlusIcon,
  RouteIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine, MenuSection } from "@/components/shared/folding-menu"
import { dayLabel } from "@/components/travel/new-activity"
import { RemoveDaysDialog, type LostCards } from "@/components/travel/remove-days-dialog"
import { useTrip } from "@/components/travel/trip-context"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { addTripDay, removeTripDay } from "@/lib/api/travel/days"
import { saveDayInfo } from "@/lib/api/travel/trips"
import { showErrorToast } from "@/lib/toast/error-toast"
import { TYPE_COLOR_CHIP } from "@/lib/travel/activity-types"
import { FULL_DAY_MINUTES, formatMinutes } from "@/lib/travel/board"
import { formatDayDate, todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { MAX_TRIP_DAYS, type DayInfo } from "@/lib/travel/rules"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

/** A day column's drag id is its key after this, so it never meets a card's or a drop area's. */
export const COLUMN_DRAG = "column-drag|"

const COLUMN_WIDTH = 256
const FOLDED_WIDTH = 40
export const COLUMN_GAP = 12

/** The row of a day's lists that is the day next to it: the list opens with it in the middle (Travel polish 8, part 5). */
const showNextDay = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * Today's column sits raised off the board: the card's fill, a shadow and 4px
 * of lift, with the same light border as every other day (Tyler, 23 Dec 2026:
 * "replace this border on selected date with a shadow bg and raise affect").
 * Dark mode takes a lighter grey, since a shadow barely shows on black.
 * The lift is `translate`, so it never meets the drag's own `transform`.
 */
const TODAY_RAISED = "-translate-y-1 bg-card shadow-lg dark:bg-muted dark:shadow-black/50"

/**
 * One column of the board. A day's heading reads "Day 2 · Tue 4 Mar · Kyoto"
 * (task part 7), the date only on a dated trip, with the day's note under it.
 * Today's has a green Today chip in place of its date.
 * The description is written in place. The heading drags the whole
 * day to another place (task part 10), and its menu adds a day after, moves
 * the day, swaps it with another (Travel features 8, parts 6 and 7), copies
 * it onto another (task part 11) or removes it. The arrows, or a
 * double-click on the heading, fold it to a thin strip (task part 12 and
 * "Misc"). Ideas has its "+", its eye and its saved places.
 */
export function DayColumn({
  id,
  day,
  date,
  info,
  isToday,
  folded,
  fullWidth = false,
  count,
  onFold,
  onMoveDay,
  onSwapDay,
  rainOn,
  onCopyDay,
  dayDone,
  onMarkDone,
  onBestOrder,
  onFillDay,
  onDayAdded,
  readOnly = false,
  planned = null,
  addButton,
  children,
}: {
  /** The column's drop id: "ideas" or "day-3". */
  id: string
  day: number | null
  date: string | null
  info: DayInfo | null
  isToday: boolean
  folded: boolean
  /** On a phone the one day shown takes the whole width (task part 46). */
  fullWidth?: boolean
  /** Every activity on the day, whatever the search or Filter hides. */
  count: number
  onFold: () => void
  /** Moves the whole day, as dragging its heading does (Travel features 8, part 6). */
  onMoveDay: (to: number) => void
  /** Trades this day's cards with another's, hotels and flights staying (Travel features 8, part 7). */
  onSwapDay: (to: number) => void
  /** Another day's chance of rain out of 100, when it is in the same place and the forecast reaches it. */
  rainOn: (other: number) => number | null
  onCopyDay: (to: number) => void
  /** Every activity on the day is done already. */
  dayDone: boolean
  /** Ticks every activity on the day done, or not done when they all are (Travel features 6, part 7). */
  onMarkDone: () => void
  /** Puts the day's untimed cards in the quickest order to get round (Travel features part 5). */
  onBestOrder: () => void
  /** Asks AI for sights and meals in the day's free time (More Travel features part 6). */
  onFillDay: () => void
  /** Shows the day Add a day after made, once it is there. */
  onDayAdded: () => void
  /** No signal: no menu, no moving the day, and its description shows but doesn't edit. */
  readOnly?: boolean
  /** Minutes the day's timed cards fill, and how many of them are Done, for How full each day is (Travel features 3, part 8). Null on Ideas. */
  planned?: { planned: number; done: number } | null
  addButton: React.ReactNode
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const sortable = useSortable({ id: day === null ? `${id}-fixed` : COLUMN_DRAG + id, disabled: day === null || readOnly })
  const headingId = `board-column-${id}`
  const label = day === null ? "Ideas" : `Day ${day}`

  if (folded) {
    return (
      <section
        ref={(node) => {
          setNodeRef(node)
          sortable.setNodeRef(node)
        }}
        aria-labelledby={headingId}
        data-day-column={id}
        data-folded=""
        style={{ width: FOLDED_WIDTH }}
        className={cn(
          "flex min-h-56 shrink-0 flex-col items-center gap-2 rounded-lg border bg-muted/40 py-2",
          isOver && "ring-2 ring-ring",
          isToday && TODAY_RAISED
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Unfold ${label}`} onClick={onFold}>
              <ChevronsLeftRightIcon className="size-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Unfold {label}</TooltipContent>
        </Tooltip>
        <h3 id={headingId} className="flex items-center text-sm font-medium whitespace-nowrap [writing-mode:vertical-rl]">
          {label}
          {isToday ? (
            // On its side with the words, so its height and width swap over; its padding turns by itself.
            <TodayChip className="mt-1.5 h-fit w-5" />
          ) : date ? (
            <span className="font-normal whitespace-pre text-muted-foreground"> · {formatDayDate(date)}</span>
          ) : null}
        </h3>
      </section>
    )
  }

  return (
    <section
      ref={(node) => {
        setNodeRef(node)
        sortable.setNodeRef(node)
      }}
      aria-labelledby={headingId}
      data-day-column={id}
      data-today={isToday ? "" : undefined}
      style={{
        width: fullWidth ? "100%" : COLUMN_WIDTH,
        ...(sortable.transform
          ? { transform: `translate3d(${sortable.transform.x}px, 0, 0)`, transition: sortable.transition }
          : {}),
      }}
      className={cn(
        "group/column flex min-h-56 shrink-0 flex-col gap-2 rounded-lg border bg-muted/40 p-2",
        isOver && "ring-2 ring-ring",
        isToday && TODAY_RAISED,
        // The column being moved floats over the others as they make room.
        sortable.isDragging && "relative z-10 shadow-lg"
      )}
    >
      <div
        // 4px more under the heading than between cards, so the day's name and description read as a heading
        // (Tyler, 3 Nov 2026: "add some spacing here").
        className={cn("mb-1 flex min-h-7 items-start gap-1", day !== null && !readOnly && "cursor-grab active:cursor-grabbing")}
        // The heading is the handle; its buttons still click, since a drag starts only after 8px.
        {...(day !== null && !readOnly ? sortable.listeners : {})}
        // A double-click on the heading folds the day (task "Misc").
        onDoubleClick={day !== null ? onFold : undefined}
        aria-roledescription={day !== null ? "movable day" : undefined}
      >
        <div className="grid min-w-0 flex-1 gap-0.5">
          {day === null ? (
            <h3 id={headingId} className="flex items-center gap-2 px-1 pt-1 text-sm font-medium">
              Ideas
            </h3>
          ) : (
            <DayHeading
              headingId={headingId}
              day={day}
              date={date}
              info={info ?? { note: "" }}
              isToday={isToday}
              readOnly={readOnly}
            />
          )}
        </div>
        {day !== null ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Fold ${label}`}
                className="opacity-0 group-hover/column:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={onFold}
              >
                <ChevronsRightLeftIcon className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Fold {label}</TooltipContent>
          </Tooltip>
        ) : null}
        {addButton}
        {day !== null && !readOnly ? <DayMenu day={day} count={count} onMoveDay={onMoveDay} onSwapDay={onSwapDay} rainOn={rainOn} onCopyDay={onCopyDay} dayDone={dayDone} onMarkDone={onMarkDone} onBestOrder={onBestOrder} onFillDay={onFillDay} onDayAdded={onDayAdded} /> : null}
      </div>
      {day !== null && planned !== null ? <DayFullness label={label} minutes={planned.planned} done={planned.done} /> : null}
      {children}
    </section>
  )
}

/** A long trip's day too far from the screen to draw: its name and its room, so the board keeps its width (`use-near-days.ts`). */
export function FarDay({
  id,
  day,
  date,
  folded,
  minHeight,
}: {
  id: string
  day: number
  date: string | null
  folded: boolean
  minHeight: number
}) {
  return (
    <section
      aria-labelledby={`board-column-${id}`}
      data-day-column={id}
      style={{ width: folded ? FOLDED_WIDTH : COLUMN_WIDTH, minHeight: minHeight || undefined }}
      className="min-h-56 shrink-0 overflow-hidden rounded-lg border bg-muted/40 p-2"
    >
      <h3 id={`board-column-${id}`} className="px-1 pt-1 text-sm font-medium whitespace-nowrap">
        Day {day}
        {date ? <span className="text-xs font-normal text-muted-foreground"> · {formatDayDate(date)}</span> : null}
      </h3>
    </section>
  )
}

/**
 * How full the day is (Travel features 3, part 8; Tyler, 5 Nov 2026: "12
 * hours, warn past it"): a thin bar of the timed cards' hours against 12,
 * in the warning colour past 12. The hours on Done cards are green from the
 * left (task "Misc 3": "When a task is completed change part of this bar to
 * green"). Past 12 hours the bar is full and the green is its share of the
 * whole day. The hours show on hover.
 */
function DayFullness({ label, minutes, done }: { label: string; minutes: number; done: number }) {
  const over = minutes > FULL_DAY_MINUTES
  const whole = Math.max(minutes, FULL_DAY_MINUTES)
  const text = minutes
    ? `${formatMinutes(minutes)} of 12h planned${over ? ", more than 12 hours" : ""}${done ? `, ${formatMinutes(done)} done` : ""}`
    : "Nothing timed yet"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div className="-mt-1 px-1 py-1" tabIndex={0} aria-label={`${label}: ${text}`}>
          {/* The shell's Meter draws one share; this bar needs two, so it is drawn here in the Meter's own look. */}
          <div
            role="meter"
            aria-label={`${label} planned`}
            aria-valuenow={Math.min(minutes, FULL_DAY_MINUTES)}
            aria-valuemin={0}
            aria-valuemax={FULL_DAY_MINUTES}
            aria-valuetext={text}
            className="relative h-1 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn(
                "absolute inset-y-0 left-0 rounded-full transition-[width] motion-reduce:transition-none",
                over ? "bg-amber-500 dark:bg-amber-400" : "bg-muted-foreground/40"
              )}
              style={{ width: `${(minutes / whole) * 100}%` }}
            />
            {done ? (
              <div
                data-day-done=""
                className="absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] motion-reduce:transition-none dark:bg-emerald-400"
                style={{ width: `${(Math.min(done, minutes) / whole) * 100}%` }}
              />
            ) : null}
          </div>
        </div>
      </TooltipTrigger>
      <TooltipContent>{text}</TooltipContent>
    </Tooltip>
  )
}

/** In place of today's date (Tyler, 27 Dec 2026: "if its today. replace the date with "Today" in green chip"). */
function TodayChip({ className }: { className?: string }) {
  return <Badge variant="secondary" className={cn(TYPE_COLOR_CHIP.green, className)}>Today</Badge>
}

/**
 * "Day 2 · Thu 3 Dec", then the day's description, written in place (task "Misc": "Remove clicking the
 * title dropdown instead add inline discription there"); each saves when it's
 * left or on Enter, and Escape puts it back.
 */
function DayHeading({
  headingId,
  day,
  date,
  info,
  isToday,
  readOnly,
}: {
  headingId: string
  day: number
  date: string | null
  info: DayInfo
  isToday: boolean
  readOnly: boolean
}) {
  const { page, refresh } = useTrip()
  const [run] = useTripAction(getTravelErrorMessage)
  const save = (patch: Partial<DayInfo>) =>
    run(async () => {
      await saveDayInfo({ tripId: page.trip.id, day, note: info.note, ...patch })
      await refresh()
    })

  return (
    <div className="grid min-w-0 gap-0.5 px-1 pt-1">
      {/* "Day 3 · Tue 19 Jan": the date beside the day's name, in place of the count and the old city line
          (Tyler, 3 Nov 2026: "Move the date here so it'll look like Day 3 - Tue 19 Jan", "Remove this text"). */}
      <h3 id={headingId} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm font-medium">
        <span className="whitespace-nowrap">Day {day}</span>
        {/* A size under the day's name (Tyler, 3 Nov 2026: "Reduce the date font size a bit"), and always whole. */}
        {isToday ? (
          <TodayChip />
        ) : date ? (
          <span className="text-xs font-normal whitespace-nowrap text-muted-foreground">· {formatDayDate(date)}</span>
        ) : null}
      </h3>
      {readOnly ? (
        info.note ? <p className="line-clamp-2 text-xs break-words text-muted-foreground">{info.note}</p> : null
      ) : <InlineText
        label={`Day ${day}'s description`}
        value={info.note}
        placeholder="Add a description"
        maxLength={200}
        multiline
        onSave={(note) => save({ note })}
      />}
    </div>
  )
}

/**
 * A short piece of text written in place: shown as text, and a box to type in
 * once clicked. An empty one shows its placeholder only while the column is
 * pointed at, so empty days stay quiet. The box grows to show every word of
 * it (Travel polish 4, part 4), and closes once the save is in: a refused one
 * leaves it open with the words still in it (Travel polish 3, part 4).
 */
function InlineText({
  label,
  value,
  placeholder,
  maxLength,
  multiline = false,
  onSave,
}: {
  label: string
  value: string
  placeholder: string
  maxLength: number
  multiline?: boolean
  onSave: (next: string) => Promise<boolean>
}) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(value)
  const [saving, setSaving] = React.useState(false)
  // Enter saves, and leaving the box while that save runs mustn't save again.
  const pending = React.useRef(false)
  const box = React.useRef<HTMLTextAreaElement>(null)
  // The box opens with the cursor after the last word.
  React.useEffect(() => {
    if (editing) box.current?.setSelectionRange(box.current.value.length, box.current.value.length)
  }, [editing])

  async function commit() {
    if (pending.current) return
    const next = draft.trim()
    if (next !== value) {
      pending.current = true
      setSaving(true)
      const ok = await onSave(next)
      pending.current = false
      setSaving(false)
      if (!ok) return
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <textarea
        ref={box}
        autoFocus
        rows={1}
        aria-label={label}
        value={draft}
        maxLength={maxLength}
        placeholder={placeholder}
        readOnly={saving}
        aria-busy={saving}
        // The column's heading drags the day; typing here mustn't start a drag.
        onPointerDown={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        // One paragraph: a pasted line break becomes a space, and Enter saves.
        onChange={(event) => setDraft(event.target.value.replace(/\s*\n\s*/g, " "))}
        onBlur={() => void commit()}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            void commit()
          }
          if (event.key === "Escape") {
            event.preventDefault()
            if (pending.current) return
            setDraft(value)
            setEditing(false)
          }
        }}
        className="block field-sizing-content w-full min-w-0 resize-none rounded-sm border-0 bg-transparent p-0 text-xs break-words text-foreground outline-none ring-1 ring-ring/60"
      />
    )
  }
  return (
    <button
      type="button"
      aria-label={value ? `${label}: ${value}. Press to change it.` : `${label}: ${placeholder}`}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onClick={() => {
        setDraft(value)
        setEditing(true)
      }}
      className={cn(
        "min-w-0 rounded-sm text-left text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        multiline ? "line-clamp-2 break-words" : "truncate",
        !value && "opacity-0 group-hover/column:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      )}
    >
      {value || placeholder}
    </button>
  )
}

/**
 * A day's own menu, the shared folding menu (Travel polish 2, part 6): add a day after it, tick
 * everything on it done, fill it with AI, put it in its best order, move it, swap it with another
 * day, copy it onto another day, remove it.
 */
function DayMenu({
  day,
  count,
  onMoveDay,
  onSwapDay,
  rainOn,
  onCopyDay,
  dayDone,
  onMarkDone,
  onBestOrder,
  onFillDay,
  onDayAdded,
}: {
  day: number
  count: number
  onMoveDay: (to: number) => void
  onSwapDay: (to: number) => void
  rainOn: (other: number) => number | null
  onCopyDay: (to: number) => void
  dayDone: boolean
  onMarkDone: () => void
  onBestOrder: () => void
  onFillDay: () => void
  onDayAdded: () => void
}) {
  const { page, refresh } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [open, setOpen] = React.useState(false)
  // The list of days that is open, one at a time.
  const [list, setList] = React.useState<"move" | "swap" | "copy" | null>(null)
  const [removing, setRemoving] = React.useState(false)

  async function addAfter() {
    const added = await run(async () => {
      await addTripDay(trip.id, day)
      await refresh()
    })
    if (added) onDayAdded()
  }

  const remove = (cards: LostCards) =>
    run(async () => {
      await removeTripDay(trip.id, day, cards)
      await refresh()
    })

  /** An action that closes the menu first. */
  const pick = (action: () => void) => () => {
    setOpen(false)
    action()
  }

  // No row sits greyed: one that can't run says why and changes nothing (Travel polish 4, part 1).
  const orSay = (why: string | false, action: () => void) => pick(() => (why ? showErrorToast(why) : action()))
  const nothingTo = (verb: string) => count === 0 && `Day ${day} has no activities to ${verb}.`
  const noOther = (what: string) => trip.days < 2 && `The trip has no other day to ${what}.`

  // This day isn't in its own lists, so they open on the one after it, or on the one before the trip's last day.
  const nextDay = day === trip.days ? day - 1 : day + 1

  /** "Move day to" and its kind: a row that folds open the trip's other days. */
  const dayList = (which: "move" | "swap" | "copy", label: string, why: string | false, onPick: (to: number) => void) => (
    <MenuSection
      label={label}
      value=""
      open={list === which}
      onToggle={() => (why ? showErrorToast(why) : setList((was) => (was === which ? null : which)))}
    >
      {/* Made only while open, since a trip can have 365 days. */}
      {list === which
        ? Array.from({ length: trip.days }, (_, index) => index + 1)
            .filter((other) => other !== day)
            .map((other) => {
              const rain = which === "swap" ? rainOn(other) : null
              return (
                <MenuAction key={other} icon={null} onClick={pick(() => onPick(other))}>
                  <span ref={other === nextDay ? showNextDay : undefined} className="truncate">
                    {dayLabel(other, trip.startDate, today)}
                    {/* Any chance at all, since the lowest is the one to pick; the Board's own line starts at 30. */}
                    {rain === null ? null : <span className="text-muted-foreground"> · {rain}% rain</span>}
                  </span>
                </MenuAction>
              )
            })
        : null}
    </MenuSection>
  )

  return (
    // The menu and the window sit in the day's heading and over the board: a press in them mustn't drag the day,
    // fold it, pan the board or, on a phone, swipe to another day.
    <div
      className="contents"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      <FoldingMenu
        label={`More for Day ${day}`}
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (next) setList(null)
        }}
        trigger={
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for Day ${day}`} disabled={busy}>
            {busy ? <Loader2Icon className="size-4 animate-spin" /> : <EllipsisVerticalIcon className="size-4" />}
          </Button>
        }
      >
        <MenuAction
          icon={<PlusIcon className="size-4" />}
          onClick={orSay(trip.days >= MAX_TRIP_DAYS && TRAVEL_ERRORS.tooManyDays, () => void addAfter())}
        >
          Add a day after
        </MenuAction>
        <MenuAction icon={<CircleCheckIcon className="size-4" />} onClick={orSay(nothingTo("mark done"), onMarkDone)}>
          {dayDone ? "Mark the day not done" : "Mark the day done"}
        </MenuAction>
        {/* More Travel features part 6: "Timed, in the gaps". Without an AI key the window says so. */}
        <MenuAction icon={<SparklesIcon className="size-4" />} onClick={pick(onFillDay)}>
          Fill this day
        </MenuAction>
        {/* Tyler, 3 Nov 2026: "From the hotel". Without a Google key it says so when pressed. */}
        <MenuAction
          icon={<RouteIcon className="size-4" />}
          onClick={orSay(count < 2 && "Best order needs two activities on the day.", onBestOrder)}
        >
          Best order
        </MenuAction>
        {dayList("move", "Move day to", noOther("move to"), onMoveDay)}
        {dayList("swap", "Swap with", noOther("swap with"), onSwapDay)}
        {dayList("copy", "Copy day to", nothingTo("copy") || noOther("copy to"), onCopyDay)}
        <MenuLine />
        <MenuAction
          icon={<Trash2Icon className="size-4" />}
          destructive
          onClick={orSay(trip.days < 2 && TRAVEL_ERRORS.lastDay, () => (count === 0 ? void remove("ideas") : setRemoving(true)))}
        >
          Remove this day
        </MenuAction>
      </FoldingMenu>
      <RemoveDaysDialog
        open={removing}
        title={`Remove Day ${day}?`}
        count={count}
        description={`Day ${day} has ${count === 1 ? "1 activity" : `${count} activities`}. Later days move back by one${trip.startDate ? ", and the trip ends a day sooner" : ""}.`}
        onRemove={remove}
        onClose={() => setRemoving(false)}
      />
    </div>
  )
}
