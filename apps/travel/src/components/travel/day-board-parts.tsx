import * as React from "react"
import { BookmarkIcon, Loader2Icon, MapPinPlusIcon, PinIcon, PinOffIcon, PlusIcon, TextIcon } from "lucide-react"

import { FoldingMenu, MenuAction } from "@/components/shared/folding-menu"
import { DayCount, useAddDays } from "@/components/travel/add-days"
import { MenuButtonCover, type NewActivity } from "@/components/travel/new-activity"
import { SearchPlacesAt } from "@/components/travel/search-places"
import { StepArrow } from "@/components/travel/step-arrow"
import { useTrip } from "@/components/travel/trip-context"
import { useDayLabel } from "@/components/travel/use-day-label"
import { GAP_ROW } from "@/components/travel/use-day-times"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { formatMinutes, formatTime } from "@/lib/travel/board"
import { dateOfDay, formatDayDate } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { cn } from "@/lib/utils"

/**
 * "Closed on Mondays" with "Move to Tue", along the foot of a card whose
 * place is shut all day (Tyler, 3 Nov 2026: "Warning + Move button"), or
 * "Rain on Tue" with "Move to Thu" on an outdoor card on a very rainy day
 * (More Travel features part 9). The move is the board's usual one.
 */
export function ClosedDayMove({
  warning,
  title,
  toDay,
  startDate,
  taken = null,
  onMove,
}: {
  warning: string
  title: string
  toDay: number
  startDate: string | null
  /** The card's start time, when every day it could go to has something on then (Travel features 9, part 72). */
  taken?: string | null
  onMove: () => void
}) {
  const dayLabel = useDayLabel()
  const date = dateOfDay(startDate, toDay)
  return (
    <>
      <span className="min-w-0 flex-1 truncate text-xs text-destructive">{warning}</span>
      <Button
        type="button"
        variant="outline"
        size="xs"
        className="ml-auto shrink-0"
        aria-label={`Move ${title} to ${dayLabel(toDay, startDate)}`}
        onClick={onMove}
      >
        Move to {date ? formatDayDate(date).split(" ")[0] : `Day ${toDay}`}
      </Button>
      {taken ? <span className="basis-full text-right text-xs text-muted-foreground">{formatTime(taken)} taken</span> : null}
    </>
  )
}

/** The thin line between two timed cards (task part 8): "1h 30m free", which is a button (Travel features 9, part 41). */
export function GapLine({
  free,
  from,
  extra,
}: {
  /** How long is free, in minutes. */
  free: number | null
  /** When the card above ends, which the free time's own button adds an activity at. Null with no signal, when it is plain words. */
  from: number | null
  extra: React.ReactNode
}) {
  const words = free === null ? null : `${formatMinutes(free)} free`
  return (
    <li className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {words && from !== null ? (
        <button
          type="button"
          {...{ [GAP_ROW]: from }}
          aria-label={`${words}. Add an activity at ${formatTime(timeOfMinutes(from))}`}
          className="cursor-pointer rounded-md px-1 hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [@media(hover:none)]:py-1.5"
        >
          {words}
        </button>
      ) : (
        words
      )}
      {extra ? <span className="shrink-0">{words ? "· " : null}{extra}</span> : null}
      <span className="h-px flex-1 bg-border" />
    </li>
  )
}

/**
 * A day's "+" on the Board, the List and the Calendar (Tyler, 27 Dec 2026: "Clicking on the + should give me 3 options"): New activity without its Google Maps
 * link box, that box by itself, and the day's description, written in its own place. Ideas has no description. Search
 * your Places is second in both (Travel features 11, part 11). It has no tooltip (Tyler, the same day: "Remove the tooltip").
 */
