/**
 * A date on City tracker is a day, a month, a season or a year (task
 * city-tracker/01, Part 3). It is kept as the first day it covers and how
 * exact it is, so "Spring 2027" is 2027-04-01 and 'season'. Sorting and "has
 * it passed" use the last day it covers.
 *
 * Every day here is the site's own (`siteDay`), as "2027-06-14". Browser-safe.
 */

export const TRACKER_EXACTNESS = ["day", "month", "season", "year"] as const
export type TrackerExact = (typeof TRACKER_EXACTNESS)[number]

export const TRACKER_EXACT_LABELS: Record<TrackerExact, string> = {
  day: "Day",
  month: "Month",
  season: "Season",
  year: "Year",
}

export type TrackerDate = { start: string; exact: TrackerExact }

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

/** The four quarters of a year, so no season runs over New Year. */
export const SEASON_NAMES = ["Winter", "Spring", "Summer", "Fall"] as const

export const TRACKER_YEAR_MIN = 1800
export const TRACKER_YEAR_MAX = 2200

const DAY_MS = 24 * 60 * 60 * 1000
const two = (value: number) => String(value).padStart(2, "0")
const yearOf = (day: string) => Number(day.slice(0, 4))
const monthOf = (day: string) => Number(day.slice(5, 7))

function isRealDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const at = new Date(`${value}T00:00:00Z`)
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value) return false
  return yearOf(value) >= TRACKER_YEAR_MIN && yearOf(value) <= TRACKER_YEAR_MAX
}

/** The first day of the month, season or year that holds this day. */
function firstDayOf(day: string, exact: TrackerExact): string {
  if (exact === "day") return day
  if (exact === "year") return `${day.slice(0, 4)}-01-01`
  const month = exact === "month" ? monthOf(day) : Math.floor((monthOf(day) - 1) / 3) * 3 + 1
  return `${day.slice(0, 4)}-${two(month)}-01`
}

/** The date at this day, as exact as asked: June 14, 2027 as a season is spring 2027. */
export function trackerDate(day: string, exact: TrackerExact): TrackerDate {
  return { start: firstDayOf(day, exact), exact }
}

/** A saved or sent date read safely, or null for none and for anything that is not one. */
export function readTrackerDate(value: unknown): TrackerDate | null {
  if (!value || typeof value !== "object") return null
  const { start, exact } = value as Record<string, unknown>
  const known = TRACKER_EXACTNESS.find((each) => each === exact)
  if (!known || typeof start !== "string" || !isRealDay(start)) return null
  return trackerDate(start, known)
}

export function lastDayOf(date: TrackerDate): string {
  if (date.exact === "day") return date.start
  if (date.exact === "year") return `${date.start.slice(0, 4)}-12-31`
  const month = monthOf(date.start) + (date.exact === "season" ? 2 : 0)
  // Day 0 of the next month is the last of this one.
  const last = new Date(Date.UTC(yearOf(date.start), month, 0)).getUTCDate()
  return `${date.start.slice(0, 4)}-${two(month)}-${two(last)}`
}

export function sameTrackerDate(a: TrackerDate | null, b: TrackerDate | null): boolean {
  return a === b || (a !== null && b !== null && a.start === b.start && a.exact === b.exact)
}

/** Whether the whole of it is behind us. "Spring 2027" has passed on July 1, 2027. */
export function hasPassed(date: TrackerDate, today: string): boolean {
  return lastDayOf(date) < today
}

/** Whether none of it has come yet. "December 2026" has come on December 30, 2026. */
export function isStillToCome(date: TrackerDate, today: string): boolean {
  return date.start > today
}

/** Whether `next` is a move later, and not only a less exact way to say the same time (Part 19). */
export function isLaterThan(next: TrackerDate, before: TrackerDate): boolean {
  return next.start > lastDayOf(before)
}

/** Whether it names this month, or a day in it. Only such a date is in a month's number (Part 34). */
export function namesMonth(date: TrackerDate, month: string): boolean {
  return (date.exact === "day" || date.exact === "month") && date.start.slice(0, 7) === month
}

/** "June 14, 2027", "June 2027", "Spring 2027" or "2027". */
export function trackerDateText(date: TrackerDate): string {
  const year = date.start.slice(0, 4)
  const month = MONTH_NAMES[monthOf(date.start) - 1]
  if (date.exact === "day") return `${month} ${Number(date.start.slice(8))}, ${year}`
  if (date.exact === "month") return `${month} ${year}`
  if (date.exact === "season") return `${SEASON_NAMES[Math.floor((monthOf(date.start) - 1) / 3)]} ${year}`
  return year
}

/** The dashboard's form, as every other list there has it: "Jun 14, 2027". Visitors read the whole month. */
export function trackerDateShort(date: TrackerDate): string {
  const text = trackerDateText(date)
  return date.exact === "day" || date.exact === "month" ? text.replace(/^[A-Za-z]+/, (month) => month.slice(0, 3)) : text
}

/** The same inside a sentence: "opening spring 2027". */
export function trackerDateInWords(date: TrackerDate): string {
  const text = trackerDateText(date)
  return date.exact === "season" ? text.toLowerCase() : text
}

/** "January 31", with the year only when the next January 31 is not the one meant. */
export function dayWithoutYear(day: string, today: string): string {
  const text = trackerDateText({ start: day, exact: "day" })
  const away = daysBetween(today, day)
  return away >= 0 && away < 330 ? text.replace(/, \d{4}$/, "") : text
}

/** The same, short. */
export function shortDay(day: string, today: string): string {
  return dayWithoutYear(day, today).replace(/^[A-Za-z]+/, (month) => month.slice(0, 3))
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS)
}

export function dayPlus(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10)
}

/** The same day a year earlier, with February 29 read as the 28th. */
export function yearBefore(day: string): string {
  const wanted = `${yearOf(day) - 1}${day.slice(4)}`
  return isRealDay(wanted) ? wanted : `${wanted.slice(0, 8)}28`
}
