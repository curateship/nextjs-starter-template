import * as React from "react"
import {
  ArrowLeftIcon,
  BookmarkMinusIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyPlusIcon,
  FlagIcon,
  HourglassIcon,
  ListChecksIcon,
  Loader2Icon,
  LockIcon,
  LockOpenIcon,
  MapPinIcon,
  SparklesIcon,
  SplitSquareVerticalIcon,
} from "lucide-react"

import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { useActivityActions, useAddTips } from "@/components/travel/activity-actions"
import { useBoardActions } from "@/components/travel/board-actions"
import { MenuFold } from "@/components/travel/menu-fold"
import { reachActions } from "@/components/travel/place-reach"
import { PointAnchor } from "@/components/travel/board-card"
import { useTrip } from "@/components/travel/trip-context"
import { DayFinder, typeToFind } from "@/components/travel/day-finder"
import { TAKE_OFF } from "@/components/travel/place-day"
import { repeatAction } from "@/components/travel/repeat-card"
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
import { addTips } from "@/lib/api/travel/place-tips"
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

type Fold = "days" | "times" | "place"

/**
 * The right-click menu on an activity, the same on every tab and list that
 * shows one (Travel trips 4, parts 6 and 12). It starts with what its panel's
 * footer has (`useActivityActions`), then the quick changes only a right-click
 * has. `openMenu` is undefined with no signal, when nothing in it could be saved.
 */
export function useCardMenu(massSelect?: { on: boolean; onToggle: (activityId: string) => void }) {
  const { page, readOnly } = useTrip()
  const [menu, setMenu] = React.useState<{ id: string; at: { x: number; y: number } } | null>(null)
  const activity = menu ? page.activities.find((each) => each.id === menu.id) : undefined
  return {
    openMenu: readOnly ? undefined : (id: string, at: { x: number; y: number }) => setMenu({ id, at }),
    menu:
      menu && activity ? (
        <CardMenu
          key={menu.id + menu.at.x + menu.at.y}
          at={menu.at}
          activity={activity}
          massSelect={massSelect && { on: massSelect.on, onToggle: () => massSelect.onToggle(activity.id) }}
          onClose={() => setMenu(null)}
        />
      ) : null,
  }
}

/**
 * The rows with an arrow to the right open a list of their own in the same
 * menu, with a way back: Copy to days, Move to day, Set a time and Set length
 * (Travel features 9, stage 4). Days, Times and Place fold, one open at a time.
 * No row opens the card, which a click does (Tyler, 28 Dec 2026: "remove the
 * open link"). On a phone a long press opens the menu too, which is how a card
 * moves between days there (task part 46). Delete is under the rows, not among
 * them, so a short window never hides it (Tyler, 27 Dec 2026: "right click is
 * missing delete").
 */
function CardMenu({
  at,
  activity,
  massSelect,
  onClose,
}: {
  at: { x: number; y: number }
  activity: Activity
  /** Turned on from here, this card starts ticked. Only where there is Mass select. */
  massSelect?: { on: boolean; onToggle: () => void }
  onClose: () => void
}) {
  const { trip } = useTrip().page
  const { startDate } = trip
  const actions = useBoardActions()
  const actionsOf = useActivityActions()
  const [writeTips, writingTips] = useAddTips(() => addTips(activity.id))
  const [view, setView] = React.useState<View>("main")
  const [unfolded, setUnfolded] = React.useState<Fold | null>(null)
  // What a row asks first, which the menu gives way to.
  const [asking, setAsking] = React.useState<RecordAction | null>(null)
  const [copyTo, setCopyTo] = React.useState<readonly number[]>([])
  const everyDay = Array.from({ length: trip.days }, (_, index) => index + 1)
  const halves = actions.halvesOf(activity)
  const reach = reachActions(activity)
  const repeat = repeatAction(activity)
  const all = actionsOf(activity)
  const rows = all.filter((action) => !action.destructive)
  const remove = all.find((action) => action.destructive)
  const step = (next: View) => (event: Event) => {
    event.preventDefault()
    setView(next)
  }
  const fold = (name: Fold) => ({ open: unfolded === name, onToggle: () => setUnfolded((was) => (was === name ? null : name)) })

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

  if (asking?.view) return <ViewDropdown label={asking.label} width={asking.width} view={asking.view} onClose={onClose} />

  const row = (action: RecordAction) => (
    <DropdownMenuItem
      key={action.tick}
      variant={action.destructive ? "destructive" : "default"}
      onSelect={(event) => {
        if (action.refusal) showErrorToast(action.refusal)
        else if (action.href) window.open(action.href, "_blank", "noopener,noreferrer")
        else if (action.act) action.act()
        else {
          event.preventDefault()
          setAsking(action)
        }
      }}
    >
      <action.icon className="size-4" />
      <span className="truncate">{action.label}</span>
    </DropdownMenuItem>
  )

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
                ? "max-h-[calc(var(--radix-dropdown-menu-content-available-height)-5.5rem)]"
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
                      {massSelect.on ? "Hide select" : "Select"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                {rows.map(row)}
                <DropdownMenuItem onSelect={() => void actions.setField(activity, { mustDo: !activity.mustDo })}>
                  <FlagIcon className="size-4" />
                  Must do
                  {activity.mustDo ? <CheckIcon className="ml-auto size-4" aria-label="Ticked" /> : null}
                </DropdownMenuItem>
                {/* The AI takes a few seconds, so the menu stays and says so. */}
                <DropdownMenuItem
                  onSelect={async (event) => {
                    event.preventDefault()
                    if (!writingTips && (await writeTips())) onClose()
                  }}
                >
                  {writingTips ? <Loader2Icon className="size-4 animate-spin" /> : <SparklesIcon className="size-4" />}
                  {writingTips ? "Writing tips…" : "Add tips"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <MenuFold icon={CalendarDaysIcon} label="Days" {...fold("days")}>
                  <StepItem icon={<CalendarDaysIcon className="size-4" />} onSelect={step("days")}>
                    Move to day
                  </StepItem>
                  <StepItem icon={<CopyPlusIcon className="size-4" />} onSelect={step("copy")}>
                    Copy to days
                  </StepItem>
                  {/* A stay is one card over its nights, so it never repeats. */}
                  {activity.nights ? null : row(repeat)}
                </MenuFold>
                <MenuFold icon={ClockIcon} label="Times" {...fold("times")}>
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
                </MenuFold>
                {reach.length ? (
                  <MenuFold icon={MapPinIcon} label="Place" {...fold("place")}>
                    {reach.map(row)}
                  </MenuFold>
                ) : null}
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
            {remove ? row(remove) : null}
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
                  setAsking(repeat)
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