export function AddToDayMenu({
  columnKey,
  day,
  label,
  newActivity,
  described,
  onDescribe,
  size = "icon-sm",
  className,
}: {
  columnKey: string
  /** Null is Ideas. */
  day: number | null
  label: string
  newActivity: NewActivity
  /** The day has a description already. */
  described: boolean
  onDescribe: () => void
  size?: "icon-sm" | "icon-xs"
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [searching, setSearching] = React.useState(false)
  // Set while a choice takes over, so the keyboard goes to its box rather than back to the "+".
  const handingOff = React.useRef(false)
  const pick = (then: () => void) => () => {
    handingOff.current = true
    setOpen(false)
    then()
  }
  return (
    <div className={cn("relative", className)}>
      <FoldingMenu
        label={`Add to ${label}`}
        fit
        open={open}
        onOpenChange={setOpen}
        onCloseAutoFocus={(event) => {
          if (handingOff.current) event.preventDefault()
          handingOff.current = false
        }}
        trigger={
          <Button type="button" variant="ghost" size={size} aria-label={`Add to ${label}`}>
            <PlusIcon className={size === "icon-xs" ? "size-3.5" : "size-4"} />
          </Button>
        }
      >
        <MenuAction icon={<PlusIcon className="size-4" />} onClick={pick(() => newActivity.open(columnKey, day, undefined, { boxes: "no link" }))}>
          New activity
        </MenuAction>
        <MenuAction icon={<BookmarkIcon className="size-4" />} onClick={pick(() => setSearching(true))}>
          Your Places
        </MenuAction>
        <MenuAction icon={<MapPinPlusIcon className="size-4" />} onClick={pick(() => newActivity.open(columnKey, day, undefined, { boxes: "link" }))}>
          Google Maps link
        </MenuAction>
        {day === null ? null : (
          <MenuAction icon={<TextIcon className="size-4" />} onClick={pick(onDescribe)}>
            {described ? "Edit description" : "Add a description"}
          </MenuAction>
        )}
      </FoldingMenu>
      {/* New activity and Your Places hang from the "+" too, as on "+ Add". */}
      {newActivity(columnKey, day, <MenuButtonCover />)}
      <SearchPlacesAt open={searching} day={day} onClose={() => setSearching(false)}>
        <MenuButtonCover />
      </SearchPlacesAt>
    </div>
  )
}

/** The pin between the bookmark and the "+" in Ideas' heading (Travel polish 8, part 3). It works with no signal too. */
export function PinIdeasButton({ pinned, onPin }: { pinned: boolean; onPin: (pinned: boolean) => void }) {
  const label = pinned ? "Unpin Ideas" : "Pin Ideas"
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={() => onPin(!pinned)}>
          {pinned ? <PinOffIcon className="size-4" /> : <PinIcon className="size-4" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** The day picker over a phone's one-day board: back and forward a day, with the day's name between. */
export function PhoneDayPager({
  label,
  first,
  last,
  onStep,
  onStepWeek,
}: {
  label: string
  first: boolean
  last: boolean
  onStep: (by: -1 | 1) => void
  onStepWeek: (by: -1 | 1) => void
}) {
  return (
    <div className="flex items-center gap-1.5 border-b px-3 py-2">
      <StepArrow by={-1} unit="week" ended={first} onStep={onStepWeek} />
      <StepArrow by={-1} unit="day" ended={first} onStep={onStep} />
      <span className="min-w-0 flex-1 text-center text-sm font-medium" aria-live="polite">
        {label}
      </span>
      <StepArrow by={1} unit="day" ended={last} onStep={onStep} />
      <StepArrow by={1} unit="week" ended={last} onStep={onStepWeek} />
    </div>
  )
}

/** The "+" after the last day's column: adds days at the end of the trip, as many as the number under it. At 365 a click says it can add no more. */
export function AddDayButton() {
  const { trip } = useTrip().page
  const days = useAddDays(trip.days)
  const full = trip.days >= MAX_TRIP_DAYS
  const words = `Add ${full || days.words !== "a day" ? days.words : `Day ${trip.days + 1}`}`
  return (
    <div className="grid shrink-0 justify-items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" aria-label={words} disabled={days.busy} onClick={() => void days.add()}>
            {days.busy ? <Loader2Icon className="size-4 animate-spin" /> : <PlusIcon className="size-4" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{words}</TooltipContent>
      </Tooltip>
      {full ? null : <DayCount days={days} onAdd={() => void days.add()} />}
    </div>
  )
}
