import * as React from "react"
import {
  ArrowLeftIcon,
  BookmarkCheckIcon,
  BookmarkMinusIcon,
  BookmarkPlusIcon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  CopyIcon,
  CopyPlusIcon,
  FlagIcon,
  HourglassIcon,
  ListChecksIcon,
  LockIcon,
  LockOpenIcon,
  RepeatIcon,
  SplitSquareVerticalIcon,
  Trash2Icon,
} from "lucide-react"

import { AddToAnotherTrip } from "@/components/travel/add-to-trip"
import type { BoardActions } from "@/components/travel/board-actions"
import { PointAnchor } from "@/components/travel/board-card"
import { useTrip } from "@/components/travel/trip-context"
import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { goingCard } from "@/components/travel/place-actions"
import { TAKE_OFF } from "@/components/travel/place-day"
import { RepeatCardDialog } from "@/components/travel/repeat-card-dialog"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useDayPlan } from "@/components/travel/use-day-plan"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { formatMinutes, formatTime, minutesOf } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { nextAfter } from "@/lib/travel/day-plan"
import { LENGTHS, parseLength } from "@/lib/travel/lengths"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"

/** A list opens on the row the card is on. */
const showTicked = tickedRowRef("[data-radix-scroll-area-viewport]")

type View = "main" | "days" | "copy" | "time" | "length" | "typed"
const TITLES: Record<Exclude<View, "main">, string> = {
  days: "Move to day",
  copy: "Copy to days",
  time: "Set a time",
  length: "Set length",
  typed: "Set length",
}

/** A list of days, with the back row, the box to find one in and Copy around it. */
const LIST_HEIGHT = "max-h-[min(20rem,calc(var(--radix-dropdown-menu-content-available-height)-9rem))]"

/**
 * The right-click menu on a card (task part 15), copied from Project's
 * `task-right-click.tsx`: Mass select first, as Project's rows start (the
 * Admin 3 panel design, Tyler, 6 Nov 2026). The rows with an arrow open a list
 * of their own in the same menu, with a way back: Copy to days, Move to day,
 * Set a time and Set length (Travel features 9, stage 4). No row opens the
 * card, which a click does (Tyler, 28 Dec 2026: "remove the open link"). On a
 * phone a long press opens the menu too, which is how a card moves between
 * days there (task part 46). Delete is under the rows, not among them, so a
 * short window never hides it (Tyler, 27 Dec 2026: "right click is missing
 * delete").
 */
