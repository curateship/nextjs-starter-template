/**
 * Every date and time the app shows a person. They used to live in `money.ts`,
 * where nobody looking for a date formatter would think to check — which is how
 * six screens ended up hand-rolling their own `Intl.DateTimeFormat`.
 *
 * Every formatter below is built once, here, and reused. Building an
 * `Intl.DateTimeFormat` is far more expensive than using one, and these are
 * called once per row per render on tables that list hundreds of them.
 */

const DAY = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" })

const MONTH_AND_DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
})

const DAY_AND_TIME = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
})

const MONTH_DAY_AND_TIME = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

const DAY_IN_UTC = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  dateStyle: "medium",
})

const MONTH_IN_UTC = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
})

const CLOCK_TIME = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
})

const CLOCK_TIME_TO_THE_SECOND = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
})

/** "Jul 30, 2025" — a day, where the clock time carries no meaning. */
export function formatDate(value: string | Date | null) {
  if (!value) return "-"
  return DAY.format(typeof value === "string" ? new Date(value) : value)
}

/** "Dec 10" — a day in a list short enough that the year goes without saying. */
export function formatMonthDay(value: string | Date | null) {
  if (!value) return "-"
  return MONTH_AND_DAY.format(typeof value === "string" ? new Date(value) : value)
}

/** Same date, plus the clock time — for logs where the order of events matters. */
export function formatDateTime(value: string | Date | null) {
  if (!value) return "-"
  return DAY_AND_TIME.format(typeof value === "string" ? new Date(value) : value)
}

/** A real date from what was handed in, or null when there is none to read. */
function readDate(value: string | Date | null) {
  if (!value) return null
  const date = typeof value === "string" ? new Date(value) : value
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * "Oct 14" for a day this year and "Oct 14, 2025" for any other, for lists
 * that are mostly recent, where the year is only worth its room when it is
 * not the one everybody assumes.
 */
export function formatRecentDay(value: string | Date | null, now = new Date()) {
  const date = readDate(value)
  if (!date) return "-"
  return (date.getFullYear() === now.getFullYear() ? MONTH_AND_DAY : DAY).format(date)
}

/** The same rule with the clock time: "Aug 11, 2:14 PM", or "Aug 11, 2025, 2:14 PM". */
export function formatRecentDayAndTime(value: string | Date | null, now = new Date()) {
  const date = readDate(value)
  if (!date) return "-"
  return (date.getFullYear() === now.getFullYear() ? MONTH_DAY_AND_TIME : DAY_AND_TIME).format(date)
}

/**
 * "Aug 6, 2025" for a whole day picked off a calendar, read back in the same
 * timezone it was written in.
 *
 * An announcement's window is stored as midnight UTC of the day chosen in the
 * date picker. Read in the reader's own timezone, midnight UTC on Aug 6 is
 * still Aug 5 for everyone west of Greenwich — so the page would show the day
 * before the one that was typed in. Reading it back in UTC is what makes
 * "pick Aug 6" say "Aug 6" everywhere.
 */
export function formatUtcDate(value: string | Date | null) {
  if (!value) return "-"
  return DAY_IN_UTC.format(typeof value === "string" ? new Date(value) : value)
}

/**
 * "August 2026" — a month with no day in it, for a card's expiry.
 *
 * `month` is 1-12, the way it is printed on the card and the way Stripe gives
 * it. Read back in UTC so the month named is the month meant, everywhere.
 */
export function formatMonthAndYear(year: number, month: number) {
  return MONTH_IN_UTC.format(new Date(Date.UTC(year, month - 1, 1)))
}

/**
 * "3:42 PM" — the clock on its own, for a row in a list that already says
 * which day it is covering. Pass `seconds` for a live log, where two entries a
 * moment apart would otherwise read as the same time.
 */
export function formatClockTime(
  value: string | Date | null,
  { seconds = false } = {}
) {
  if (!value) return "-"
  return (seconds ? CLOCK_TIME_TO_THE_SECOND : CLOCK_TIME).format(
    typeof value === "string" ? new Date(value) : value
  )
}

/**
 * How long something lasted: "20s", "9m", "3h 12m", or "3d 4h".
 *
 * The smaller part stays when it changes the answer. A decimal such as 3.2h
 * makes somebody turn the fraction back into minutes, while rounding to 3h
 * throws those minutes away. Callers that give zero a specific meaning can
 * name it without keeping another duration formatter.
 */
export function formatDuration(
  milliseconds: number,
  { zero }: { zero?: string } = {}
): string {
  if (milliseconds <= 0 && zero !== undefined) return zero

  const duration = Math.max(0, milliseconds)
  if (duration < 60_000) {
    return `${Math.max(1, Math.round(duration / 1000))}s`
  }

  const minutes = Math.floor(duration / 60_000)
  if (minutes < 60) return `${minutes}m`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const remainder = minutes % 60
    return remainder === 0 ? `${hours}h` : `${hours}h ${remainder}m`
  }

  const days = Math.floor(hours / 24)
  const remainder = hours % 24
  return remainder === 0 ? `${days}d` : `${days}d ${remainder}h`
}

