import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { PartOfFestivalLink } from "@/components/events/public/part-of-festival"
import type { ListedEvent, ListedLine, PublicFestivalLine } from "@/lib/api/events/public"
import { formatDirectoryDistance } from "@/lib/directory/public-search"
import {
  eventListDay,
  eventListMonth,
  eventListTimesText,
  formatEventClock,
  formatEventShortDay,
  spansSeveralDays,
} from "@/lib/events/event-time"
import { festivalDatesText } from "@/lib/events/festivals"
import { RSVP_STATE_LABELS, rsvpState } from "@/lib/events/rsvp"
import { SCHEDULE_STATUS_LABELS } from "@/lib/events/schedule-status"
import { focusRing } from "@/lib/layout/focus-ring"

/**
 * The Events page's list, as Tyler drew it on 25 Nov 2026: the events under a
 * heading for each month, one row each, with the weekday and the day at the
 * left, the title and one line of times, place and category in the middle,
 * and RSVP at the right. It replaced the card grid on this page only; a home
 * page row and a category page still draw `EventCardGrid`.
 *
 * The list arrives in order (soonest first, or newest first on Past), so a
 * month is every run of rows that start in it. A page that starts partway
 * through a month repeats that month's heading, so no row is ever without
 * one.
 *
 * A festival is one row of the same shape, standing for its events (task
 * events/38).
 *
 * Days and times are printed as stored, so the server and the browser draw the
 * same rows and the page never redraws itself after loading.
 */
