import type { PublicTrackerCard, TrackerClock } from "@/lib/city-tracker/tracker-card"
import { trackerDateText } from "@/lib/city-tracker/tracker-date"
import {
  busiestNeighbourhoods,
  countNews,
  monthsWithNews,
  newsInMonth,
  newsInYear,
  newsOf,
  TRACKER_NEWS_KINDS,
  yearsWithNews,
  type TrackerCounts,
  type TrackerNews,
  type TrackerNewsKind,
} from "@/lib/city-tracker/tracker-numbers"
import { trackerCards } from "@/server/city-tracker/cards"
import { readTrackerHistory } from "@/server/city-tracker/history"
import { readTrackerSettings } from "@/server/city-tracker/settings"
import { trackerClock } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import type { PublicSite, VisitorSite } from "@/server/directory/public"
import { cachedPublicDirectoryRead } from "@/server/directory/public-cache"
import { siteNeighbourhoods } from "@/server/directory-people/people"

/**
 * A page for each month and each year, and the busiest neighbourhoods (task
 * city-tracker/01, Parts 41 to 43). They are made from the timelines, so a
 * month never changes when a place moves on.
 */

type Turning = { before: string | null; after: string | null }

function turning(all: string[], current: string): Turning {
  const at = all.indexOf(current)
  return { before: all[at - 1] ?? null, after: all[at + 1] ?? null }
}

/** How many places the news is about, each once. It decides whether search engines are sent to the page. */
export const placesInNews = (news: readonly TrackerNews[]) => new Set(news.map((each) => each.placeId)).size

const pageOf = (site: VisitorSite) => ({ name: site.name, url: site.url })

export type PublicTrackerMonth = Turning & {
  site: PublicSite
  clock: TrackerClock
  /** "2026-12". */
  month: string
  counts: TrackerCounts
  placeTotal: number
  groups: { what: TrackerNewsKind; places: PublicTrackerCard[] }[]
  /** They were never open, so they are named on a line of their own and drawn as no card. */
  cancelled: { name: string; slug: string }[]
}

/** One month, or null for a month still to come and for one with nothing in it. */
export async function readTrackerMonth(
  site: VisitorSite,
  month: string,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerMonth | null> {
  const clock = await trackerClock(site.id, database, at)
  const history = await readTrackerHistory(site.id, clock.today, database)
  const months = monthsWithNews(history.news, clock.today)
  if (!months.includes(month)) return null
  const news = newsInMonth(history.news, month)
  const found = await cachedPublicDirectoryRead(site.id, "tracker-month", { month, today: clock.today }, async () => {
    const ids = [...new Set(news.map((each) => each.placeId))]
    const card = new Map((await trackerCards(site.id, ids, clock, database)).map((each) => [each.id, each]))
    const places = (what: TrackerNewsKind) => newsOf(news, what).flatMap((each) => card.get(each.placeId) ?? [])
    return {
      groups: TRACKER_NEWS_KINDS.filter((what) => what !== "cancelled")
        .map((what) => ({ what, places: places(what) }))
        .filter((group) => group.places.length),
      cancelled: places("cancelled").map(({ name, slug }) => ({ name, slug })),
    }
  })
  return { site: pageOf(site), clock, month, counts: countNews(news), placeTotal: placesInNews(news), ...turning(months, month), ...found }
}

/** One line of a year: what happened, to which place, and when. */
export type TrackerYearRow = { what: TrackerNewsKind; name: string; slug: string; about: string; when: string }

export type PublicTrackerYear = Turning & {
  site: PublicSite
  /** The city from Settings, or the site's own name. */
  cityName: string
  year: string
  soFar: boolean
  counts: TrackerCounts
  placeTotal: number
  /** Newest month first. */
  months: { month: string; rows: TrackerYearRow[] }[]
  /** What names only a season or the year. */
  sometime: TrackerYearRow[]
}

export async function readTrackerYear(
  site: VisitorSite,
  year: string,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerYear | null> {
  const clock = await trackerClock(site.id, database, at)
  const history = await readTrackerHistory(site.id, clock.today, database)
  const years = yearsWithNews(history.news, clock.today)
  if (!years.includes(year)) return null
  const news = newsInYear(history.news, year)
  const found = await cachedPublicDirectoryRead(site.id, "tracker-year", { year, today: clock.today, name: site.name }, async () => {
    const ids = [...new Set(news.map((each) => each.placeId))]
    const [cards, { cityName }] = await Promise.all([trackerCards(site.id, ids, clock, database), readTrackerSettings(site.id, database)])
    const card = new Map(cards.map((each) => [each.id, each]))
    const rows = (some: TrackerNews[]): TrackerYearRow[] =>
      TRACKER_NEWS_KINDS.flatMap((what) =>
        newsOf(some, what).flatMap(({ placeId, date }) => {
          const place = card.get(placeId)
          if (!place) return []
          const about = [place.kind?.name, place.neighbourhood].filter(Boolean).join(", ")
          return [{ what, name: place.name, slug: place.slug, about, when: trackerDateText(date) }]
        })
      )
    return {
      cityName: cityName || site.name,
      months: monthsWithNews(news, clock.today)
        .reverse()
        .map((month) => ({ month, rows: rows(newsInMonth(news, month)) })),
      sometime: rows(news.filter(({ date }) => date.exact === "season" || date.exact === "year")),
    }
  })
  return {
    site: pageOf(site),
    year,
    soFar: year === clock.today.slice(0, 4),
    counts: countNews(news),
    placeTotal: placesInNews(news),
    ...turning(years, year),
    ...found,
  }
}

export type PublicTrackerNeighbourhoods = {
  site: PublicSite
  rows: { name: string; slug: string; opened: number; closed: number; beingBuilt: number }[]
}

/** The busiest neighbourhoods, or null for a site that has no neighbourhoods. */
export async function readTrackerNeighbourhoods(
  site: VisitorSite,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicTrackerNeighbourhoods | null> {
  const [{ today }, areas] = await Promise.all([trackerClock(site.id, database, at), siteNeighbourhoods(site.id, database)])
  if (!areas.length) return null
  const byId = new Map(areas.map((area) => [area.id, area]))
  const rows = busiestNeighbourhoods(await readTrackerHistory(site.id, today, database), today)
  return {
    site: pageOf(site),
    rows: rows.flatMap(({ id, ...numbers }) => {
      const area = byId.get(id)
      return area ? [{ name: area.name, slug: area.slug, ...numbers }] : []
    }),
  }
}
