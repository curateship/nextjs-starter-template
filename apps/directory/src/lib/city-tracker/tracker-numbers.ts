import { hasPassed, lastDayOf, namesMonth, trackerDateText, yearBefore, type TrackerDate } from "@/lib/city-tracker/tracker-date"

/**
 * **Every number City tracker shows** (task city-tracker/01, Parts 34, 41, 42,
 * 43 and 53) is counted here, from the published places' timelines, so the
 * line under the heading, a month, a year and a neighbourhood never disagree.
 * Browser-safe.
 */

export const TRACKER_NEWS_KINDS = ["opened", "closed", "started", "cancelled"] as const
export type TrackerNewsKind = (typeof TRACKER_NEWS_KINDS)[number]

export const TRACKER_NEWS_LABELS: Record<TrackerNewsKind, string> = {
  opened: "Opened",
  closed: "Closed",
  started: "Started building",
  cancelled: "Cancelled",
}

/** One thing that happened to a place, by its timeline. A cancelled place is never one that closed. */
export type TrackerNews = { placeId: string; neighbourhoodId: string | null; what: TrackerNewsKind; date: TrackerDate }

/** Every published place's news, and how many places of each neighbourhood are being built today. */
export type TrackerHistory = {
  news: TrackerNews[]
  /** A place's neighbourhood, or null, for each place being built. "Being built" is Building and Finishing. */
  beingBuilt: (string | null)[]
}

export type TrackerCounts = Record<TrackerNewsKind, number>

/** The places behind a number, each once, newest first. */
export function newsOf(news: readonly TrackerNews[], what: TrackerNewsKind): TrackerNews[] {
  const seen = new Set<string>()
  return news
    .filter((each) => each.what === what)
    .sort((a, b) => lastDayOf(b.date).localeCompare(lastDayOf(a.date)) || b.date.start.localeCompare(a.date.start) || a.placeId.localeCompare(b.placeId))
    .filter((each) => !seen.has(each.placeId) && Boolean(seen.add(each.placeId)))
}

export function countNews(news: readonly TrackerNews[]): TrackerCounts {
  return Object.fromEntries(TRACKER_NEWS_KINDS.map((what) => [what, newsOf(news, what).length])) as TrackerCounts
}

/** Only what names this month or a day in it. "Fall 2026" is in no month (Part 41). */
export const newsInMonth = (news: readonly TrackerNews[], month: string) => news.filter((each) => namesMonth(each.date, month))

/** The months with something in them, oldest first, none of them still to come. */
export function monthsWithNews(news: readonly TrackerNews[], today: string): string[] {
  const months = news
    .filter(({ date }) => date.exact === "day" || date.exact === "month")
    .map(({ date }) => date.start.slice(0, 7))
  return [...new Set(months)].filter((month) => month <= today.slice(0, 7)).sort()
}

export const newsInYear = (news: readonly TrackerNews[], year: string) => news.filter(({ date }) => date.start.slice(0, 4) === year)

/** The years with something in them, oldest first. */
export const yearsWithNews = (news: readonly TrackerNews[], today: string): string[] =>
  [...new Set(news.map(({ date }) => date.start.slice(0, 4)))].filter((year) => year <= today.slice(0, 4)).sort()

/** "2026-11" for "2026-12". */
export function monthBefore(month: string): string {
  const at = new Date(`${month}-01T00:00:00Z`)
  at.setUTCMonth(at.getUTCMonth() - 1)
  return at.toISOString().slice(0, 7)
}

/** "December 2026". */
export const monthText = (month: string) => trackerDateText({ start: `${month}-01`, exact: "month" })

/** The line under the heading: this month, or last month until something opens or closes in this one (Part 34). */
export type TrackerMonthLine = { month: string; opened: number; closed: number; beingBuilt: number }

export function monthLine(history: TrackerHistory, today: string): TrackerMonthLine | null {
  const thisMonth = today.slice(0, 7)
  const of = (month: string) => {
    const { opened, closed } = countNews(newsInMonth(history.news, month))
    return { month, opened, closed }
  }
  const now = of(thisMonth)
  const before = of(monthBefore(thisMonth))
  const shown = now.opened + now.closed ? now : before.opened + before.closed ? before : null
  const beingBuilt = history.beingBuilt.length
  if (!shown && !beingBuilt) return null
  return { ...(shown ?? now), beingBuilt }
}

/** The busiest neighbourhoods are worth a link once this many have something (Part 43). */
export const NEIGHBOURHOODS_FROM = 3

export type NeighbourhoodNumbers = { id: string; opened: number; closed: number; beingBuilt: number }

/** Each neighbourhood with something over the last 12 months or being built today, busiest first (Part 43). */
export function busiestNeighbourhoods(history: TrackerHistory, today: string): NeighbourhoodNumbers[] {
  const since = yearBefore(today)
  const recent = history.news.filter(({ date }) => !hasPassed(date, since) && date.start <= today)
  const ids = new Set([...recent.map((each) => each.neighbourhoodId), ...history.beingBuilt])
  return [...ids]
    .filter((id): id is string => id !== null)
    .map((id) => {
      const { opened, closed } = countNews(recent.filter((each) => each.neighbourhoodId === id))
      return { id, opened, closed, beingBuilt: history.beingBuilt.filter((each) => each === id).length }
    })
    .filter((row) => row.opened + row.closed + row.beingBuilt > 0)
    .sort((a, b) => b.opened + b.closed + b.beingBuilt - (a.opened + a.closed + a.beingBuilt) || b.opened - a.opened)
}

export type NumberPart = { what: TrackerNewsKind; count: number; text: string }

/** "12 opened", "5 closed", with a part that is zero left out. */
export function numberParts(counts: TrackerCounts): NumberPart[] {
  return TRACKER_NEWS_KINDS.filter((what) => counts[what]).map((what) => ({
    what,
    count: counts[what],
    text: `${counts[what].toLocaleString("en-US")} ${what === "started" ? "started building" : what}`,
  }))
}
