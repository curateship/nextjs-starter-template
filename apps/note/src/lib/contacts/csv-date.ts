import { DAY_MS, formatDate } from "@/lib/format/format-time"

/**
 * Reading the dates in a CSV file, for the two imports that take one: the
 * Subscribers import and the Leads import (Tyler, 13 Dec 2026: "I uploaded a
 * csv file with a date col but the import csv doesnt seem to catch it").
 *
 * A date column is the day each person was added, which is the list's Added
 * column. Without one, everybody in a file is dated the day of the import.
 */

/** Which of the day and the month a file of 3/4/2026 dates writes first. */
export type DateOrder = "dmy" | "mdy"

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
]

/** Words that say when by themselves: "Created", "Date added", "Joined on". */
const DONE = "added|created|joined|subscribed|signed up|submitted"
/** Words that need "date" or "time" after them: "Signup date", "Optin time". */
const STEM = "creation|join|subscribe|subscription|sign ?up|opt ?in|confirm|submission"

const ADDED_HEADING = new RegExp(
  `^(date|timestamp|(date )?(${DONE})( (at|on|date|time))?|(${STEM}) (date|time))$`
)

/**
 * True for a heading that holds when somebody was added. `words` is the
 * heading as the two `guess…Field` functions make it: lower case, with
 * everything that is not a letter turned into a space.
 */
export function isAddedDateHeading(words: string): boolean {
  return ADDED_HEADING.test(words)
}

/**
 * The order this computer writes a date in. A spreadsheet saves 3 April as
 * 3/4/2026 or 4/3/2026 by the computer's own setting, so that setting is the
 * best guess for a file whose dates fit both.
 */
export function localDateOrder(): DateOrder {
  const parts = new Intl.DateTimeFormat().formatToParts(new Date(2026, 0, 2))
  const day = parts.findIndex((part) => part.type === "day")
  const month = parts.findIndex((part) => part.type === "month")
  return day < month ? "dmy" : "mdy"
}

/**
 * Which comes first in a column of dates written in numbers. One date settles
 * the whole column: 25/3/2026 can only be day first, 3/25/2026 only month
 * first. A column where every date fits both is read the `fallback` way.
 */
export function dateOrderOf(values: string[], fallback: DateOrder): DateOrder {
  for (const value of values) {
    const match = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/.exec(value)
    if (!match) continue
    if (Number(match[1]) > 12) return "dmy"
    if (Number(match[2]) > 12) return "mdy"
  }
  return fallback
}

/** A clock time after the date, with or without seconds, am or pm, and a zone. */
const TIME =
  /^(?:,? ?(?:t|at )?(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)? ?(am|pm|a\.m\.|p\.m\.)? ?(z|utc|gmt|[+-]\d{2}(?::?\d{2})?)?)?$/

/** The year, month and day a cell opens with, and whatever follows them. */
function splitDate(text: string, order: DateOrder) {
  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(.*)$/.exec(text)
  if (match) return { year: match[1], month: Number(match[2]), day: match[3], rest: match[4] }

  match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(.*)$/.exec(text)
  if (match) {
    const [first, second] = order === "dmy" ? [match[1], match[2]] : [match[2], match[1]]
    return { year: match[3], month: Number(second), day: first, rest: match[4] }
  }

  match = /^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(.*)$/.exec(text)
  if (match) return { year: match[3], month: monthNumber(match[1]), day: match[2], rest: match[4] }

  match = /^(\d{1,2})(?:st|nd|rd|th)?[- ]([a-z]{3,9})\.?,?[- ](\d{4}|\d{2})(.*)$/.exec(text)
  if (match) return { year: match[3], month: monthNumber(match[2]), day: match[1], rest: match[4] }

  return null
}

/** 1 for "jan" or "january", 9 for "sep", "sept" or "september"; 0 for any other word. */
function monthNumber(word: string | undefined): number {
  return word ? MONTHS.findIndex((month) => month.startsWith(word)) + 1 : 0
}

/** How many minutes ahead of UTC a zone such as "+05:30", "-08" or "z" is. */
function zoneMinutes(zone: string): number {
  const match = /^([+-])(\d{2}):?(\d{2})?$/.exec(zone)
  if (!match) return 0
  return (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3] ?? 0))
}

