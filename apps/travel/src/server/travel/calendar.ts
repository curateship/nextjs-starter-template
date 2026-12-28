import { and, asc, eq, isNull } from "drizzle-orm"

import { minutesOf } from "@/lib/travel/board"
import { addDays, dateOfDay } from "@/lib/travel/dates"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { calendarSlot, phoneSeries } from "@/lib/travel/phone-calendar"
import { runId, type RepeatCard } from "@/lib/travel/repeat-cards"
import type { RepeatRun } from "@/lib/travel/repeats"
import { appUrlFor } from "@/server/app-url"
import { createSecretToken } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip, type ActivityRow, type TripRow } from "@/server/travel/access"
import { cardTimeZones } from "@/server/travel/card-time-zones"
import { planTripRepeats } from "@/server/travel/repeat-plan"
import { travelActivities, travelTrips } from "@/server/travel/schema"

/**
 * A trip as a calendar that Apple and Google Calendar subscribe to (task part
 * 45). The address carries a long secret instead of a sign-in, because a
 * phone's calendar can't sign in. Anyone holding the address can read the
 * trip's timed activities, so Reset link swaps the secret for a new one and
 * the old address stops working at once.
 */

/** An activity with no length set shows as an hour. */
const DEFAULT_MINUTES = 60
const DAY_MINUTES = 24 * 60

/** 64 hex characters, the shape `createSecretToken` makes. */
const TOKEN_PATTERN = /^[a-f0-9]{64}$/

type CalendarTrip = Pick<TripRow, "id" | "name" | "days" | "startDate" | "timeZone" | "timeZoneGuessed" | "repeatsOnPhone" | "phoneTypesOff">
type CalendarActivity = Pick<
  ActivityRow,
  "id" | "day" | "position" | "title" | "typeId" | "startTime" | "durationMinutes" | "dayPart" | "nights" | "place" | "deletedAt" | "updatedAt"
>

/** Text inside a calendar line, with the four characters the format reserves escaped. */
export function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
}

/**
 * Splits a line so no piece is longer than 75 bytes, as the calendar format
 * asks. Each piece after the first starts with a space, which counts toward
 * its 75. A character written in several bytes is never cut in half.
 */
export function foldLine(line: string) {
  const encoder = new TextEncoder()
  const pieces: string[] = []
  let current = ""
  let size = 0
  for (const character of line) {
    const bytes = encoder.encode(character).length
    if (size + bytes > 75) {
      pieces.push(current)
      current = " "
      size = 1
    }
    current += character
    size += bytes
  }
  pieces.push(current)
  return pieces.join("\r\n")
}

/** "2026-03-04" and "09:30" as "20260304T093000". "24:30" is the date after, at half past midnight. */
function localStamp(date: string, time: string) {
  const minutes = minutesOf(time)
  const on = addDays(date, Math.floor(minutes / DAY_MINUTES))
  return `${on.replace(/-/g, "")}T${timeOfMinutes(minutes % DAY_MINUTES).replace(":", "")}00`
}

/** A moment as "20260304T093000Z". */
function utcStamp(at: Date) {
  return at.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
}

/**
 * The calendar file for one trip. Each activity on a day with a start time
 * becomes an event at that time where the card is (`cardTimeZones`). With no
 * time zone to be found, the time has none, which a phone reads as its own
 * local time. A trip with no start date gives a calendar with no events,
 * because its days have no dates yet.
 *
 * Each event carries the link that opens the trip on its card (Travel
 * features 4, part 2; Tyler, 6 Nov 2026: "Link to the card"), as its `URL` and
 * again as its notes, because some phones never show `URL`. Signed out, the
 * link goes to sign-in first and then on to the card.
 *
 * A repeat is one event that repeats (Travel features 9, part 24): every day
 * from its first to its last, with the days it isn't on left out by `EXDATE`,
 * and a day with a time or a time zone of its own as an event in the series by
 * `RECURRENCE-ID`. Those two are what Apple and Google write themselves. A plain
 * list of dates, `RDATE`, is not used: Apple Calendar ignores it (looked up
 * 27 Dec 2026). The last day is a count and not a date, so it needs no time
 * zone.
 */
