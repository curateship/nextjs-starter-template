import { DASHBOARD_SETTINGS, type DashboardSetting } from "@/lib/directory/setting-names"
import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"

/**
 * What the Newsletters dashboard's address holds (task newsletters/01, Part 4), so
 * a reload, Back or a pasted link opens the same row, tab and record. Newsletters
 * is the row with no `section`, and its first tab the one with no `tab`.
 */

export const NEWSLETTER_SECTIONS = ["overview", "newsletters", "subscribers"] as const
export type NewsletterSection = (typeof NEWSLETTER_SECTIONS)[number]

/** A row the Dashboards block can hide or move: every one but Overview. */
export type NewsletterListSection = Exclude<NewsletterSection, "overview">
export const NEWSLETTER_LIST_SECTIONS: readonly NewsletterListSection[] = ["newsletters", "subscribers"]

export const NEWSLETTER_SECTION_LABELS: Record<NewsletterSection, string> = {
  overview: "Overview",
  newsletters: "Newsletters",
  subscribers: "Subscribers",
}

/** The Newsletters row's tabs, in its header (Tyler, 30 Dec 2026: "needs you and templates should be tabs here"). */
export const NEWSLETTER_TABS = ["newsletters", "needs", "templates"] as const
export type NewsletterTab = (typeof NEWSLETTER_TABS)[number]
export const NEWSLETTER_TAB_LABELS: Record<NewsletterTab, string> = { newsletters: "Newsletters", needs: "Needs you", templates: "Templates" }

export const NEWSLETTER_VIEWS = ["all", "drafts", "scheduled", "sent", "skipped"] as const
export type NewsletterView = (typeof NEWSLETTER_VIEWS)[number]
export const NEWSLETTER_VIEW_LABELS: Record<NewsletterView, string> = { all: "All", drafts: "Drafts", scheduled: "Scheduled", sent: "Sent", skipped: "Skipped" }

export const NEWSLETTER_SORT_COLUMNS = ["subject", "status", "template", "written", "progress"] as const
export type NewsletterSortColumn = (typeof NEWSLETTER_SORT_COLUMNS)[number]
export const SUBSCRIBER_SORT_COLUMNS = ["email", "name", "status", "from", "joined"] as const
export type SubscriberSortColumn = (typeof SUBSCRIBER_SORT_COLUMNS)[number]
export const TEMPLATE_SORT_COLUMNS = ["name", "blocks", "used"] as const
export type TemplateSortColumn = (typeof TEMPLATE_SORT_COLUMNS)[number]

export type NewsletterSearch = {
  /** The row of the left ⋮ an address opens (`lib/directory/setting-names.ts`), then leaves it. */
  setting?: DashboardSetting<"newsletters">
  section?: Exclude<NewsletterSection, "newsletters">
  tab?: Exclude<NewsletterTab, "newsletters">
  view?: Exclude<NewsletterView, "all">
  /** The record open on the right. */
  open?: string
  /** The block of the open email to go to: a line of Needs you names one. */
  at?: string
  q?: string
  sort?: NewsletterSortColumn | SubscriberSortColumn | TemplateSortColumn
  direction?: "asc" | "desc"
  page?: number
  size?: number
}

/** What each row keeps between visits (`useDashboard`). */
export const NEWSLETTER_FILTERS = ["tab", "view", "sort", "direction", "size"] as const satisfies readonly (keyof NewsletterSearch)[]

const ID = /^[A-Za-z0-9-]{1,36}$/
/** A block's id is its kind and a random id, so it is longer than a record's. */
const BLOCK_ID = /^[A-Za-z0-9-]{1,100}$/

/** The address read safely: anything unknown falls back to the default. */
export function readNewsletterSearch(search: Record<string, unknown>): NewsletterSearch {
  const section = readOneOf(search.section, NEWSLETTER_SECTIONS)
  const tab = readOneOf(search.tab, NEWSLETTER_TABS)
  const view = readOneOf(search.view, NEWSLETTER_VIEWS)
  const open = readOpenSearch(search).open
  const out: NewsletterSearch = {
    setting: readOneOf(search.setting, DASHBOARD_SETTINGS.newsletters),
    section: section === "newsletters" ? undefined : section,
    tab: tab === "newsletters" ? undefined : tab,
    view: view === "all" ? undefined : view,
    open: open && ID.test(open) ? open : undefined,
    at: typeof search.at === "string" && BLOCK_ID.test(search.at) ? search.at : undefined,
    q: readSearchText(search.q),
    sort: readOneOf(search.sort, section === "subscribers" ? SUBSCRIBER_SORT_COLUMNS : tab === "templates" ? TEMPLATE_SORT_COLUMNS : NEWSLETTER_SORT_COLUMNS),
    direction: readDirection(search.direction),
    page: readPage(search.page),
    size: readOneOf(String(search.size), DASHBOARD_ROWS_PER_PAGE_OPTIONS.map(String)) ? Number(search.size) : undefined,
  }
  // A key with nothing in it would still be written into the address.
  return Object.fromEntries(Object.entries(out).filter(([, value]) => value !== undefined && value !== "")) as NewsletterSearch
}

/** The address with an unknown row name taken out, or null when the row name in it is real. */
export function withoutUnknownNewsletterSection(search: Record<string, unknown>): NewsletterSearch | null {
  if (search.section === undefined || readOneOf(search.section, NEWSLETTER_SECTIONS)) return null
  return readNewsletterSearch(search)
}

export const newsletterSectionOf = (search: NewsletterSearch): NewsletterSection => search.section ?? "newsletters"

/** The address for a row picked on the left, or a tab in the header: a fresh start there. */
export const newsletterSectionSearch = (section: NewsletterSection): NewsletterSearch => (section === "newsletters" ? {} : { section })
export const newsletterTabSearch = (tab: NewsletterTab): NewsletterSearch => (tab === "newsletters" ? {} : { tab })

/** What the browser tab calls the list showing: a tab of the Newsletters row by its own name. */
export function newsletterListLabel(search: NewsletterSearch) {
  const section = newsletterSectionOf(search)
  return section === "newsletters" ? NEWSLETTER_TAB_LABELS[search.tab ?? "newsletters"] : NEWSLETTER_SECTION_LABELS[section]
}
