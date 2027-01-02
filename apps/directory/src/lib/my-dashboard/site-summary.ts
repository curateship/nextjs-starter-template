import type { MonthCount } from "./desk"

/**
 * The admin's one page (task directory/52, Ask C). Browser-safe: the server
 * counts and the page draws, from one shape.
 */

/** Every admin dashboard, in the order of the admin's own left menu, with the address of its Needs you tab. */
export const SITE_DASHBOARDS = {
  listings: { label: "Listings", to: "/admin/listings", needs: { section: "needs" } },
  events: { label: "Events", to: "/admin/events", needs: { section: "needs" } },
  jobs: { label: "Jobs", to: "/admin/jobs", needs: { tab: "waiting" } },
  posts: { label: "Posts", to: "/admin/posts", needs: { tab: "needs-you" } },
  realEstate: { label: "Real estate", to: "/admin/real-estate", needs: { tab: "waiting" } },
  people: { label: "People", to: "/admin/people", needs: { tab: "needs" } },
  cityTracker: { label: "City tracker", to: "/admin/city-tracker", needs: { tab: "needs" } },
  newsletters: { label: "Newsletters", to: "/admin/newsletters", needs: { tab: "needs" } },
} as const
export type SiteDashboard = keyof typeof SITE_DASHBOARDS
export const SITE_DASHBOARD_NAMES = Object.keys(SITE_DASHBOARDS) as SiteDashboard[]

export const SITE_NUMBER_LABELS = {
  views: "Page views",
  members: "New members",
  signUps: "Event sign-ups",
  codes: "Deal codes claimed",
  applications: "Job applications",
  enquiries: "Property enquiries",
  subscribers: "Newsletter sign-ups",
  messages: "Messages to owners",
} as const
export type SiteNumber = keyof typeof SITE_NUMBER_LABELS

export type SiteSummary = {
  /** The site the admin has open, which may not be the one at this address. */
  siteName: string
  /** How many things wait on each dashboard, the same number its own Needs you tab shows. */
  needs: Record<SiteDashboard, number>
  numbers: Record<SiteNumber, MonthCount>
}

/** "In 30 days, up from 12", on the owner's numbers and the admin's. */
export function againstBefore({ now, before }: MonthCount): string {
  if (now === before) return now ? "In 30 days, the same as the 30 before" : "None in the last 60 days"
  return `In 30 days, ${now > before ? "up" : "down"} from ${before.toLocaleString()}`
}