const RELATIVE_TIME = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" })

const RELATIVE_UNITS: [unit: Intl.RelativeTimeFormatUnit, ms: number][] = [
  ["year", 365 * 24 * 60 * 60 * 1000],
  ["month", 30 * 24 * 60 * 60 * 1000],
  ["day", 24 * 60 * 60 * 1000],
  ["hour", 60 * 60 * 1000],
  ["minute", 60 * 1000],
]

/**
 * "3 minutes ago", "yesterday" — for a time whose whole meaning is how long ago
 * it was, such as when a signed-in device was last used. Pair it with the exact
 * date in a `title` where the precise moment still matters.
 */
export function formatTimeAgo(value: string | Date | null) {
  if (!value) return "-"
  const date = typeof value === "string" ? new Date(value) : value
  const elapsed = Date.now() - date.getTime()

  for (const [unit, unitMs] of RELATIVE_UNITS) {
    if (elapsed >= unitMs) {
      return RELATIVE_TIME.format(-Math.floor(elapsed / unitMs), unit)
    }
  }

  // Under a minute, and anything dated slightly ahead of this clock.
  return "Just now"
}

export const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Midnight at the start of a date, in the reader's own timezone.
 *
 * Everything that asks "was this today, or yesterday" has to compare whole
 * days rather than moments, or 11pm and 1am read as a day apart when they are
 * an hour apart.
 */
function startOfDay(date: Date) {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

/** Whole days between two moments, counting from the start of each day. */
export function daysBetween(from: Date, to: Date) {
  return Math.floor(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS
  )
}

/**
 * How an activity stream says when: "Just now", "5 minutes ago", "2 hours ago"
 * while it is still today's news, and the plain date once it is a day old. A
 * stamp like "Jul 30, 3:42 PM" on a notice that landed a minute ago makes the
 * reader work out for themselves that it just happened.
 *
 * `absolute` is the format an older item falls back to, so a list that needs the
 * clock time on old rows can pass `formatDateTime`.
 */
export function formatRelativeTime(
  value: string | Date | null,
  absolute: (value: Date) => string = formatDate
) {
  if (!value) return "-"
  const date = typeof value === "string" ? new Date(value) : value
  // An unparseable date would make `Intl` throw and take the whole list down.
  if (Number.isNaN(date.getTime())) return "-"

  return Date.now() - date.getTime() < DAY_MS
    ? formatTimeAgo(date)
    : absolute(date)
}

/**
 * The short stamp a notification list puts on the right of a row: "Just now",
 * "3m", "1h", "Yesterday", then the plain date.
 *
 * Deliberately shorter than `formatRelativeTime`. A notification row carries
 * its own heading and a second line of detail, and "3 minutes ago" beside them
 * takes a third of the row's width to say what "3m" says in two characters.
 * The exact moment still belongs in the row's `title`.
 */
export function formatShortTimeAgo(value: string | Date | null) {
  if (!value) return "-"
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return "-"

  const elapsed = Date.now() - date.getTime()
  if (elapsed < 60_000) return "Just now"
  if (elapsed < DAY_MS) return formatDuration(elapsed)

  const days = daysBetween(date, new Date())
  if (days === 1) return "Yesterday"
  return formatDate(date)
}

/**
 * Which heading a notification belongs under: "Today", "Yesterday" or
 * "Earlier".
 *
 * Whole days in the reader's own timezone, so a notice at 11pm and one at 1am
 * fall on the two sides of the line a person would draw themselves. Anything
 * dated ahead of this clock counts as today rather than inventing a fourth
 * heading for it.
 */
export function relativeDayGroup(value: string | Date | null): string {
  if (!value) return "Earlier"
  const date = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(date.getTime())) return "Earlier"

  const days = daysBetween(date, new Date())
  if (days <= 0) return "Today"
  if (days === 1) return "Yesterday"
  return "Earlier"
}
