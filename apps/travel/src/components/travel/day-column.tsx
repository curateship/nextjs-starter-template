import * as React from "react"
import { useDroppable } from "@dnd-kit/core"
import { useSortable } from "@dnd-kit/sortable"
import { ChevronsLeftRightIcon, ChevronsRightLeftIcon } from "lucide-react"

import { DayDescription } from "@/components/travel/day-description"
import { DayFullness } from "@/components/travel/day-fullness"
import { DayMenu, NONE_TIMED, useDayMenu, type DayRepeats, type TimedCards } from "@/components/travel/day-menu"
import { TodayChip } from "@/components/shared/today-chip"
import { useDateFirst } from "@/components/travel/use-day-label"
import type { DayDescriptions } from "@/components/travel/use-shared-descriptions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatHours } from "@/lib/travel/board"
import { formatDayDate, weekday } from "@/lib/travel/dates"
import type { DayBar } from "@/lib/travel/day-bar"
import type { HoursSpan } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/** A day column's drag id is its key after this, so it never meets a card's or a drop area's. */
export const COLUMN_DRAG = "column-drag|"

const COLUMN_WIDTH = 256
const FOLDED_WIDTH = 40
export const COLUMN_GAP = 12

/** A column's grey, which its heading has too as it stays in view over the cards, so it lets nothing through. */
const COLUMN_FILL = "bg-(--column) [--column:color-mix(in_oklab,var(--muted)_40%,var(--card))]"
/**
 * Today and the days still to come are white in light mode (Tyler, 28 Dec 2026:
 * "upcomming days bg should be white"), and the days gone by keep the grey.
 * White cards were lost on the white, so theirs are a faint grey (the same day:
 * "make bg faint gray color", then "card bg should be even lighter"). Ticked, a
 * card is a step darker than that grey, which is what the accent is for.
 */
const WHITE_FILL =
  "not-dark:[--column:var(--card)] not-dark:[--accent:color-mix(in_oklab,var(--foreground)_6%,var(--card))] not-dark:[--day-card:color-mix(in_oklab,var(--foreground)_1.5%,var(--card))]"
/**
 * A Saturday or a Sunday gone by is a touch darker (Travel features 9, part 92). It was over twice as far from the
 * other days' until Tyler asked for a much lighter grey (27 Dec 2026). It is the grey of the day's bar and of a time
 * pointed at, so those are a step darker in it.
 */
const WEEKEND_FILL =
  "not-dark:[--column:color-mix(in_oklab,var(--foreground)_3.5%,var(--card))] not-dark:[--muted:color-mix(in_oklab,var(--foreground)_6%,var(--card))]"
/** In dark mode every weekend is, and it stays under the cards' own. */
const WEEKEND_DARK = "dark:[--column:color-mix(in_oklab,var(--background)_35%,var(--card))]"
/** Today has its own fill, on a weekend too. */
const columnFill = (date: string | null, { isToday = false, upcoming }: { isToday?: boolean; upcoming: boolean }) => {
  const weekend = !isToday && date !== null && [0, 6].includes(weekday(date))
  return cn(COLUMN_FILL, weekend && WEEKEND_DARK, upcoming ? WHITE_FILL : weekend && WEEKEND_FILL)
}

/**
 * Today's column sits raised off the board, with a shadow and 4px of lift and
 * the same light border as every other day (Tyler, 23 Dec 2026: "replace this
 * border on selected date with a shadow bg and raise affect"). Dark mode takes
 * a lighter grey, since a shadow barely shows on black. The lift is
 * `translate`, so it never meets the drag's own `transform`.
 */
const TODAY_RAISED = "-translate-y-1 shadow-lg dark:shadow-black/50 dark:[--column:var(--muted)]"

/**
 * One column of the board. A day's heading reads "Day 2 · Tue 4 Mar" (task
 * part 7), the date only on a dated trip, and first when the ⋮ says so. Today's
 * has a green Today chip in place of its date. Under it are the day's bar, then
 * its description, written in place. The heading and the bar stay at the top as
 * a long day is scrolled (Travel features 9, part 93). The heading drags the whole
 * day to another place (task part 10), and its menu adds a day after, moves
 * the day, swaps it with another (Travel features 8, parts 6 and 7), copies
 * it onto another (task part 11) or removes it. Its "+" can open the
 * description. The arrows before it fold the day to a thin strip, and show
 * while the day is pointed at (Tyler, 27 Dec 2026: "move it back here and make
 * it hover over"). Ideas has its "+", its eye and its saved places.
 */
