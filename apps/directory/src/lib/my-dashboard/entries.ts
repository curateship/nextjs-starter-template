/**
 * The entries of the two front dashboards' left lists, and where each one is
 * (task directory/52). Browser-safe: the routes, the lists and the old
 * addresses all read it, so an entry is named and placed once.
 */

export const MEMBER_ENTRIES = ["overview", "saved", "enquiries", "applications", "codes", "events", "sent", "help", "profile"] as const
export type MemberEntry = (typeof MEMBER_ENTRIES)[number]

export const MEMBER_ENTRY_LABELS: Record<MemberEntry, string> = {
  overview: "Overview",
  saved: "Saved",
  enquiries: "Enquiries",
  applications: "Applications",
  codes: "Deal codes",
  events: "Event sign-ups",
  sent: "Sent in",
  help: "Help",
  profile: "Profile",
}

export const MEMBER_ENTRY_PATHS = {
  overview: "/my",
  saved: "/my/saved",
  enquiries: "/my/enquiries",
  applications: "/my/applications",
  codes: "/my/codes",
  events: "/my/events",
  sent: "/my/sent",
  help: "/my/help",
  profile: "/my/profile",
} as const satisfies Record<MemberEntry, string>

export const BUSINESS_ENTRIES = ["overview", "listing", "deals", "events", "jobs", "properties", "people", "messages", "promote", "help"] as const
export type BusinessEntry = (typeof BUSINESS_ENTRIES)[number]

export const BUSINESS_ENTRY_LABELS: Record<BusinessEntry, string> = {
  overview: "Overview",
  listing: "Listing",
  deals: "Deals",
  events: "Events",
  jobs: "Jobs",
  properties: "Properties",
  people: "People",
  messages: "Messages",
  promote: "Promote",
  help: "Help",
}

export const BUSINESS_ENTRY_PATHS = {
  overview: "/my/business",
  listing: "/my/business/listing",
  deals: "/my/business/deals",
  events: "/my/business/events",
  jobs: "/my/business/jobs",
  properties: "/my/business/properties",
  people: "/my/business/people",
  messages: "/my/business/messages",
  promote: "/my/business/promote",
  help: "/my/business/help",
} as const satisfies Record<BusinessEntry, string>

/** What the business dashboard's address can carry. */
export type BusinessSearch = {
  /** The listing picked at the top, or `ALL_LISTINGS`. */
  listing?: string
  /** The deal, event, job or property whose window opens with the page. Needs you links to it. */
  fix?: string
  featured_session?: string
  featured_checkout?: "cancelled"
  /** The job whose applicants are open. The email about an application links to it. */
  applicants?: string
  /** The property whose enquiries, viewings or rental applications are open. Their emails link to each. */
  enquiries?: string
  viewings?: string
  applications?: string
}

/** The picker's All listings, where a listing's id would be. */
export const ALL_LISTINGS = "all"

const readId = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9-]{1,36}$/.test(value) ? value : undefined)

/** Every value is checked against its own shape, so a hand-edited address can only fall back to nothing. */
export function readBusinessSearch(search: Record<string, unknown>): BusinessSearch {
  const read: BusinessSearch = {
    listing: readId(search.listing),
    fix: readId(search.fix),
    featured_session:
      typeof search.featured_session === "string" && /^cs_(?:test_|live_)?[A-Za-z0-9]+$/.test(search.featured_session)
        ? search.featured_session
        : undefined,
    featured_checkout: search.featured_checkout === "cancelled" ? "cancelled" : undefined,
    applicants: readId(search.applicants),
    enquiries: readId(search.enquiries),
    viewings: readId(search.viewings),
    applications: readId(search.applications),
  }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined)) as BusinessSearch
}

/** The entry an old My listings address belongs to now, by what it carried. */
export function entryForOldSearch(search: BusinessSearch): BusinessEntry {
  if (search.applicants) return "jobs"
  if (search.enquiries || search.viewings || search.applications) return "properties"
  if (search.featured_session || search.featured_checkout) return "promote"
  return "overview"
}

/** The `?account=` a link may carry. It opens Profile at that part, whichever page it was on. */
export const PROFILE_PARTS = ["profile", "billing", "security"] as const
export type ProfilePart = (typeof PROFILE_PARTS)[number]
export const isProfilePart = (value: unknown): value is ProfilePart => PROFILE_PARTS.includes(value as ProfilePart)

/** The page an admin writes in Admin, Pages that both dashboards show as Help (task directory/52, Part 38). */
export const HELP_PAGE_PATH = "/help"

export const SITE_SUMMARY_PATH = "/my/site"

/** What the account menu shows some people and not others. */
export type AccountMenu = { ownsBusiness: boolean; runsSite: boolean }

/** The account menu on every public page. An owner's has both dashboards, so each says whose it is. */
export function accountLinks({ ownsBusiness, runsSite }: AccountMenu) {
  return [
    ...(ownsBusiness ? [{ label: "My business", href: "/my/business", icon: "store" }] : []),
    { label: ownsBusiness ? "My account" : "Dashboard", href: "/my", icon: "layout-dashboard" },
    { label: "Saved", href: MEMBER_ENTRY_PATHS.saved, icon: "bookmark" },
    { label: "Profile", href: MEMBER_ENTRY_PATHS.profile, icon: "circle-user-round" },
    // Last, so it is beside the shell's own Admin link.
    ...(runsSite ? [{ label: "Site dashboard", href: SITE_SUMMARY_PATH, icon: "gauge" }] : []),
  ]
}