/**
 * One cell as a moment, or null when it is not a date.
 *
 * Read: 2026-03-25 and 2026/03/25, 25/03/2026 and 03/25/2026 (with dashes or
 * dots too, and a two-figure year), 25 Mar 2026, 25-Mar-26 and March 25, 2026,
 * each with a clock time after it or not. A date with no time is read as noon,
 * so it is the same day wherever it is looked at from. A time with no zone is
 * this computer's time.
 *
 * Nobody was added in the future: a date more than a day ahead of `at` is not
 * a date, and one a little ahead (a clock an hour off, today's date before
 * noon) is read as `at`.
 */
export function readCsvDate(value: string, order: DateOrder, at: Date = new Date()): Date | null {
  const text = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,? /, "")
  const parts = splitDate(text, order)
  const time = parts ? TIME.exec(parts.rest ?? "") : null
  if (!parts || !time || !parts.year || !parts.day) return null

  let year = Number(parts.year)
  // A two-figure year is this century up to this year, and last century past it.
  if (parts.year.length === 2) year += year <= at.getFullYear() % 100 ? 2000 : 1900
  const { month } = parts
  const day = Number(parts.day)
  // 31 Feb and month 13 are not dates, and neither is the year 0026: `Date`
  // would read that one as 1926. Day 0 of the next month is the last day of
  // this one.
  if (year < 1000 || month < 1 || month > 12 || day < 1) return null
  if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null

  const [, hourText, minuteText, secondText, half, zone] = time
  let moment: Date
  if (hourText === undefined) {
    moment = new Date(year, month - 1, day, 12)
  } else {
    let hour = Number(hourText)
    const minute = Number(minuteText)
    const second = Number(secondText ?? 0)
    if (half) {
      if (hour < 1 || hour > 12) return null
      hour = (hour % 12) + (half.startsWith("p") ? 12 : 0)
    }
    if (hour > 23 || minute > 59 || second > 59) return null
    moment = zone
      ? new Date(Date.UTC(year, month - 1, day, hour, minute, second) - zoneMinutes(zone) * 60_000)
      : new Date(year, month - 1, day, hour, minute, second)
  }

  if (moment.getTime() > at.getTime() + DAY_MS) return null
  return moment.getTime() > at.getTime() ? new Date(at) : moment
}

/**
 * A reader for one column of a file: the column's order is worked out once,
 * from every row, then each cell is read with it.
 */
export function csvDateColumn(
  rows: string[][],
  column: number,
  fallback: DateOrder = localDateOrder(),
  at: Date = new Date()
): (value: string) => Date | null {
  const order = dateOrderOf(
    rows.map((cells) => cells[column] ?? ""),
    fallback
  )
  return (value) => readCsvDate(value, order, at)
}

/**
 * True when a column's first rows hold at least one date. A heading can read
 * like a date and hold something else ("Subscribed" over yes and no), and
 * guessing that column as the date would leave everybody in the file undated.
 */
export function columnHoldsDate(rows: string[][], column: number): boolean {
  const first = rows.slice(0, 50)
  const read = csvDateColumn(first, column)
  return first.some((cells) => read(cells[column] ?? "") !== null)
}

/**
 * The import window's example line for a date column: the first row's cell and
 * the day it was read as, so 3/4/2026 read the wrong way round is seen before
 * anything is imported.
 */
export function describeFirstDate(rows: string[][], column: number): string | null {
  const raw = rows[0]?.[column]?.trim()
  if (!raw) return null
  const date = csvDateColumn(rows, column)(raw)
  return date ? `${raw}, read as ${formatDate(date)}` : `${raw}, which is not a date`
}

/**
 * The server's own check of a date the browser read from a file: the date, or
 * null when it is none that can be used. Nobody was added in the future, so a
 * date ahead of the server's clock is read as now.
 */
export function importedDate(value: Date | null | undefined, timestamp: Date): Date | null {
  if (!value || Number.isNaN(value.getTime())) return null
  return value.getTime() > timestamp.getTime() ? timestamp : value
}