export function DayColumn({
  id,
  day,
  date,
  note = "",
  descriptions,
  foundByNote = false,
  isToday,
  upcoming,
  folded,
  fullWidth = false,
  count,
  onFold,
  onMoveDay,
  onSwapDay,
  rainOn,
  onCopyDay,
  repeats = null,
  onSkipRepeats,
  timed = NONE_TIMED,
  timesShown,
  onToggleTimes,
  onLockTimes,
  onClearTimes,
  dayDone,
  onMarkDone,
  onBestOrder,
  onFillDay,
  onDayAdded,
  tick,
  readOnly = false,
  bar = null,
  ownHours = null,
  addButton,
  children,
}: {
  /** The column's drop id: "ideas" or "day-3". */
  id: string
  day: number | null
  date: string | null
  /** The day's description. */
  note?: string
  /** Writes, clears and stretches it. */
  descriptions?: DayDescriptions
  /** A search found the day by its description alone, and says so (Travel features 9, part 107). */
  foundByNote?: boolean
  isToday: boolean
  /** Not over yet: today, a day after it, or any day of a trip with no dates. */
  upcoming: boolean
  folded: boolean
  /** On a phone the one day shown takes the whole width (task part 46). */
  fullWidth?: boolean
  /** Every activity on the day, whatever the search or Filter hides. */
  count: number
  /** Folds the day, or opens a folded one. */
  onFold: () => void
  /** Moves the whole day, as dragging its heading does (Travel features 8, part 6). */
  onMoveDay: (to: number) => void
  /** Trades this day's cards with another's, hotels and flights staying (Travel features 8, part 7). */
  onSwapDay: (to: number) => void
  /** Another day's chance of rain out of 100, when it is in the same place and the forecast reaches it. */
  rainOn: (other: number) => number | null
  onCopyDay: (to: number[]) => void
  repeats?: DayRepeats
  onSkipRepeats?: (skip: boolean) => void
  timed?: TimedCards
  /** Whether the day lists its times, and the way to turn that round on this day alone (Travel features 9, part 91). */
  timesShown: boolean
  onToggleTimes: () => void
  /** Locks every timed card's time, or unlocks them (Travel features 9, part 63). */
  onLockTimes?: (lock: boolean) => void
  /** Takes the start time off every card that isn't locked (Travel features 9, part 73). */
  onClearTimes?: () => Promise<boolean>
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
  /** The day's own tick box, under Select. */
  tick?: { ticked: boolean; onToggle: () => void }
  /** How full the day is (Travel features 3, part 8). Null on Ideas. */
  bar?: DayBar | null
  /** The day's own hours, when they aren't the trip's (Travel features 9, part 82). */
  ownHours?: HoursSpan | null
  /** Its buttons before the ⋮. The "+" calls `onDescribe` to have the description written. */
  addButton: (onDescribe: () => void) => React.ReactNode
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id })
  const sortable = useSortable({ id: day === null ? `${id}-fixed` : COLUMN_DRAG + id, disabled: day === null || readOnly })
  const menu = useDayMenu()
  const [describing, setDescribing] = React.useState(false)
  const dateFirst = useDateFirst()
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
          // It stays in view as a long day beside it is scrolled, as the other days' headings do.
          "sticky top-3 flex min-h-56 shrink-0 flex-col items-center gap-2 rounded-lg border py-2",
          columnFill(date, { isToday, upcoming }),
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
        {tick && day !== null ? <DayTick day={day} {...tick} /> : null}
        <h3 id={headingId} className="flex items-center text-sm font-medium whitespace-nowrap [writing-mode:vertical-rl]">
          {dateFirst && date && !isToday ? <span className="font-normal whitespace-pre text-muted-foreground">{formatDayDate(date)} · </span> : null}
          {label}
          {isToday ? (
            // On its side with the words, so its height and width swap over; its padding turns by itself.
            <TodayChip className="mt-1.5 h-fit w-5" />
          ) : date && !dateFirst ? (
            <span className="font-normal whitespace-pre text-muted-foreground"> · {formatDayDate(date)}</span>
          ) : null}
        </h3>
        {/* Travel features 9, part 103: cut short here, and whole when it is pointed at. */}
        {note ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <p
                tabIndex={0}
                className="max-h-48 truncate rounded-sm text-xs text-muted-foreground [writing-mode:vertical-rl] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {note}
              </p>
            </TooltipTrigger>
            <TooltipContent side="right" className="max-w-64">
              {note}
            </TooltipContent>
          </Tooltip>
        ) : null}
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
        "group/column flex min-h-56 shrink-0 flex-col rounded-lg border p-2",
        columnFill(date, { isToday, upcoming }),
        isOver && "ring-2 ring-ring",
        isToday && TODAY_RAISED,
        // The column being moved floats over the others as they make room.
        sortable.isDragging && "relative z-10 shadow-lg"
      )}
    >
      {/* Over the cards as they go under it, and under Ideas while that is pinned. Today's column is lifted 4px, so its
          heading stops 4px lower to be whole. */}
      <div
        data-day-top=""
        className={cn("sticky z-[2] -mx-2 -mt-2 grid gap-1 rounded-t-lg bg-(--column) px-2 pt-2 pb-1.5", isToday ? "top-1" : "top-0")}
        // The ⋮ menu where the pointer is (Travel features 9, part 102).
        onContextMenu={
          day === null || readOnly
            ? undefined
            : (event) => {
                // A menu opened from the heading reports its right-clicks here too, though it isn't in it.
                if (!event.currentTarget.contains(event.target as Node)) return
                event.preventDefault()
                menu.openHere({ x: event.clientX, y: event.clientY })
              }
        }
      >
        <div
          className={cn("flex min-h-7 items-start gap-1", day !== null && !readOnly && "cursor-grab active:cursor-grabbing")}
          // The heading is the handle; its buttons still click, since a drag starts only after 8px.
          {...(day !== null && !readOnly ? sortable.listeners : {})}
          aria-roledescription={day !== null ? "movable day" : undefined}
        >
          {tick && day !== null ? <DayTick day={day} {...tick} className="mt-1.5 ml-1" /> : null}
          {/* A double-click here would mark a word of the date. */}
          <div className="grid min-w-0 flex-1 gap-0.5 select-none">
            {day === null ? (
              <h3 id={headingId} className="flex items-center gap-2 px-1 pt-1 text-sm font-medium">
                Ideas
              </h3>
            ) : (
              <DayHeading headingId={headingId} day={day} date={date} dateFirst={dateFirst} isToday={isToday} hours={ownHours} onHours={readOnly ? undefined : () => menu.openAt("hours")} />
            )}
          </div>
          {/* A phone shows one day at a time, so it folds none. */}
          {day !== null && !fullWidth ? (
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
          ) : null}
          {addButton(() => setDescribing(true))}
          {day !== null && !readOnly ? <DayMenu menu={menu} day={day} count={count} onMoveDay={onMoveDay} onSwapDay={onSwapDay} rainOn={rainOn} onCopyDay={onCopyDay} repeats={repeats} onSkipRepeats={onSkipRepeats} timed={timed} timesShown={timesShown} onToggleTimes={onToggleTimes} onLockTimes={onLockTimes} onClearTimes={onClearTimes} dayDone={dayDone} onMarkDone={onMarkDone} onBestOrder={onBestOrder} onFillDay={onFillDay} onDayAdded={onDayAdded} /> : null}
        </div>
        {bar ? <DayFullness label={label} bar={bar} /> : null}
      </div>
      {/* Under the bar (Tyler, 27 Dec 2026: "Move discription here"), and it goes with the cards. 4px more under it
          than between cards, so the day's name, bar and description read as a heading (Tyler, 3 Nov 2026: "add some
          spacing here"). With none, what is under the bar comes up to it (Tyler, 27 Dec 2026: "if theres no discription
          then remove the gap"). */}
      <div className={cn("grid", day === null ? "mb-2" : note || describing ? "mb-3" : "mb-1")}>
        {day !== null ? <DayDescription day={day} note={note} descriptions={(!readOnly && descriptions) || null} writing={describing} onWriting={setDescribing} /> : null}
        {foundByNote ? <p className="px-1 text-xs text-muted-foreground">Found by its description</p> : null}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

