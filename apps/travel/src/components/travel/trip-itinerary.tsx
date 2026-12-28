import * as React from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { TodayChip } from "@/components/travel/today-chip"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { Activity } from "@/lib/api/travel/trips"
import { focusRing } from "@/lib/layout/focus-ring"
import { formatTime } from "@/lib/travel/board"
import { dateOfDay, formatDayDate } from "@/lib/travel/dates"
import { DAY_PART_LABEL } from "@/lib/travel/rules"
import type { TripSearch } from "@/lib/travel/trip-search"
import { placeInWeek, tripWeeks } from "@/lib/travel/trip-weeks"
import { cn } from "@/lib/utils"

/** A day of the trip, with its own description and its activities in order. */
export type ItineraryDay = { day: number; note: string; cards: Activity[] }

/**
 * The Itinerary card on the Trips dashboard, a week at a time, as Tyler drew it on 28 Dec 2026 ("Revamp ui"). It took
 * the place of a list of every day, which was 105 rows on a trip of 105 days.
 *
 * - **The week:** its days in a row, the picked one filled in blue, and a dot under each day with something on it. The
 *   arrows move a week and keep the weekday. A trip of one week has no arrows.
 * - **The picked day** under it: its date, its description, and its activities with their times. An activity opens the
 *   trip on it, and Open day plan opens the Board on that day.
 *
 * It opens on today when the trip is on, and otherwise on Day 1.
 */
export function TripItinerary({
  days,
  startDate,
  today,
  onOpen,
}: {
  days: readonly ItineraryDay[]
  startDate: string | null
  /** Today's day of a trip that is on now. */
  today: number | null
  onOpen: (search: Pick<TripSearch, "open" | "day" | "view">) => void
}) {
  const [picked, setPicked] = React.useState(today ?? 1)
  // Trip settings, in this panel's ⋮, can make the trip shorter than the day picked.
  const day = Math.min(picked, days.length)
  const { note, cards } = days[day - 1]
  const weeks = tripWeeks({ startDate, days: days.length })
  const at = weeks.findIndex((week) => day <= week.to)
  const week = weeks[at]
  const date = dateOfDay(startDate, day)
  const step = (by: -1 | 1) => setPicked(Math.max(1, Math.min(days.length, day + by * 7)))
  return (
    <div className="@container/itinerary grid grid-cols-[minmax(0,1fr)] gap-3">
      {weeks.length > 1 ? (
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <span className="min-w-0 flex-1 truncate">
            Week {at + 1} of {weeks.length}
          </span>
          <WeekStep label="A week back" disabled={at === 0} onClick={() => step(-1)}>
            <ChevronLeftIcon />
          </WeekStep>
          <WeekStep label="A week on" disabled={at === weeks.length - 1} onClick={() => step(1)}>
            <ChevronRightIcon />
          </WeekStep>
        </div>
      ) : null}
      <div role="group" aria-label={week.name} className="grid grid-cols-7">
        {days.slice(week.from - 1, week.to).map((each, index) => (
          <DayTile
            key={each.day}
            day={each.day}
            date={dateOfDay(startDate, each.day)}
            count={each.cards.length}
            picked={each.day === day}
            isToday={each.day === today}
            firstInWeek={index === 0}
            onPick={() => setPicked(each.day)}
          />
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-1">
        {/* One line at every width. Today has the chip in place of its date, as on the Board. */}
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold whitespace-nowrap">
          {date && day !== today ? formatDayDate(date) : `Day ${day}`}
          {day === today ? <TodayChip /> : null}
          {date && day !== today ? <span className="ml-auto text-xs font-normal text-muted-foreground">Day {day}</span> : null}
        </h3>
        {note ? <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">{note}</p> : null}
        {cards.length ? (
          // The rows' grey reaches 8px past their words, which stay in line with the date.
          <ul className="-mx-2 grid grid-cols-[minmax(0,1fr)]" aria-label={`Day ${day}'s activities`}>
            {cards.map((card) => {
              const when = card.startTime ? formatTime(card.startTime) : card.dayPart ? DAY_PART_LABEL[card.dayPart] : null
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    className={cn("flex min-h-8 w-full min-w-0 items-center gap-3 rounded-md px-2 py-1 text-left text-sm hover:bg-muted", focusRing)}
                    onClick={() => onOpen({ open: card.id })}
                  >
                    <span className="min-w-0 flex-1 truncate">{card.title}</span>
                    {when ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{when}</span> : null}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="flex min-h-8 items-center text-sm text-muted-foreground">Nothing planned</p>
        )}
      </div>
      <Button type="button" variant="outline" className="w-full" onClick={() => onOpen({ day, view: "board", open: cards[0]?.id })}>
        Open day plan
      </Button>
    </div>
  )
}

function WeekStep({ label, children, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** One day of the week: "Mon" over 21, or "Day" over 1 on a trip with no dates. */
function DayTile({
  day,
  date,
  count,
  picked,
  isToday,
  firstInWeek,
  onPick,
}: {
  day: number
  date: string | null
  count: number
  picked: boolean
  isToday: boolean
  /** It leaves room before it for the days before the trip. */
  firstInWeek: boolean
  onPick: () => void
}) {
  const name = date ? formatDayDate(date).slice(0, 3) : "Day"
  const planned = count ? `${count} ${count === 1 ? "activity" : "activities"}` : "nothing planned"
  return (
    <button
      type="button"
      aria-pressed={picked}
      aria-label={[date ? formatDayDate(date) : null, `Day ${day}`, isToday ? "today" : null, planned].filter(Boolean).join(", ")}
      style={firstInWeek ? { gridColumnStart: placeInWeek(date) + 1 } : undefined}
      className={cn(
        "grid h-12 min-w-0 content-center justify-items-center gap-0.5 rounded-lg leading-none",
        focusRing,
        picked ? "bg-sky-700 text-white" : "hover:bg-muted"
      )}
      onClick={onPick}
    >
      {/* One letter where three don't fit, at the panel's narrowest. */}
      <span className={cn("text-[0.625rem]", !picked && "text-muted-foreground")}>
        <span className="@[11rem]/itinerary:hidden">{name.slice(0, 1)}</span>
        <span className="hidden @[11rem]/itinerary:inline">{name}</span>
      </span>
      <span className={cn("text-sm leading-none font-semibold", isToday && !picked && "text-sky-700 dark:text-sky-300")}>
        {date ? Number(date.slice(8)) : day}
      </span>
      <span data-has-plans={count ? "" : undefined} className={cn("size-1 rounded-full", count ? (picked ? "bg-white" : "bg-sky-700 dark:bg-sky-300") : null)} />
    </button>
  )
}