export function EventList({
  lines,
  today,
  emptyMessage,
  emptyAction,
  byMonths = true,
}: {
  lines: ListedLine[]
  /** The site's today, so a featured row says the year when it is another one. */
  today: string
  emptyMessage: string
  /** Under the empty message: the way back from a list narrowed to nothing. */
  emptyAction?: ReactNode
  /** Off for one day's list, whose own heading already names the day. */
  byMonths?: boolean
}) {
  if (lines.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-6">
          <p className="text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
          {emptyAction}
        </CardContent>
      </Card>
    )
  }

  if (!byMonths) {
    return (
      <ul className="divide-y border-t">
        {lines.map((line) => (
          <li key={record(line).id}>
            <LineRow line={line} />
          </li>
        ))}
      </ul>
    )
  }

  return (
    <div className="flex flex-col gap-10">
      {byMonth(lines).map((month) => (
        <section key={month.key}>
          <h2 className="border-b pb-3 font-sans text-xs font-semibold tracking-widest text-muted-foreground uppercase">
            {month.label}
          </h2>
          <ul className="divide-y">
            {month.lines.map((line) => (
              <li key={record(line).id}>
                {/* The Featured heading names no month, so its rows do. */}
                <LineRow line={line} datedFrom={month.key === "featured" ? today : undefined} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** What the two kinds of row have in common: an id, a first day and a mark. */
function record(line: ListedLine) {
  return line.kind === "event" ? line.event : line.festival
}

function LineRow({ line, datedFrom }: { line: ListedLine; datedFrom?: string }) {
  return line.kind === "event" ? (
    <EventRow event={line.event} datedFrom={datedFrom} />
  ) : (
    <FestivalRow festival={line.festival} />
  )
}

/**
 * Runs of rows that start in the same month, in the order they came. The
 * featured ones the server pins to the top of the upcoming list come first
 * under "Featured", because a December festival over November's rows would
 * otherwise put December before November.
 */
function byMonth(lines: ListedLine[]) {
  const months: { key: string; label: string; lines: ListedLine[] }[] = []
  let pinned = true
  for (const line of lines) {
    const { featured, startDate } = record(line)
    pinned = pinned && Boolean(featured)
    const key = pinned ? "featured" : startDate.slice(0, 7)
    const last = months.at(-1)
    if (last?.key === key) last.lines.push(line)
    else
      months.push({
        key,
        label: pinned ? "Featured" : eventListMonth(startDate),
        lines: [line],
      })
  }
  return months
}

const rowClass =
  "group relative grid grid-cols-[3.875rem_minmax(0,1fr)_auto] items-center gap-x-4 py-5 sm:gap-x-5"

/**
 * A row's left block: the weekday over the day. The day is said again, hidden,
 * beside the facts for a screen reader, so this block is only for the eye.
 */
function DayBlock({ date }: { date: string }) {
  const { weekday, day } = eventListDay(date)
  return (
    <div aria-hidden="true" className="flex flex-col self-start">
      <span className="text-xs font-medium tracking-wider text-muted-foreground">
        {weekday}
      </span>
      <span className="font-heading text-4xl leading-tight">{day}</span>
    </div>
  )
}

/** The same block on a festival's schedule, whose headings already say the day: "PM" over "6:00". */
function TimeBlock({ time }: { time: string }) {
  const [clock, half] = formatEventClock(time).split(/\s/u)
  return (
    <div aria-hidden="true" className="flex flex-col self-start">
      <span className="text-xs font-medium tracking-wider text-muted-foreground">
        {half}
      </span>
      <span className="font-heading text-xl leading-relaxed whitespace-nowrap">
        {clock}
      </span>
    </div>
  )
}

/** A row's one grey line. The dot holds on to the words after it, so a line that wraps starts with one rather than ending on one. */
function Facts({ day, facts }: { day: string; facts: (string | null | undefined)[] }) {
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      <span className="sr-only">{formatEventShortDay(day)}, </span>
      {facts.filter(Boolean).map((fact, index) => (
        <span key={index}>
          {index ? <span aria-hidden="true"> ·{"\u00a0"}</span> : null}
          {fact}
        </span>
      ))}
    </p>
  )
}

/**
 * A festival's row: its first day, its name, "Jul 3 to 5 · 12 events" and its
 * summary. It opens the festival and has no RSVP, because people sign up for
 * its events one by one.
 */
function FestivalRow({ festival }: { festival: PublicFestivalLine }) {
  return (
    <div className={rowClass}>
      <DayBlock date={festival.startDate} />
      <div className="col-span-2 min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-heading text-2xl leading-snug wrap-anywhere">
            <Link
              to="/festivals/$slug"
              params={{ slug: festival.slug }}
              className={`rounded-sm after:absolute after:inset-0 group-hover:underline ${focusRing}`}
            >
              {festival.title}
            </Link>
          </h3>
          {festival.ended ? <Badge variant="outline">Ended</Badge> : null}
        </div>
        <Facts day={festival.startDate} facts={[festival.dates, festival.count]} />
        {festival.summary ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {festival.summary}
          </p>
        ) : null}
      </div>
    </div>
  )
}

/**
 * One event's row. `onSchedule` is a festival's own page, where the block at
 * the left shows the time, because the heading over the row says the day.
 * `datedFrom` is the site's today, given where no heading says the month: the
 * grey line then starts with the date, as a festival's does. An event over
 * several days has its days there already.
 */
export function EventRow({
  event,
  onSchedule = false,
  datedFrom,
}: {
  event: ListedEvent
  onSchedule?: boolean
  datedFrom?: string
}) {
  // Only while the list is narrowed to a distance, like "2.3 km away".
  const distance = formatDirectoryDistance(event.distanceKm)
  const facts = [
    datedFrom && !spansSeveralDays(event)
      ? festivalDatesText({ startDate: event.startDate, endDate: event.startDate }, datedFrom)
      : null,
    eventListTimesText(event),
    event.placeName,
    event.category?.name,
    distance,
  ]
  // Cancelled or postponed stays listed with its label (task events/27).
  const off =
    event.scheduleStatus === "scheduled"
      ? null
      : SCHEDULE_STATUS_LABELS[event.scheduleStatus]
  const rsvp = rsvpState(event)

  return (
    <div className={rowClass}>
      {onSchedule ? <TimeBlock time={event.startTime} /> : <DayBlock date={event.startDate} />}

      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="font-heading text-2xl leading-snug wrap-anywhere">
            {/* The whole row is the link, the same as a card. */}
            <Link
              to="/events/$slug"
              params={{ slug: event.slug }}
              className={`rounded-sm after:absolute after:inset-0 group-hover:underline ${focusRing}`}
            >
              {event.title}
            </Link>
          </h3>
          {off ? (
            <Badge variant="outline">{off}</Badge>
          ) : event.ended ? (
            <Badge variant="outline">Ended</Badge>
          ) : null}
        </div>
        <Facts day={event.startDate} facts={facts} />
        {event.summary ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {event.summary}
          </p>
        ) : null}
        <PartOfFestivalLink festival={event.partOf} className="mt-1" />
      </div>

      {/* An event that is over, cancelled or postponed has no RSVP: its label
          says so, and RSVP and the going count mean nothing then. */}
      {rsvp ? (
        <div className="relative z-10 flex items-center gap-3">
          {/* Nothing until somebody has signed up. "0 going" on an event
              nobody has found yet argues against itself. */}
          {event.going ? (
            <span className="text-sm text-muted-foreground">
              {event.going === 1 ? "1 going" : `${event.going} going`}
            </span>
          ) : null}
          {/* A full event says so in place of the button (task events/37,
              Part 12), and so does one whose sign-ups have closed. The row
              still opens the page, where the waiting list is. */}
          {rsvp !== "open" ? (
            <span className="flex h-8 items-center text-sm font-medium">{RSVP_STATE_LABELS[rsvp]}</span>
          ) : (
            <Button asChild variant="outline" className="px-4">
              <Link
                to="/events/$slug"
                params={{ slug: event.slug }}
                aria-label={`RSVP to ${event.title}`}
              >
                RSVP
              </Link>
            </Button>
          )}
        </div>
      ) : null}
    </div>
  )
}
