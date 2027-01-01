import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { SPOT_FILTERS, SPOT_SORTS, type SpotFilter, type SpotSort } from "@/lib/directory/featured-spots"
import { type ListingViewRange, readListingViewRange } from "@/lib/directory/listing-sort"
import { EVENT_SORT_COLUMNS, type EventSortColumn } from "@/lib/events/event-sort"
import { FESTIVAL_SORT_COLUMNS, FESTIVAL_STATUSES, type FestivalSortColumn, type FestivalStatus } from "@/lib/events/festivals"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the Events dashboard's address holds (task events/37, Part 1), so a
 * reload, Back or a pasted link opens the same row, the same tab and filters,
 * and the same open record. Events is the row with no `section`, so
 * `/admin/events` alone lands on it, and an old `?open=<id>` link still opens
 * that event.
 *
 * Featured events was a row until 31 Dec 2026. It opens from the ⋮ after the
 * tabs now, as Featured listings and Featured people do, and its address is
 * the same. Event submissions stays a page of its own.
 */

export const EVENTS_SECTIONS = ["overview", "events", "festivals", "signups", "featured", "fields"] as const
export type EventsSection = (typeof EVENTS_SECTIONS)[number]

/** A row the Dashboards block can hide or move: every one but Overview and what the tabs' ⋮ holds. */
export type EventsListSection = Exclude<EventsSection, "overview" | "featured">
export const EVENTS_LIST_SECTIONS: readonly EventsListSection[] = ["events", "festivals", "signups", "fields"]

export const EVENTS_SECTION_LABELS: Record<EventsSection, string> = {
  overview: "Overview",
  events: "Events",
  festivals: "Festivals",
  signups: "Sign-ups",
  featured: "Featured events",
  fields: "Custom fields",
}

/** The Events row's header tabs, Upcoming first, the one it opens on. */
export const EVENT_TABS = ["upcoming", "past", "draft"] as const
export type EventTab = (typeof EVENT_TABS)[number]
export const EVENT_TAB_LABELS: Record<EventTab, string> = { upcoming: "Upcoming", past: "Past", draft: "Draft" }

/** Every tab of the Events header, in the order a site starts with. The ones after `EVENT_TABS` are in its ⋮. */
export const EVENTS_TABS = [...EVENT_TABS, "featured"] as const
export type EventsTab = (typeof EVENTS_TABS)[number]

/** The Sign-ups row's filter: who is coming, who is waiting, or both. */
export const SIGN_UP_FILTERS = ["coming", "waiting", "all"] as const
export type SignUpFilter = (typeof SIGN_UP_FILTERS)[number]
export const SIGN_UP_FILTER_LABELS: Record<SignUpFilter, string> = {
  coming: "Coming",
  waiting: "Waiting for a seat",
  all: "Everyone",
}

/** The Sign-ups row's columns, and how each starts: the newest first, words A to Z. */
export const SIGN_UP_SORT_COLUMNS = ["person", "event", "status", "when"] as const
export type SignUpSortColumn = (typeof SIGN_UP_SORT_COLUMNS)[number]
export const signUpSortDirection = (column: SignUpSortColumn): "asc" | "desc" => (column === "when" ? "desc" : "asc")

export type EventsSearch = {
  section?: Exclude<EventsSection, "events">
  /** The record open on the right. */
  open?: string
  q?: string
  /** Events: Upcoming (the default), Past or Draft. */
  tab?: Exclude<EventTab, "upcoming">
  /** Events: one category, picked in Filter. */
  category?: string
  /** The column of the row showing: Festivals has its own. */
  sort?: EventSortColumn | FestivalSortColumn | SignUpSortColumn | SpotSort
  direction?: "asc" | "desc"
  /** Events: the range the Views column counts. */
  days?: Exclude<ListingViewRange, "all">
  /** Festivals: published or draft ones alone. */
  status?: FestivalStatus
  /** Sign-ups: coming (the default), waiting or everyone. */
  who?: Exclude<SignUpFilter, "coming">
  /** Featured events: running (the default) or every spot. */
  spots?: Exclude<SpotFilter, "running">
  page?: number
  size?: number
}

/** Where the dashboard was, in this browser: its row, filters and open record. */
export const EVENTS_PLACE_KEY = "directory-events-place"

/** What each row keeps between visits (`useDashboard`). */
export const EVENTS_FILTERS = ["tab", "category", "status", "who", "spots", "days", "sort", "direction", "size"] as const satisfies readonly (keyof EventsSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The address read safely: anything unknown falls back to the default. */
export function readEventsDashboardSearch(search: Record<string, unknown>): EventsSearch {
  const out: EventsSearch = {}
  const section = readOneOf(search.section, EVENTS_SECTIONS)
  if (section && section !== "events") out.section = section
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  const tab = readOneOf(search.tab, EVENT_TABS)
  if (tab && tab !== "upcoming") out.tab = tab
  if (typeof search.category === "string" && ID.test(search.category)) out.category = search.category
  const sort = readOneOf(
    search.sort,
    section === "festivals"
      ? FESTIVAL_SORT_COLUMNS
      : section === "signups"
        ? SIGN_UP_SORT_COLUMNS
        : section === "featured"
          ? SPOT_SORTS
          : EVENT_SORT_COLUMNS
  )
  if (sort) out.sort = sort
  const status = section === "festivals" ? readOneOf(search.status, FESTIVAL_STATUSES) : undefined
  if (status) out.status = status
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const days = readListingViewRange(search.days)
  if (days !== undefined && days !== "all") out.days = days
  const who = readOneOf(search.who, SIGN_UP_FILTERS)
  if (who && who !== "coming") out.who = who
  const spots = readOneOf(search.spots, SPOT_FILTERS)
  if (spots && spots !== "running") out.spots = spots
  const page = readPage(search.page)
  if (page) out.page = page
  if (readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String))) out.size = Number(search.size)
  return out
}

/**
 * The address with an unknown row name taken out, or null when every row name
 * in it is real. The Listings dashboard's `withoutUnknownSection` says why.
 */
export function withoutUnknownEventsSection(search: Record<string, unknown>): EventsSearch | null {
  if (search.section === undefined || readOneOf(search.section, EVENTS_SECTIONS)) return null
  return readEventsDashboardSearch(search)
}

export function eventsSectionOf(search: EventsSearch): EventsSection {
  return search.section ?? "events"
}

/** The address for a row picked in the Dashboards block: a fresh start in that row. */
export function eventsSectionSearch(section: EventsSection, keep: Partial<EventsSearch> = {}): EventsSearch {
  return { ...(section === "events" ? {} : { section }), ...keep }
}