/** Ticks a whole day under Select, which isn't ticking its cards (Travel features 9, part 149). */
export function DayTick({ day, ticked, onToggle, className }: { day: number; ticked: boolean; onToggle: () => void; className?: string }) {
  return (
    <Checkbox
      checked={ticked}
      onCheckedChange={onToggle}
      aria-label={`Select Day ${day}`}
      className={cn("shrink-0 bg-card", className)}
      // The heading it is on drags the day.
      onPointerDown={(event) => event.stopPropagation()}
    />
  )
}

/** A long trip's day too far from the screen to draw: its name and its room, so the board keeps its width (`use-near-days.ts`). */
export function FarDay({
  id,
  day,
  date,
  upcoming,
  folded,
  minHeight,
}: {
  id: string
  day: number
  date: string | null
  upcoming: boolean
  folded: boolean
  minHeight: number
}) {
  const dateFirst = useDateFirst()
  return (
    <section
      aria-labelledby={`board-column-${id}`}
      data-day-column={id}
      style={{ width: folded ? FOLDED_WIDTH : COLUMN_WIDTH, minHeight: minHeight || undefined }}
      className={cn("min-h-56 shrink-0 overflow-hidden rounded-lg border p-2", columnFill(date, { upcoming }))}
    >
      <h3 id={`board-column-${id}`} className="px-1 pt-1 text-sm font-medium whitespace-nowrap">
        {date && dateFirst ? <span className="text-xs font-normal text-muted-foreground">{formatDayDate(date)} · </span> : null}
        Day {day}
        {date && !dateFirst ? <span className="text-xs font-normal text-muted-foreground"> · {formatDayDate(date)}</span> : null}
      </h3>
    </section>
  )
}

