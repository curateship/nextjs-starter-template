import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { DEFAULT_TRACKER_WIDGETS, TRACKER_SECTIONS_NODE, TRACKER_WIDGET_OFFER } from "@/lib/city-tracker/tracker-dashboard-page"
import { TRACKER_LIST_SECTIONS } from "@/lib/city-tracker/tracker-dashboard-search"
import { DEFAULT_PEOPLE_WIDGETS, PEOPLE_SECTIONS_NODE, PEOPLE_WIDGET_OFFER } from "@/lib/directory-people/people-dashboard-page"
import { ALL_PEOPLE_TABS, PEOPLE_LIST_SECTIONS } from "@/lib/directory-people/people-dashboard-search"
import { DEFAULT_LISTINGS_WIDGETS, LISTINGS_SECTIONS_NODE, LISTINGS_WIDGET_OFFER } from "@/lib/directory/listings-dashboard-page"
import { LISTINGS_LIST_SECTIONS, LISTINGS_TABS } from "@/lib/directory/listings-dashboard-search"
import { DEFAULT_EVENTS_WIDGETS, EVENTS_SECTIONS_NODE, EVENTS_WIDGET_OFFER } from "@/lib/events/events-dashboard-page"
import { EVENTS_LIST_SECTIONS, EVENTS_TABS } from "@/lib/events/events-dashboard-search"
import { DEFAULT_JOBS_WIDGETS, JOBS_SECTIONS_NODE, JOBS_WIDGET_OFFER } from "@/lib/jobs/jobs-dashboard-page"
import { JOBS_LIST_SECTIONS } from "@/lib/jobs/jobs-dashboard-search"
import { DEFAULT_NEWSLETTER_WIDGETS, NEWSLETTER_SECTIONS_NODE, NEWSLETTER_WIDGET_OFFER } from "@/lib/newsletters/dashboard-page"
import { NEWSLETTER_LIST_SECTIONS, NEWSLETTER_TABS } from "@/lib/newsletters/dashboard-search"
import { DEFAULT_POSTS_WIDGETS, POSTS_SECTIONS_NODE, POSTS_WIDGET_OFFER } from "@/lib/posts/posts-dashboard-page"
import { POSTS_LIST_SECTIONS } from "@/lib/posts/posts-dashboard-search"
import { DEFAULT_REAL_ESTATE_WIDGETS, REAL_ESTATE_SECTIONS_NODE, REAL_ESTATE_WIDGET_OFFER } from "@/lib/real-estate/real-estate-dashboard-page"
import { REAL_ESTATE_LIST_SECTIONS, REAL_ESTATE_LIST_TABS } from "@/lib/real-estate/real-estate-dashboard-search"

/** What one content dashboard's left page and Overview may hold. */
type DashboardSetup = {
  /** The Dashboards block, always on the page. The editor and the server drop any block that isn't listed. */
  node: string
  /** The rows that can be hidden and dragged. Overview is never one. */
  rows: readonly string[]
  /** The main list's tabs, where its header has a ⋮ that drags them. */
  tabs?: readonly string[]
  widgets: WidgetOffer
  /** The Overview a site starts with. */
  starts: WidgetLayout
}

/**
 * Directory's eight content dashboards. Each keeps the same things for a site:
 * the left page with its cover and lock, the rows and tabs as arranged, and
 * Overview's layout. One set of functions reads and saves them all
 * (`server/directory/dashboard-pages.ts`).
 */
const DASHBOARDS = {
  listings: { node: LISTINGS_SECTIONS_NODE, rows: LISTINGS_LIST_SECTIONS, tabs: LISTINGS_TABS, widgets: LISTINGS_WIDGET_OFFER, starts: DEFAULT_LISTINGS_WIDGETS },
  events: { node: EVENTS_SECTIONS_NODE, rows: EVENTS_LIST_SECTIONS, tabs: EVENTS_TABS, widgets: EVENTS_WIDGET_OFFER, starts: DEFAULT_EVENTS_WIDGETS },
  jobs: { node: JOBS_SECTIONS_NODE, rows: JOBS_LIST_SECTIONS, widgets: JOBS_WIDGET_OFFER, starts: DEFAULT_JOBS_WIDGETS },
  posts: { node: POSTS_SECTIONS_NODE, rows: POSTS_LIST_SECTIONS, widgets: POSTS_WIDGET_OFFER, starts: DEFAULT_POSTS_WIDGETS },
  "real-estate": { node: REAL_ESTATE_SECTIONS_NODE, rows: REAL_ESTATE_LIST_SECTIONS, tabs: REAL_ESTATE_LIST_TABS, widgets: REAL_ESTATE_WIDGET_OFFER, starts: DEFAULT_REAL_ESTATE_WIDGETS },
  people: { node: PEOPLE_SECTIONS_NODE, rows: PEOPLE_LIST_SECTIONS, tabs: ALL_PEOPLE_TABS, widgets: PEOPLE_WIDGET_OFFER, starts: DEFAULT_PEOPLE_WIDGETS },
  "city-tracker": { node: TRACKER_SECTIONS_NODE, rows: TRACKER_LIST_SECTIONS, widgets: TRACKER_WIDGET_OFFER, starts: DEFAULT_TRACKER_WIDGETS },
  newsletters: { node: NEWSLETTER_SECTIONS_NODE, rows: NEWSLETTER_LIST_SECTIONS, tabs: NEWSLETTER_TABS, widgets: NEWSLETTER_WIDGET_OFFER, starts: DEFAULT_NEWSLETTER_WIDGETS },
} satisfies Record<string, DashboardSetup>

export type DashboardName = keyof typeof DASHBOARDS
export const DASHBOARD_NAMES = Object.keys(DASHBOARDS) as [DashboardName, ...DashboardName[]]
export const dashboardSetup = (name: DashboardName): DashboardSetup => DASHBOARDS[name]

/** The rows left out of the Dashboards block, their dragged order, and the header's tabs in theirs. */
export type DashboardSections = { hidden: string[]; order: string[]; tabs: string[] }

/** What a refused save of a left page says. */
export const DASHBOARD_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const