export function buildTripCalendar(
  trip: CalendarTrip,
  activities: readonly CalendarActivity[],
  at: Date = new Date(),
  cardLink: (activityId: string) => string = (activityId) => appUrlFor(`/trips/${trip.id}?open=${activityId}`),
  repeats: readonly RepeatCard[] = []
) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Travel//Trip calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(trip.name)}`,
    // Asks the phone to look for changes every hour. Apple and Google each
    // keep their own schedule, so this is a request, not a promise.
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ]
  if (trip.timeZone) lines.push(`X-WR-TIMEZONE:${trip.timeZone}`)
  const timeZoneOf = cardTimeZones(trip, activities, repeats)
  const stamped = (name: string, timeZone: string | null, date: string, time: string) =>
    timeZone ? `${name};TZID=${timeZone}:${localStamp(date, time)}` : `${name}:${localStamp(date, time)}`
  const about = ({ title, place }: Pick<CalendarActivity, "title" | "place">, link: string) => {
    const location = [place?.name, place?.address]
      .map((part) => part?.trim())
      .filter((part, index, all) => part && all.indexOf(part) === index)
      .join(", ")
    return [
      `SUMMARY:${escapeText(title)}`,
      ...(location ? [`LOCATION:${escapeText(location)}`] : []),
      `URL:${link}`,
      `DESCRIPTION:${escapeText(link)}`,
    ]
  }

  for (const activity of activities) {
    const slot = calendarSlot(trip, activity)
    if (!slot) continue
    lines.push(
      "BEGIN:VEVENT",
      `UID:${activity.id}@travel`,
      `DTSTAMP:${utcStamp(at)}`,
      `LAST-MODIFIED:${utcStamp(activity.updatedAt)}`,
      stamped("DTSTART", timeZoneOf(activity.id, slot.date), slot.date, slot.time),
      `DURATION:PT${activity.durationMinutes ?? DEFAULT_MINUTES}M`,
      ...about(activity, cardLink(activity.id)),
      "END:VEVENT"
    )
  }

  for (const { repeat, id, runs, ...usual } of phoneSeries(trip, repeats)) {
    // On one day only it is a plain event, at that day's own time.
    const { startTime, durationMinutes } = runs.length === 1 ? { ...runs[0], startTime: runs[0].startTime! } : usual
    const dateOf = (day: number) => dateOfDay(trip.startDate, day)!
    const zoneOn = (run: RepeatRun) => timeZoneOf(runId(repeat.id, run.day, run.slot), dateOf(run.day))
    const zone = mostOften(runs.map(zoneOn))
    const first = runs[0].day
    const last = runs.at(-1)!.day
    const on = new Set(runs.map((run) => run.day))
    const leftOut = Array.from({ length: last - first + 1 }, (_, index) => first + index).filter((day) => !on.has(day))
    const head = ["BEGIN:VEVENT", `UID:${id}@travel`, `DTSTAMP:${utcStamp(at)}`]
    lines.push(
      ...head,
      stamped("DTSTART", zone, dateOf(first), startTime),
      `DURATION:PT${durationMinutes ?? DEFAULT_MINUTES}M`,
      ...(last > first ? [`RRULE:FREQ=DAILY;COUNT=${last - first + 1}`] : []),
      ...leftOut.map((day) => stamped("EXDATE", zone, dateOf(day), startTime)),
      ...about(repeat, cardLink(repeat.id)),
      "END:VEVENT"
    )
    for (const run of runs) {
      const own = zoneOn(run)
      if (run.startTime === startTime && run.durationMinutes === durationMinutes && own === zone) continue
      lines.push(
        ...head,
        stamped("RECURRENCE-ID", zone, dateOf(run.day), startTime),
        stamped("DTSTART", own, dateOf(run.day), run.startTime!),
        `DURATION:PT${run.durationMinutes ?? DEFAULT_MINUTES}M`,
        ...about(repeat, cardLink(repeat.id)),
        "END:VEVENT"
      )
    }
  }

  lines.push("END:VCALENDAR")
  return `${lines.map(foldLine).join("\r\n")}\r\n`
}

/** The one there is most of, the earliest of a draw. */
function mostOften<T>(values: readonly T[]): T {
  const counts = new Map<T, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].reduce((most, each) => (each[1] > most[1] ? each : most))[0]
}

/** The calendar file for a link's secret, or null when no trip has it. */
export async function loadCalendarFeed(token: string, database: CustomShellDb = db, at: Date = new Date()) {
  if (!TOKEN_PATTERN.test(token)) return null
  // A trip in the bin has no calendar until it is put back (Travel features part 8).
  const [trip] = await database
    .select()
    .from(travelTrips)
    .where(and(eq(travelTrips.calendarToken, token), isNull(travelTrips.deletedAt)))
    .limit(1)
  if (!trip) return null
  const activities = await database
    .select()
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt)))
    .orderBy(asc(travelActivities.day), asc(travelActivities.position))
  // Kept off the phone, their days aren't worked out at all.
  const repeats = trip.repeatsOnPhone ? (await planTripRepeats(trip, database, at)).cards : []
  return buildTripCalendar(trip, activities, at, undefined, repeats)
}

export type CalendarLink = {
  /** The address as the web reads it, for copying. */
  url: string
  /** The same address starting webcal://, which a phone opens in its calendar app. */
  webcalUrl: string
}

function linkFor(token: string): CalendarLink {
  const url = appUrlFor(`/api/travel/calendar/${token}`)
  return { url, webcalUrl: url.replace(/^https?:\/\//, "webcal://") }
}

/** The trip's calendar link, made the first time it's asked for. Needs a start date. */
export async function makeCalendarLink(userId: string, tripId: string, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.startDate) throw new Error(TRAVEL_ERRORS.needsStartDate)
  if (trip.calendarToken) return linkFor(trip.calendarToken)
  const token = createSecretToken()
  await database.update(travelTrips).set({ calendarToken: token }).where(eq(travelTrips.id, trip.id))
  return linkFor(token)
}

/** A new secret for the trip's calendar link. The old link stops working at once. */
export async function resetCalendarLink(userId: string, tripId: string, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.startDate) throw new Error(TRAVEL_ERRORS.needsStartDate)
  const token = createSecretToken()
  await database.update(travelTrips).set({ calendarToken: token }).where(eq(travelTrips.id, trip.id))
  return linkFor(token)
}
