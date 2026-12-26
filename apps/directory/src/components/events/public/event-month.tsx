import * as React from "react"
import { Link } from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, SparklesIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type {
  EventCategory,
  FestivalDays,
  PublicEventCard,
  PublicFestivalLine,
} from "@/lib/api/events/public"
import {
  addMonths,
  daysCovered,
  formatMonthLabel,
  monthMatrix,
  toMonthString,
  WEEKDAY_LABELS,
  type YearMonth,
} from "@/lib/events/calendar-grid"
import { EVENTS_PER_DAY_CELL } from "@/lib/events/events-page"
import { formatEventClock, formatEventShortDay } from "@/lib/events/event-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"
import { SCHEDULE_STATUS_LABELS } from "@/lib/events/schedule-status"

/**
 * The Events page's month. On a wide screen each day shows up to three events
 * and "+2 more"; on a phone each day shows only its number and a dot when it
 * has events. Either way a day with more to see opens that day's list. An
 * event over several days shows on every one of them. A featured event that
 * is not over carries the featured badge's sparkle, named for a screen reader.
 *
 * A festival is one line on each day that holds one of its events, above the
 * day's single events (task events/38). It has no time, because its events
 * start at different ones.
 *
 * "Today" is the site's today, sent by the server, so the ring lands on the
 * same day for every visitor wherever they are. A category filter stays on
 * every link out of the grid: the months either side, Today and a day's list.
 */
export function EventMonth({
  month,
  events,
  festivals,
  today,
  category,
}: {
  month: YearMonth
  events: PublicEventCard[]
  festivals: FestivalDays[]
  today: string
  /** The category the grid is narrowed to, or null for every event. */
  category: EventCategory | null
}) {
  const categorySlug = category?.slug
  const cells = React.useMemo(() => monthMatrix(month), [month])
  // An event over several days goes on each of its days in the grid. The
  // events arrive soonest first, so one still running from an earlier day
  // sits above the ones that start on the day.
  const byDay = React.useMemo(() => {
    const days = new Map<string, DayLine[]>()
    const add = (day: string, line: DayLine) =>
      days.set(day, [...(days.get(day) ?? []), line])
    const from = cells[0]!.date
    const to = cells[cells.length - 1]!.date
    for (const { festival, days: on } of festivals) {
      for (const day of on) add(day.date, { kind: "festival", festival })
    }
    for (const event of events) {
      for (const day of daysCovered(event.startDate, event.endDate, from, to)) {
        add(day, { kind: "event", event })
      }
    }
    return days
  }, [cells, events, festivals])
  const inMonth = cells.some(
    (cell) => cell.inCurrentMonth && byDay.has(cell.date)
  )

  return (
    <div className="grid gap-2 md:gap-3">
      <MonthNavigation month={month} category={categorySlug} />

      <Card className="hidden gap-0 py-0 sm:flex">
        <WeekdayRow short={false} />
        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const lines = byDay.get(cell.date) ?? []
            const shown = lines.slice(0, EVENTS_PER_DAY_CELL)
            const more = lines.length - shown.length
            return (
              <div
                key={cell.date}
                className={cn(
                  "grid min-h-28 min-w-0 content-start gap-1 border-r border-b p-1.5 [&:nth-child(7n)]:border-r-0 [&:nth-last-child(-n+7)]:border-b-0",
                  !cell.inCurrentMonth && "bg-muted/40"
                )}
              >
                <DayNumber
                  day={cell.day}
                  date={cell.date}
                  today={cell.date === today}
                  inMonth={cell.inCurrentMonth}
                />
                {shown.map((line) =>
                  line.kind === "event" ? (
                    <EventChip
                      key={line.event.id}
                      event={line.event}
                      // The start time goes on the first day only.
                      firstDay={line.event.startDate === cell.date}
                    />
                  ) : (
                    <FestivalChip key={line.festival.id} festival={line.festival} />
                  )
                )}
                {more > 0 ? (
                  <Link
                    to="/events"
                    search={{ day: cell.date, category: categorySlug }}
                    className={cn(
                      "block truncate rounded-sm px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:text-foreground",
                      focusRing
                    )}
                  >
                    +{more} more
                  </Link>
                ) : null}
              </div>
            )
          })}
        </div>
      </Card>

      <Card className="gap-0 py-0 sm:hidden">
        <WeekdayRow short />
        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const lines = byDay.get(cell.date) ?? []
            const content = (
              <>
                <DayNumber
                  day={cell.day}
                  date={cell.date}
                  today={cell.date === today}
                  inMonth={cell.inCurrentMonth}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 rounded-full",
                    lines.length ? "bg-primary" : "bg-transparent"
                  )}
                />
              </>
            )
            const cellClass =
              "flex h-12 flex-col items-center justify-center gap-0.5"
            return lines.length ? (
              <Link
                key={cell.date}
                to="/events"
                search={{ day: cell.date, category: categorySlug }}
                aria-label={`${formatEventShortDay(cell.date)}: ${dayWords(lines)}`}
                className={cn(cellClass, "rounded-md", focusRing)}
              >
                {content}
              </Link>
            ) : (
              <div key={cell.date} className={cellClass}>
                {content}
              </div>
            )
          })}
        </div>
      </Card>

      {inMonth ? null : (
        <p className="text-sm text-muted-foreground">
          {category
            ? `Nothing in ${category.name} is on in ${formatMonthLabel(month)}.`
            : `Nothing is on in ${formatMonthLabel(month)}.`}
        </p>
      )}
    </div>
  )
}