export function CardMenu({
  at,
  activity,
  days,
  startDate,
  actions,
  massSelect,
  onClose,
}: {
  at: { x: number; y: number }
  activity: Activity
  days: number
  startDate: string | null
  actions: BoardActions
  /** Turned on from here, this card starts ticked. Only where the board has Mass select. */
  massSelect?: { on: boolean; onToggle: () => void }
  onClose: () => void
}) {
  const { page: trip, yours } = useTrip()
  const placeSaved = trip.savedIds.includes(activity.id)
  const [view, setView] = React.useState<View>("main")
  // The window that asks which days, which the menu gives way to (part 108).
  const [repeating, setRepeating] = React.useState(false)
  // Add to another trip's box, which the menu gives way to as well.
  const [sending, setSending] = React.useState(false)
  const [copyTo, setCopyTo] = React.useState<readonly number[]>([])
  const everyDay = Array.from({ length: days }, (_, index) => index + 1)
  const halves = actions.halvesOf(activity)
  const step = (next: View) => (event: Event) => {
    event.preventDefault()
    setView(next)
  }

  const tick = (day: number) => setCopyTo((was) => (was.includes(day) ? was.filter((each) => each !== day) : [...was, day]))
  /** The card's own day is ticked, not greyed, and picking it changes nothing (Travel polish 5, part 14). */
  const moveTo = (day: number | null) => (activity.day === day ? undefined : void actions.moveTo(activity, day))

  function copy(event: Event) {
    if (copyTo.length) {
      void actions.copyToDays(activity, [...copyTo])
      return
    }
    event.preventDefault()
    showErrorToast("Tick the days to copy it to first.")
  }

  if (repeating) return <RepeatCardDialog activity={activity} onClose={onClose} />
  if (sending) return <AddToAnotherTrip at={at} tripId={trip.trip.id} place={goingCard(activity)} onClose={onClose} />
  return (
    // Not modal, so a right-click on another card moves the menu there in one go.
    <DropdownMenu open onOpenChange={(open) => (open ? undefined : onClose())} modal={false}>
      <DropdownMenuTrigger asChild>
        <PointAnchor x={at.x} y={at.y} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        // A list of days is wider, so "Day 12 · Wed 12 Mar" and "1:00 PM taken" fit on one line.
        className={cn("overflow-hidden", view === "days" || view === "copy" ? "w-64" : "w-52")}
        onKeyDownCapture={typeToFind}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {view === "main" ? null : (
          <>
            <DropdownMenuItem onSelect={step(view === "typed" ? "length" : "main")}>
              <ArrowLeftIcon className="size-4" />
              {TITLES[view]}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {view === "days" ? (
          <DayFinder
            first="Ideas"
            days={everyDay}
            startDate={startDate}
            onPick={(day) => {
              onClose()
              moveTo(day)
            }}
            viewportClassName={LIST_HEIGHT}
          >
            {(day) => {
              const here = activity.day === day
              return (
                <DropdownMenuItem ref={here ? showTicked : undefined} onSelect={() => moveTo(day)}>
                  <DayName activity={activity} day={day} startDate={startDate} />
                  {here ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
                </DropdownMenuItem>
              )
            }}
          </DayFinder>
        ) : view === "copy" ? (
          <DayFinder
            days={everyDay.filter((day) => day !== activity.day)}
            startDate={startDate}
            // Enter ticks the day, and another can be typed.
            onPick={(day) => tick(day!)}
            viewportClassName={LIST_HEIGHT}
          >
            {(day) => (
              <DropdownMenuCheckboxItem
                ref={day === (activity.day ?? 0) + 1 ? showTicked : undefined}
                checked={copyTo.includes(day!)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => tick(day!)}
              >
                <DayName activity={activity} day={day} startDate={startDate} />
              </DropdownMenuCheckboxItem>
            )}
          </DayFinder>
        ) : (
          <ScrollArea
            viewportClassName={
              view === "main"
                ? "max-h-[calc(var(--radix-dropdown-menu-content-available-height)-3.5rem)]"
                : "max-h-[min(24rem,calc(var(--radix-dropdown-menu-content-available-height)-5.5rem))]"
            }
          >
            {view === "time" ? (
              <TimeItems activity={activity} freeOnly onPick={(startTime) => void actions.setField(activity, { startTime })} />
            ) : view === "length" ? (
              <LengthItems
                activity={activity}
                onPick={(durationMinutes) => void actions.setField(activity, { durationMinutes })}
                onOther={step("typed")}
              />
            ) : view === "typed" ? (
              <TypedLength
                onSave={(durationMinutes) => {
                  onClose()
                  void actions.setField(activity, { durationMinutes })
                }}
              />
            ) : (
              <>
                <DropdownMenuLabel className="truncate">{activity.title}</DropdownMenuLabel>
                {massSelect ? (
                  <>
                    <DropdownMenuItem onSelect={massSelect.onToggle}>
                      <ListChecksIcon className="size-4" />
                      {massSelect.on ? "Hide select" : "Mass select"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuItem onSelect={() => void actions.duplicate(activity)}>
                  <CopyIcon className="size-4" />
                  Duplicate
                </DropdownMenuItem>
                <StepItem icon={<CopyPlusIcon className="size-4" />} onSelect={step("copy")}>
                  Copy to days
                </StepItem>
                <StepItem icon={<CalendarDaysIcon className="size-4" />} onSelect={step("days")}>
                  Move to day
                </StepItem>
                {yours?.otherTrips ? (
                  <DropdownMenuItem
                    onSelect={(event) => {
                      event.preventDefault()
                      setSending(true)
                    }}
                  >
                    <CalendarPlusIcon className="size-4" />
                    Add to another trip
                  </DropdownMenuItem>
                ) : null}
                {/* A stay is one card over its nights, so it never repeats. */}
                {activity.nights ? null : (
                  <DropdownMenuItem
                    onSelect={(event) => {
                      event.preventDefault()
                      setRepeating(true)
                    }}
                  >
                    <RepeatIcon className="size-4" />
                    Repeat
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <StepItem icon={<ClockIcon className="size-4" />} onSelect={step("time")}>
                  Set a time
                </StepItem>
                <StepItem icon={<HourglassIcon className="size-4" />} onSelect={step("length")}>
                  Set length
                </StepItem>
                {activity.startTime ? (
                  <DropdownMenuItem onSelect={() => void actions.setField(activity, { locked: !activity.locked })}>
                    {activity.locked ? <LockOpenIcon className="size-4" /> : <LockIcon className="size-4" />}
                    {activity.locked ? "Unlock time" : "Lock time"}
                  </DropdownMenuItem>
                ) : null}
                {halves ? (
                  <DropdownMenuItem onSelect={() => void actions.split(activity, halves)}>
                    <SplitSquareVerticalIcon className="size-4" />
                    Split in two
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void actions.setField(activity, { done: !activity.done })}>
                  <CircleCheckIcon className="size-4" />
                  {activity.done ? "Mark not done" : "Mark done"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void actions.setField(activity, { mustDo: !activity.mustDo })}>
                  <FlagIcon className="size-4" />
                  {activity.mustDo ? "Mark not must do" : "Mark must do"}
                </DropdownMenuItem>
                <DropdownMenuItem disabled={placeSaved} onSelect={() => void actions.savePlaces([activity.id])}>
                  {placeSaved ? <BookmarkCheckIcon className="size-4" /> : <BookmarkPlusIcon className="size-4" />}
                  {placeSaved ? "Saved" : "Save to Places"}
                </DropdownMenuItem>
              </>
            )}
          </ScrollArea>
        )}
        {view === "main" ? (
          <>
            <DropdownMenuSeparator />
            {/* A card that is only a name is no place to keep, so it has Delete alone (Travel features 11, part 14). */}
            {activity.place ? (
              <DropdownMenuItem onSelect={() => void actions.takeOff(activity)}>
                <BookmarkMinusIcon className="size-4" />
                <span className="grid">
                  <span>{TAKE_OFF.label}</span>
                  <span className="text-xs text-muted-foreground">{TAKE_OFF.line}</span>
                </span>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem variant="destructive" onSelect={() => void actions.remove([activity.id])}>
              <Trash2Icon className="size-4" />
              Delete
            </DropdownMenuItem>
          </>
        ) : null}
        {view === "copy" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="justify-center font-medium" onSelect={copy}>
              {copyTo.length ? `Copy to ${copyTo.length} ${copyTo.length === 1 ? "day" : "days"}` : "Copy"}
            </DropdownMenuItem>
            {activity.nights ? null : (
              <DropdownMenuItem
                className="justify-center text-muted-foreground"
                onSelect={(event) => {
                  event.preventDefault()
                  setRepeating(true)
                }}
              >
                Repeat instead
              </DropdownMenuItem>
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** A row that opens a list of its own. */
function StepItem({ icon, onSelect, children }: { icon: React.ReactNode; onSelect: (event: Event) => void; children: React.ReactNode }) {
  return (
    <DropdownMenuItem onSelect={onSelect}>
      {icon}
      {children}
      <ChevronRightIcon className="ml-auto size-4 text-muted-foreground" aria-hidden />
    </DropdownMenuItem>
  )
}

/** "Day 9 · Tue 9 Feb", and "1:00 PM taken" when something else is on then (Travel features 9, part 71). */
function DayName({ activity, day, startDate }: { activity: Activity; day: number | null; startDate: string | null }) {
  const dayLabel = useDayLabel()
  const { page } = useTrip()
  const plan = useDayPlan()
  if (day === null) return "Ideas"
  return (
    <>
      <span className="truncate">{dayLabel(day, startDate, todaysDay(page.trip))}</span>
      {day !== activity.day && plan.isTaken(day, activity) ? (
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{formatTime(activity.startTime!)} taken</span>
      ) : null}
    </>
  )
}

/**
 * The times a card can start at (Travel features 9, parts 54, 55 and 58). With
 * `freeOnly` they are the free ones, the next one it fits in on top. Without,
 * they are every time of the day, the taken ones marked. "No time" is last.
 */
export function TimeItems({ activity, freeOnly = false, onPick }: { activity: Activity; freeOnly?: boolean; onPick: (startTime: string | null) => void }) {
  const plan = useDayPlan()
  const { day, startTime, durationMinutes } = activity
  const times = plan.times(day, activity.id).filter((time) => !freeOnly || !time.taken)
  const next = !freeOnly || day === null ? null : plan.nextFree(day, durationMinutes, { but: activity.id, after: startTime })
  const at = startTime === null ? null : minutesOf(startTime)
  // The list opens on the card's own time, or on the first one after it.
  const opensOn = at === null ? undefined : times.find(({ minutes }) => minutes >= at)?.minutes
  return (
    <>
      {next === null ? null : (
        <DropdownMenuItem onSelect={() => onPick(timeOfMinutes(next))}>Next free time, {formatTime(timeOfMinutes(next))}</DropdownMenuItem>
      )}
      {times.map(({ minutes, taken }) => {
        const time = timeOfMinutes(minutes)
        return (
          <DropdownMenuItem key={minutes} ref={minutes === opensOn ? showTicked : undefined} className="tabular-nums" onSelect={() => onPick(time)}>
            {formatTime(time)}
            {time === startTime ? (
              <CheckIcon className="ml-auto size-4" aria-label="Picked" />
            ) : taken ? (
              <span className="ml-auto text-xs text-muted-foreground">taken</span>
            ) : null}
          </DropdownMenuItem>
        )
      })}
      <DropdownMenuItem onSelect={() => onPick(null)}>
        <span className="text-muted-foreground">No time</span>
        {startTime === null ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null}
      </DropdownMenuItem>
    </>
  )
}

/** The lengths of Set length (Travel features 9, part 56). "Until" runs it up to the next activity. */
function LengthItems({ activity, onPick, onOther }: { activity: Activity; onPick: (minutes: number) => void; onOther: (event: Event) => void }) {
  const plan = useDayPlan()
  const { day, startTime, durationMinutes } = activity
  const start = startTime === null ? null : minutesOf(startTime)
  const next = day === null || start === null ? null : nextAfter(start, plan.taken(day, activity.id))
  const until = next && start !== null && next.start - start >= 5 ? next.start - start : null
  const tick = (minutes: number) => (minutes === durationMinutes ? <CheckIcon className="ml-auto size-4" aria-label="Picked" /> : null)
  return (
    <>
      {LENGTHS.map((minutes) => (
        <DropdownMenuItem key={minutes} onSelect={() => onPick(minutes)}>
          {formatMinutes(minutes)}
          {tick(minutes)}
        </DropdownMenuItem>
      ))}
      {until === null || !next ? null : (
        <DropdownMenuItem onSelect={() => onPick(until)}>
          Until {formatTime(timeOfMinutes(next.start))}
          {LENGTHS.includes(until) ? null : tick(until)}
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={onOther}>Other</DropdownMenuItem>
    </>
  )
}

/** Other, typed as "1h 45m". Enter saves it. */
function TypedLength({ onSave }: { onSave: (minutes: number) => void }) {
  return (
    <div className="p-1">
      <Input
        autoFocus
        aria-label="Length, such as 1h 45m"
        placeholder="1h 45m"
        onKeyDown={(event) => {
          if (event.key === "Escape") return
          // The menu reads letters as the first of a row's name.
          event.stopPropagation()
          if (event.key !== "Enter") return
          event.preventDefault()
          const minutes = parseLength(event.currentTarget.value)
          if (minutes === null) showErrorToast("Type the length as hours and minutes, such as 1h 45m.")
          else onSave(minutes)
        }}
      />
    </div>
  )
}
