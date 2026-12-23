import { z } from "zod"

import { addDays } from "@/lib/events/event-repeat"
import { formatEventShortDay, toClock } from "@/lib/events/event-time"

/**
 * A property's open houses and the times a visitor can book to see it (task
 * real-estate/01, Parts 34 to 36). Days and clock times are kept as the site's
 * own clock reads them, the way events keep theirs, so "2 PM" stays 2 PM on
 * either side of a clock change. Read by the editor, the page and the server.
 */

/** "2027-01-09", "14:00" and "16:00". */
export type OpenHouse = { id: string; day: string; starts: string; ends: string }

/** A time a visitor can book: when it starts, how long it runs, and how many bookings it takes. */
export type ViewingTime = { id: string; day: string; starts: string; minutes: number; places: number }

export type OpenHouseInput = Omit<OpenHouse, "id">
/** A viewing time as it is sent. One with no id is new. */
export type ViewingTimeInput = Omit<ViewingTime, "id"> & { id?: string }

/** Tyler's task: "at most 10 to come on one property". */
export const OPEN_HOUSES_MOST = 10
export const VIEWING_TIMES_MOST = 30
export const VIEWING_MINUTES = [15, 30, 45, 60, 90] as const
export const VIEWING_PLACES_MOST = 20
/** How far ahead a time can be, so a mistyped year is refused. */
const DAYS_AHEAD_MOST = 366

const DAY = /^\d{4}-\d{2}-\d{2}$/
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

function isRealDay(day: string): boolean {
  if (!DAY.test(day)) return false
  const at = new Date(`${day}T00:00:00Z`)
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day
}

const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))

function clockParts(clock: string): { time: string; half: "AM" | "PM" } {
  const text = toClock(clock)
  const hours = Number(text.slice(0, 2))
  const minutes = text.slice(3, 5)
  const hour = hours % 12 || 12
  return { time: minutes === "00" ? String(hour) : `${hour}:${minutes}`, half: hours < 12 ? "AM" : "PM" }
}

/** "2 PM" or "2:30 PM". */
export function clockText(clock: string): string {
  const { time, half } = clockParts(clock)
  return `${time} ${half}`
}

/** "2 to 4 PM", "11 AM to 1 PM" or "2:30 to 4 PM". */
function clockRangeText(starts: string, ends: string): string {
  const from = clockParts(starts)
  const to = clockParts(ends)
  return from.half === to.half ? `${from.time} to ${to.time} ${to.half}` : `${from.time} ${from.half} to ${to.time} ${to.half}`
}

/** "Sat, Jan 9, 2 to 4 PM", which the page puts after "Open house". */
export function openHouseText(time: OpenHouseInput): string {
  return `${formatEventShortDay(time.day)}, ${clockRangeText(time.starts, time.ends)}`
}

/** "Sat, Jan 9, 2 PM". */
export function viewingTimeText(time: Pick<ViewingTime, "day" | "starts">): string {
  return `${formatEventShortDay(time.day)}, ${clockText(time.starts)}`
}

/**
 * A card's tag: "Open house today", "Open house Sat" within the week, and
 * "Open house Jan 16" further off, where a weekday alone would name the wrong
 * Saturday.
 */
export function openHouseTag(day: string, today: string): string {
  if (day === today) return "Open house today"
  const [weekday = "", monthDay = ""] = formatEventShortDay(day).split(", ")
  return `Open house ${day <= addDays(today, 6) ? weekday : monthDay}`
}

/** Whether a day and a clock time are behind the site's clock, read as "2027-01-09T14:05". */
export function timeHasPassed(day: string, clock: string, wallClock: string): boolean {
  return `${day}T${toClock(clock)}` <= wallClock
}

function dayProblem(day: string, today: string): string | null {
  if (!isRealDay(day)) return "Pick a day for every time."
  if (day > addDays(today, DAYS_AHEAD_MOST)) return "Pick a day within the next year."
  return null
}

