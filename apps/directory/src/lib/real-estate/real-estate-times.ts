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

const DAY_MINUTES = 24 * 60
const minutesOf = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))
const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`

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
  if (!isRealDay(day)) return "Pick a day."
  if (day > addDays(today, DAYS_AHEAD_MOST)) return "Pick a day within the next year."
  return null
}

/** What is wrong with one time, and which of its boxes to put right. */
export type TimeProblem<Box extends string> = { box: Box; words: string }

export function openHouseProblem(time: OpenHouseInput, today: string): TimeProblem<"day" | "starts" | "ends"> | null {
  const day = dayProblem(time.day, today)
  if (day) return { box: "day", words: day }
  if (!CLOCK.test(time.starts)) return { box: "starts", words: "Add when it starts." }
  if (!CLOCK.test(time.ends)) return { box: "ends", words: "Add when it ends." }
  if (time.ends <= time.starts) return { box: "ends", words: "It has to end after it starts." }
  return null
}

export function viewingTimeProblem(
  time: ViewingTimeInput,
  today: string
): TimeProblem<"day" | "starts" | "minutes" | "places"> | null {
  const day = dayProblem(time.day, today)
  if (day) return { box: "day", words: day }
  if (!CLOCK.test(time.starts)) return { box: "starts", words: "Add when it starts." }
  if (!VIEWING_MINUTES.some((minutes) => minutes === time.minutes)) return { box: "minutes", words: "Pick how long it runs." }
  if (minutesOf(time.starts) + time.minutes > DAY_MINUTES) return { box: "starts", words: "It has to end before midnight." }
  if (!Number.isInteger(time.places) || time.places < 1 || time.places > VIEWING_PLACES_MOST) {
    return { box: "places", words: `It takes from 1 to ${VIEWING_PLACES_MOST} bookings.` }
  }
  return null
}

/** What one time is called in its window and in a message: "Open house 2", counted from the top. */
export const openHouseName = (index: number) => `Open house ${index + 1}`
export const viewingTimeName = (index: number) => `Viewing time ${index + 1}`

/** Why these open houses cannot be saved, naming the one at fault, or null. Whether one has passed is the server's to say. */
export function openHousesProblem(list: readonly OpenHouseInput[], today: string): string | null {
  for (const [index, time] of list.entries()) {
    const problem = openHouseProblem(time, today)
    if (problem) return `${openHouseName(index)}: ${problem.words}`
  }
  if (list.length > OPEN_HOUSES_MOST) {
    return `A property can have ${OPEN_HOUSES_MOST} open houses to come. Take one off to add another.`
  }
  return null
}

/** Why these viewing times cannot be saved, naming the one at fault, or null. */
export function viewingTimesProblem(list: readonly ViewingTimeInput[], today: string): string | null {
  for (const [index, time] of list.entries()) {
    const problem = viewingTimeProblem(time, today)
    if (problem) return `${viewingTimeName(index)}: ${problem.words}`
  }
  if (list.length > VIEWING_TIMES_MOST) {
    return `A property can have ${VIEWING_TIMES_MOST} viewing times to come. Take one off to add another.`
  }
  return null
}

/**
 * What a new open house starts as: the last one's hours, and no day, because
 * a second open house is usually on another day.
 */
export function nextOpenHouse(last: OpenHouseInput | undefined): OpenHouseInput {
  return { day: "", starts: last?.starts || "14:00", ends: last?.ends || "16:00" }
}

/**
 * What a new viewing time starts as: the last one's day and length, starting
 * when that one ends. One that would run past midnight keeps the last one's
 * start.
 */
export function nextViewingTime(
  last: Pick<ViewingTime, "day" | "starts" | "minutes"> | undefined
): Pick<ViewingTime, "day" | "starts" | "minutes"> {
  if (!last) return { day: "", starts: "18:00", minutes: 30 }
  if (!CLOCK.test(last.starts)) return { day: last.day, starts: "18:00", minutes: last.minutes }
  const starts = minutesOf(last.starts) + last.minutes
  return {
    day: last.day,
    starts: starts + last.minutes > DAY_MINUTES ? last.starts : clockOf(starts),
    minutes: last.minutes,
  }
}

/** A booked viewing time that saving would move or take away, so everybody who booked it is emailed. */
export type TouchedViewing = { id: string; was: string; now: string | null; booked: number }

/**
 * The booked times that saving these would move or remove. One that only runs
 * longer or takes more bookings emails nobody, so it is not here.
 */
export function touchedViewings(
  before: readonly EditableViewingTime[],
  after: readonly ViewingTimeInput[]
): TouchedViewing[] {
  return before.flatMap((time) => {
    if (!time.booked) return []
    const next = after.find((each) => each.id === time.id)
    if (next && next.day === time.day && next.starts === time.starts) return []
    return [{ id: time.id, was: viewingTimeText(time), now: next ? viewingTimeText(next) : null, booked: time.booked }]
  })
}

/** How many addresses a message names before it counts the rest. */
const NAMED_MOST = 5

/**
 * Said when times were saved but some of the people who booked could not be
 * emailed. It names them, because a removed time takes its bookings with it
 * and nowhere else would say who to write to.
 */
export function viewingsNotEmailedWords(emails: readonly string[]): string {
  const more = emails.length - NAMED_MOST
  const named = emails.slice(0, NAMED_MOST).join(", ")
  return `The times are saved, but the email did not go to ${named}${more > 0 ? ` and ${more} more` : ""}. Tell ${emails.length === 1 ? "them" : "each of them"} yourself.`
}

/** A viewing time on the property's page: how many places are left decides "Book" or "Taken". */
export type PublicViewingTime = {
  id: string
  /** "Sat, Jan 9, 2 PM". */
  text: string
  /** Its two halves, "Sat, Jan 9" and "2 PM", for a list with each day written once. */
  day: string
  clock: string
  minutes: number
  taken: boolean
}

/** The times under their days, in the order they came, which is the soonest first. */
export function viewingDays(times: readonly PublicViewingTime[]): { day: string; times: PublicViewingTime[] }[] {
  const days = new Map<string, PublicViewingTime[]>()
  for (const time of times) days.set(time.day, [...(days.get(time.day) ?? []), time])
  return [...days].map(([day, onDay]) => ({ day, times: onDay }))
}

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
  /** When it did: a booking is deleted 90 days later. */
  propertyEndedAt: Date | null
  name: string
  email: string
  /** "2027-01-09" */
  day: string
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

/** What a save answers: the times as they now are, and the addresses whose email about a moved or removed viewing did not go. */
export type SavedRealEstateTimes = RealEstateTimes & { notEmailed: string[] }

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
