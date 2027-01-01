import * as React from "react"
import {
  ArrowLeftRightIcon,
  CalendarDaysIcon,
  CalendarOffIcon,
  CircleCheckIcon,
  ClockFadingIcon,
  ClockIcon,
  CopyIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  LockIcon,
  LockOpenIcon,
  PlusIcon,
  RepeatIcon,
  RouteIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

import { FoldingMenu, MenuAction, MenuLine } from "@/components/shared/folding-menu"
import { DayCount, useAddDays } from "@/components/travel/add-days"
import { PointAnchor } from "@/components/travel/board-card"
import { ClearTimesQuestion } from "@/components/travel/clear-times-question"
import { DayFinder } from "@/components/travel/day-finder"
import { DayHoursView } from "@/components/travel/day-hours-view"
import { DayTicks } from "@/components/travel/day-ticks"
import { ActionFold } from "@/components/travel/menu-fold"
import { MenuStep, MenuView } from "@/components/travel/menu-view"
import { RemoveDaysDropdown, type LostCards } from "@/components/travel/remove-days"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { useMenuViews } from "@/components/travel/use-menu-views"
import { useTripAction } from "@/components/travel/use-trip-action"
import { Button } from "@/components/ui/button"
import { removeTripDays } from "@/lib/api/travel/days"
import { showErrorToast } from "@/lib/toast/error-toast"
import { todaysDay } from "@/lib/travel/dates"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { tickedRowRef } from "@/lib/travel/ticked-row"

/** The row of a day's lists that is the day next to it: the list opens with it in the middle (Travel polish 8, part 5). */
const showNextDay = tickedRowRef('[data-slot="scroll-area-viewport"]')

type DayList = "move" | "swap" | "copy"

/** Which view a day's ⋮ shows, whether it is open, and where. `openAt` opens it on a view, and `openHere` at the pointer. */
export function useDayMenu() {
  const { view, setView, start } = useMenuViews<DayList | "hours">()
  const [open, setOpen] = React.useState(false)
  const [at, setAt] = React.useState<{ x: number; y: number } | null>(null)
  const openFrom = (point: typeof at) => {
    setAt(point)
    setOpen(true)
  }
  return {
    view,
    setView,
    open,
    /** Where a right-click on the heading was, or null for a menu that hangs from its button. */
    at,
    setOpen: (next: boolean) => {
      if (next) start()
      if (next) openFrom(null)
      else setOpen(false)
    },
    openAt: (to: DayList | "hours") => {
      setView(to)
      openFrom(null)
    },
    openHere: (point: { x: number; y: number }) => {
      start()
      openFrom(point)
    },
  }
}

/** How many of a day's cards have a start time, and how many of those are locked. */
export type TimedCards = { count: number; locked: number }
export const NONE_TIMED: TimedCards = { count: 0, locked: 0 }

/** Whether a repeat runs on the day, or was skipped on it by hand, or neither (Travel features 9, part 15). */
export type DayRepeats = "on" | "skipped" | null

/**
 * A day's own menu, the shared folding menu (Travel polish 2, part 6): add a day after it, tick
 * everything on it done, fill it with AI, put it in its best order, move it, swap it with another
 * day, copy it onto others, set its hours, lock or clear its times, remove it. What is about its
 * times folds under Times, and its lists of days under Move or copy. Hours, and the three that ask
 * for a day, open in the menu's place, with a back arrow (Tyler, 27 Dec 2026).
 */
export function DayMenu({
  menu: { view, setView, open, setOpen, at },
  day,
  count,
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
}: {
  menu: ReturnType<typeof useDayMenu>
  day: number
  count: number
  onMoveDay: (to: number) => void
  onSwapDay: (to: number) => void
  rainOn: (other: number) => number | null
  onCopyDay: (to: number[]) => void
  repeats?: DayRepeats
  onSkipRepeats?: (skip: boolean) => void
  timed?: TimedCards
  timesShown: boolean
  onToggleTimes: () => void
  onLockTimes?: (lock: boolean) => void
  onClearTimes?: () => Promise<boolean>
  dayDone: boolean
  onMarkDone: () => void
  onBestOrder: () => void
  onFillDay: () => void
  onDayAdded: () => void
}) {
  const dayLabel = useDayLabel()
  const { page, refreshTrip } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const [run, busy] = useTripAction(getTravelErrorMessage)
  const [removing, setRemoving] = React.useState(false)
  const [clearing, setClearing] = React.useState(false)
  // One fold open at a time, and still open when a list's back arrow is clicked.
  const [unfolded, setUnfolded] = React.useState<"times" | "move" | null>(null)
  const fold = (name: "times" | "move") => ({ open: unfolded === name, onToggle: () => setUnfolded((was) => (was === name ? null : name)) })
  const allLocked = timed.count > 0 && timed.locked === timed.count
  const noTimes = (verb: string) => timed.count === 0 && `Day ${day} has no times to ${verb}.`

  const adding = useAddDays(day, onDayAdded)
  const addAfter = () => {
    setOpen(false)
    void adding.add()
  }

  const remove = (cards: LostCards) =>
    run(async () => {
      await removeTripDays(trip.id, [day], cards)
      await refreshTrip()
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
  const otherDays = Array.from({ length: trip.days }, (_, index) => index + 1).filter((other) => other !== day)

  // Each opens the trip's other days in a view of its own.
  const lists: Record<DayList, { label: string; icon: React.ReactNode; why: string | false; onPick?: (to: number) => void }> = {
    move: { label: "Move day to", icon: <CalendarDaysIcon className="size-4" />, why: noOther("move to"), onPick: onMoveDay },
    swap: { label: "Swap with", icon: <ArrowLeftRightIcon className="size-4" />, why: noOther("swap with"), onPick: onSwapDay },
    copy: { label: "Copy day to", icon: <CopyIcon className="size-4" />, why: nothingTo("copy") || noOther("copy to") },
  }

  const button = (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for Day ${day}`} disabled={busy || adding.busy} onClick={at ? () => setOpen(true) : undefined}>
      {busy || adding.busy ? <Loader2Icon className="size-4 animate-spin" /> : <EllipsisVerticalIcon className="size-4" />}
    </Button>
  )

  return (
    // The menu and its questions sit in the day's heading and over the board: a press in them mustn't drag the day,
    // fold it, pan the board or, on a phone, swipe to another day.
    <div
      className="contents"
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
    >
      {/* The menu hangs from one thing at a time, so its button stands beside it while it is at the pointer. */}
      {at ? button : null}
      <FoldingMenu
        label={`More for Day ${day}`}
        // As wide as its longest row (Tyler, 27 Dec 2026: "Reduce the width of this dropdown").
        fit
        align={at ? "start" : "end"}
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (next) setUnfolded(null)
        }}
        trigger={at ? <PointAnchor x={at.x} y={at.y} /> : button}
        onCloseAutoFocus={at ? (event) => event.preventDefault() : undefined}
      >
        {view === "hours" ? (
          <MenuView title="Hours" onBack={() => setView(null)}>
            <DayHoursView day={day} onDone={() => setOpen(false)} />
          </MenuView>
        ) : view ? (
          <MenuView title={lists[view].label} onBack={() => setView(null)}>
            {view === "copy" ? (
              <DayTicks
                days={otherDays}
                startDate={trip.startDate}
                openOn={nextDay}
                verb="Copy"
                name={(other) => dayLabel(other, trip.startDate, today)}
                onDone={(to) => pick(() => onCopyDay(to))()}
              />
            ) : (
              <DayFinder days={otherDays} startDate={trip.startDate} onPick={(other) => pick(() => lists[view].onPick!(other!))()}>
                {(other) => {
                  const rain = view === "swap" ? rainOn(other!) : null
                  return (
                    <MenuAction icon={null} onClick={pick(() => lists[view].onPick!(other!))}>
                      <span ref={other === nextDay ? showNextDay : undefined} className="truncate">
                        {dayLabel(other!, trip.startDate, today)}
                        {/* Any chance at all, since the lowest is the one to pick; the Board's own line starts at 30. */}
                        {rain === null ? null : <span className="text-muted-foreground"> · {rain}% rain</span>}
                      </span>
                    </MenuAction>
                  )
                }}
              </DayFinder>
            )}
          </MenuView>
        ) : (
          <>
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <MenuAction icon={<PlusIcon className="size-4" />} onClick={addAfter}>
                  Add {adding.words} after
                </MenuAction>
              </div>
              <DayCount days={adding} onAdd={addAfter} />
            </div>
            <MenuAction icon={<CircleCheckIcon className="size-4" />} onClick={orSay(nothingTo("mark done"), onMarkDone)}>
              {dayDone ? "Mark the day not done" : "Mark the day done"}
            </MenuAction>
            {repeats && onSkipRepeats ? (
              <MenuAction
                icon={repeats === "on" ? <CalendarOffIcon className="size-4" /> : <RepeatIcon className="size-4" />}
                onClick={pick(() => onSkipRepeats(repeats === "on"))}
              >
                {repeats === "on" ? "No repeats on this day" : "Bring repeats back"}
              </MenuAction>
            ) : null}
            {/* More Travel features part 6: "Timed, in the gaps". Without an AI key it says so. */}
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
            <ActionFold icon={ClockIcon} label="Times" {...fold("times")}>
              <MenuStep view="hours" icon={<ClockIcon className="size-4" />} onClick={() => setView("hours")}>
                Hours
              </MenuStep>
              <MenuAction icon={timesShown ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />} onClick={pick(onToggleTimes)}>
                {timesShown ? "Hide" : "Show"} times on this day
              </MenuAction>
              {onLockTimes ? (
                <MenuAction
                  icon={allLocked ? <LockOpenIcon className="size-4" /> : <LockIcon className="size-4" />}
                  onClick={orSay(noTimes("lock"), () => onLockTimes(!allLocked))}
                >
                  {allLocked ? "Unlock times" : "Lock times"}
                </MenuAction>
              ) : null}
              {onClearTimes ? (
                <MenuAction
                  icon={<ClockFadingIcon className="size-4" />}
                  onClick={orSay(noTimes("clear") || (allLocked && `Every time on Day ${day} is locked. Unlock times first.`), () => setClearing(true))}
                >
                  Clear times
                </MenuAction>
              ) : null}
            </ActionFold>
            <ActionFold icon={CalendarDaysIcon} label="Move or copy" {...fold("move")}>
              {(["move", "swap", "copy"] as const).map((each) => {
                const { label, icon, why } = lists[each]
                return (
                  <MenuStep key={each} view={each} icon={icon} onClick={() => (why ? showErrorToast(why) : setView(each))}>
                    {label}
                  </MenuStep>
                )
              })}
            </ActionFold>
            <MenuLine />
            <MenuAction
              icon={<Trash2Icon className="size-4" />}
              destructive
              onClick={orSay(trip.days < 2 && TRAVEL_ERRORS.lastDay, () => (count === 0 ? void remove("ideas") : setRemoving(true)))}
            >
              Remove this day
            </MenuAction>
          </>
        )}
      </FoldingMenu>
      <RemoveDaysDropdown
        open={removing}
        title={`Remove Day ${day}?`}
        count={count}
        description={`Day ${day} has ${count === 1 ? "1 activity" : `${count} activities`}. Later days move back by one${trip.startDate ? ", and the trip ends a day sooner" : ""}.`}
        onRemove={remove}
        onClose={() => setRemoving(false)}
      />
      {onClearTimes ? (
        <ClearTimesQuestion
          day={day}
          open={clearing}
          count={timed.count - timed.locked}
          locked={timed.locked}
          onClear={onClearTimes}
          onClose={() => setClearing(false)}
        />
      ) : null}
    </div>
  )
}