/** Why these open houses cannot be saved, or null. Whether one has passed is the server's to say. */
export function openHousesProblem(list: readonly OpenHouseInput[], today: string): string | null {
  for (const time of list) {
    const problem = dayProblem(time.day, today)
    if (problem) return problem
    if (!CLOCK.test(time.starts) || !CLOCK.test(time.ends)) return "Give every open house a start and an end."
    if (time.ends <= time.starts) return "An open house has to end after it starts."
  }
  if (list.length > OPEN_HOUSES_MOST) {
    return `A property can have ${OPEN_HOUSES_MOST} open houses to come. Take one off to add another.`
  }
  return null
}

/** Why these viewing times cannot be saved, or null. */
export function viewingTimesProblem(list: readonly ViewingTimeInput[], today: string): string | null {
  for (const time of list) {
    const problem = dayProblem(time.day, today)
    if (problem) return problem
    if (!CLOCK.test(time.starts)) return "Give every viewing time a start."
    if (!VIEWING_MINUTES.some((minutes) => minutes === time.minutes)) return "Pick how long every viewing runs."
    if (minutesOf(time.starts) + time.minutes > 24 * 60) return "A viewing has to end before midnight."
    if (!Number.isInteger(time.places) || time.places < 1 || time.places > VIEWING_PLACES_MOST) {
      return `A viewing time takes from 1 to ${VIEWING_PLACES_MOST} bookings.`
    }
  }
  if (list.length > VIEWING_TIMES_MOST) {
    return `A property can have ${VIEWING_TIMES_MOST} viewing times to come. Take one off to add another.`
  }
  return null
}

/** A viewing time on the property's page: how many places are left decides "Book" or "Taken". */
export type PublicViewingTime = { id: string; text: string; minutes: number; taken: boolean }

/** An open house on the property's page: its words, and its day and times for Add to calendar. */
export type PublicOpenHouse = OpenHouse & { text: string }

/** What a booking form sends. */
export type ViewingBookingInput = { name: string; email: string }

export const VIEWING_TAKEN = "Somebody has just taken that time. Pick another one."
export const VIEWING_CLOSED = "That time can't be booked any more."
export const VIEWING_ALREADY_YOURS = "You have already booked that time. The email we sent has the link to cancel it."
export const VIEWING_PERSON_BUSY = "You have booked a lot of viewings in the last hour. Please try again in an hour."

/** One booking as the dashboard's Viewings row and the agent's window show it. */
export type RealEstateViewing = {
  id: string
  propertyId: string
  propertyTitle: string
  propertySlug: string
  /** Whether the property has come off the site. */
  propertyEnded: boolean
  name: string
  email: string
  /** "Sat, Jan 9, 2 PM", on the site's own clock. */
  when: string
  minutes: number
  /** Whether its time has started already. */
  passed: boolean
  bookedAt: Date
}

/** A viewing time as the editor shows it, with how many have booked it. */
export type EditableViewingTime = ViewingTime & { booked: number }

/** Everything the times editor opens with. */
export type RealEstateTimes = {
  /** The site's today, "2027-01-09", for the day pickers and the checks. */
  today: string
  openHouses: OpenHouse[]
  viewingTimes: EditableViewingTime[]
}

const dayInput = z.string().regex(DAY)
const clockInput = z.string().regex(/^\d{2}:\d{2}$/)

/** What the times editor sends, checked the same way for an admin and for an agent. */
export const realEstateTimesShape = {
  openHouses: z.array(z.object({ day: dayInput, starts: clockInput, ends: clockInput })).max(50),
  viewingTimes: z
    .array(
      z.object({
        id: z.string().min(1).max(36).optional(),
        day: dayInput,
        starts: clockInput,
        minutes: z.number().int().min(5).max(480),
        places: z.number().int().min(1).max(50),
      })
    )
    .max(100),
}

export type RealEstateTimesInput = { openHouses: OpenHouseInput[]; viewingTimes: ViewingTimeInput[] }
