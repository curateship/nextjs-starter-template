/**
 * When a post is featured (task posts/01, Parts 32 and 33). Featured is on or
 * off, and while it is on it lasts one of three ways: with no end, as every
 * post was before; through one last day; or between two days every year.
 */

/** "05-01": a day of every year. */
export type YearDay = string

const YEAR_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const LONGEST: Record<string, number> = { "02": 29, "04": 30, "06": 30, "09": 30, "11": 30 }

export function isYearDay(value: unknown): value is YearDay {
  if (typeof value !== "string" || !YEAR_DAY.test(value)) return false
  const [month = "", day = ""] = value.split("-")
  return Number(day) <= (LONGEST[month] ?? 31)
}

export type FeaturedDates = {
  featured: boolean
  /** The last day, "2027-01-31", in the site's time zone. */
  featuredUntil: string | null
  featuredFromDay: YearDay | null
  featuredToDay: YearDay | null
}

/** Whether a day of the year falls between two others, which may run over New Year. */
export function isInSeason(day: YearDay, from: YearDay, to: YearDay): boolean {
  return from <= to ? day >= from && day <= to : day >= from || day <= to
}

/** Whether it is featured on this day of the site's. `featuredOnDay` in `server/posts/cards.ts` is the same rule for the database. */
export function isFeaturedOn(dates: FeaturedDates, today: string): boolean {
  if (!dates.featured) return false
  if (dates.featuredFromDay && dates.featuredToDay) {
    return isInSeason(today.slice(5), dates.featuredFromDay, dates.featuredToDay)
  }
  return dates.featuredUntil === null || dates.featuredUntil >= today
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

/** "May 1". */
export function yearDayText(day: YearDay): string {
  return `${MONTHS[Number(day.slice(0, 2)) - 1]} ${Number(day.slice(3))}`
}

/** "Featured until Jan 31", or null for a post that is not featured. */
export function featuredText(dates: FeaturedDates, today: string): string | null {
  if (!dates.featured) return null
  if (dates.featuredFromDay && dates.featuredToDay) {
    return `Featured ${yearDayText(dates.featuredFromDay)} to ${yearDayText(dates.featuredToDay)} every year`
  }
  if (dates.featuredUntil === null) return "Featured"
  const day = yearDayText(dates.featuredUntil.slice(5))
  const year = dates.featuredUntil.slice(0, 4)
  const when = year === today.slice(0, 4) ? day : `${day}, ${year}`
  return dates.featuredUntil >= today ? `Featured until ${when}` : `Was featured until ${when}`
}
