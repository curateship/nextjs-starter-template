/**
 * The phone's own clock, for what Date does at an hour of a day: the draft
 * that confirms a date at 9:00, Later until 7:00, a pause that ends at
 * midnight. A day is written "2099-01-05", so two days compare as words. A
 * time zone the server does not know counts as UTC, so one odd phone never
 * stops a pass.
 */

/** The calendar day a moment falls on in a time zone, as "2099-01-05". */
export function phoneDay(timeZone: string, at: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(at)
  } catch {
    return at.toISOString().slice(0, 10)
  }
}

/** The day this many days after another, before it when negative. */
export function dayAfter(day: string, days = 1): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

/** The day of the week of a day, Sunday as 0. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay()
}

/** How far a time zone's clock is ahead of UTC at a moment, in milliseconds. */
function aheadOfUtc(timeZone: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || "UTC",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(at)
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0)
    return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour") % 24, part("minute"), part("second")) - Math.floor(at.getTime() / 1000) * 1000
  } catch {
    return 0
  }
}

/**
 * The moment the clock in a time zone reads this hour on this day. Asked for
 * twice, because the clocks may change between the first guess and the answer.
 */
export function phoneMoment(timeZone: string, day: string, hour: number): Date {
  const wanted = Date.parse(`${day}T00:00:00Z`) + hour * 3_600_000
  const guess = wanted - aheadOfUtc(timeZone, new Date(wanted))
  return new Date(wanted - aheadOfUtc(timeZone, new Date(guess)))
}

/**
 * An hour of the phone's clock in words, "7:00 PM", the one way Date writes a
 * time. Midnight is 12:00 AM and noon 12:00 PM. Hours are kept as whole
 * numbers from 0 to 23.
 */
export function hourWords(hour: number, minutes = 0): string {
  return `${hour % 12 || 12}:${String(minutes).padStart(2, "0")} ${hour % 24 < 12 ? "AM" : "PM"}`
}

/** "Mon 5 Jan" for a day such as "2099-01-05". */
export function dayWords(day: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(",", "")
}