/** "Day 2 · Thu 3 Dec", and under it the day's own hours, which open Hours in its ⋮ (Travel features 9, part 82). */
function DayHeading({
  headingId,
  day,
  date,
  dateFirst,
  isToday,
  hours,
  onHours,
}: {
  headingId: string
  day: number
  date: string | null
  /** "Tue 19 Jan · Day 3" (Travel features 9, part 101). Today's chip stays after its day either way. */
  dateFirst: boolean
  isToday: boolean
  hours: HoursSpan | null
  onHours?: () => void
}) {
  return (
    <div className="min-w-0 px-1 pt-1">
      {/* "Day 3 · Tue 19 Jan": the date beside the day's name, in place of the count and the old city line
          (Tyler, 3 Nov 2026: "Move the date here so it'll look like Day 3 - Tue 19 Jan", "Remove this text"). */}
      <h3 id={headingId} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm font-medium">
        {dateFirst && date && !isToday ? <span className="whitespace-nowrap">{formatDayDate(date)}</span> : null}
        {dateFirst && date && !isToday ? (
          <span className="text-xs font-normal whitespace-nowrap text-muted-foreground">· Day {day}</span>
        ) : (
          <span className="whitespace-nowrap">Day {day}</span>
        )}
        {/* A size under the day's name (Tyler, 3 Nov 2026: "Reduce the date font size a bit"), and always whole. */}
        {isToday ? (
          <TodayChip />
        ) : date && !dateFirst ? (
          <span className="text-xs font-normal whitespace-nowrap text-muted-foreground">· {formatDayDate(date)}</span>
        ) : null}
      </h3>
      {hours && onHours ? (
        <button
          type="button"
          aria-label={`Day ${day}'s hours: ${formatHours(hours)}. Click to change them.`}
          onClick={onHours}
          // On one line beside a tick box too, going on under the buttons.
          className="rounded-sm text-xs whitespace-nowrap text-muted-foreground tabular-nums hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {formatHours(hours)}
        </button>
      ) : hours ? (
        <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{formatHours(hours)}</p>
      ) : null}
    </div>
  )
}