/** What one day holds: a festival with an event on it, or an event of its own. */
type DayLine =
  | { kind: "event"; event: PublicEventCard }
  | { kind: "festival"; festival: PublicFestivalLine }

/** "Taste of Toronto and 2 events", for a phone's day, which shows only a dot. */
function dayWords(lines: DayLine[]): string {
  const names = lines.flatMap((line) => (line.kind === "festival" ? [line.festival.title] : []))
  const events = lines.length - names.length
  if (events) names.push(events === 1 ? "1 event" : `${events} events`)
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]!
}

function EventChip({ event, firstDay }: { event: PublicEventCard; firstDay: boolean }) {
  return (
    <DayChip title={event.title} featured={Boolean(event.featured)}>
      <Link to="/events/$slug" params={{ slug: event.slug }} className={chipClass}>
        {event.featured ? <FeaturedMark /> : null}
        {/* Cancelled or postponed stays in the month, named first (task events/27). */}
        {event.scheduleStatus !== "scheduled" ? (
          <span className="mr-1 font-semibold">
            {SCHEDULE_STATUS_LABELS[event.scheduleStatus]}:
          </span>
        ) : null}
        {firstDay ? (
          <span className="mr-1 text-muted-foreground">
            {formatEventClock(event.startTime)}
          </span>
        ) : null}
        {event.title}
      </Link>
    </DayChip>
  )
}

function FestivalChip({ festival }: { festival: PublicFestivalLine }) {
  return (
    <DayChip title={festival.title} featured={festival.featured}>
      <Link
        to="/festivals/$slug"
        params={{ slug: festival.slug }}
        className={cn(chipClass, "font-semibold")}
      >
        {festival.featured ? <FeaturedMark /> : null}
        {festival.title}
      </Link>
    </DayChip>
  )
}

const chipClass = cn(
  "block truncate rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium transition-colors hover:bg-primary/20",
  focusRing
)

/** The whole name on hover, because a day's column cuts most of them short. */
function DayChip({
  title,
  featured,
  children,
}: {
  title: string
  featured: boolean
  children: React.ReactElement
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{featured ? `Featured: ${title}` : title}</TooltipContent>
    </Tooltip>
  )
}

function FeaturedMark() {
  return (
    <>
      <SparklesIcon aria-hidden="true" className="mr-1 inline size-3 align-[-2px]" />
      <span className="sr-only">Featured: </span>
    </>
  )
}

function MonthNavigation({
  month,
  category,
}: {
  month: YearMonth
  category: string | undefined
}) {
  return (
    <div className="flex items-center gap-2">
      <MonthStep
        month={addMonths(month, -1)}
        category={category}
        label="Previous month"
      >
        <ChevronLeftIcon className="size-4" />
      </MonthStep>
      <h2 className="min-w-36 text-center text-base font-semibold">
        {formatMonthLabel(month)}
      </h2>
      <MonthStep
        month={addMonths(month, 1)}
        category={category}
        label="Next month"
      >
        <ChevronRightIcon className="size-4" />
      </MonthStep>
      <Button asChild variant="outline">
        {/* No month in the address means the site's current month. */}
        <Link to="/events" search={{ view: "month", category }}>
          Today
        </Link>
      </Button>
    </div>
  )
}

function MonthStep({
  month,
  category,
  label,
  children,
}: {
  month: YearMonth
  category: string | undefined
  label: string
  children: React.ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="outline" size="icon">
          <Link
            to="/events"
            search={{ view: "month", month: toMonthString(month), category }}
            aria-label={label}
          >
            {children}
          </Link>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function WeekdayRow({ short }: { short: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-7 border-b bg-muted/50 text-xs font-medium text-muted-foreground"
    >
      {WEEKDAY_LABELS.map((label) => (
        <div key={label} className="px-2 py-2 text-center">
          {short ? label.charAt(0) : label}
        </div>
      ))}
    </div>
  )
}

function DayNumber({
  day,
  date,
  today,
  inMonth,
}: {
  day: number
  date: string
  today: boolean
  inMonth: boolean
}) {
  return (
    <time
      dateTime={date}
      aria-current={today ? "date" : undefined}
      className={cn(
        "inline-flex size-6 items-center justify-center justify-self-end rounded-full text-xs",
        today && "bg-primary font-semibold text-primary-foreground",
        !today && !inMonth && "text-muted-foreground"
      )}
    >
      {day}
    </time>
  )
}
