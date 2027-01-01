import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadNewsletterNeeds, type NewsletterNeed } from "@/lib/api/newsletters/dashboard"
import { loadNewsletters, type NewslettersPage } from "@/lib/api/newsletters/newsletters"
import { loadSubscribers, type SubscribersPage } from "@/lib/api/newsletters/subscribers"
import { loadNewsletterTemplates, type NewsletterTemplateRow } from "@/lib/api/newsletters/templates"
import { DEFAULT_DASHBOARD_ROWS_PER_PAGE } from "@/lib/custom-shell"
import {
  newsletterSectionOf,
  NEWSLETTER_SORT_COLUMNS,
  SUBSCRIBER_SORT_COLUMNS,
  TEMPLATE_SORT_COLUMNS,
  type NewsletterSearch,
  type TemplateSortColumn,
} from "@/lib/newsletters/dashboard-search"
import { readOneOf } from "@/lib/nav/list-search"

/** What the route reads for the part of the Newsletters dashboard showing. Each reads only its own records. */
export type NewsletterLoaded =
  | { section: "overview" }
  | { section: "newsletters"; tab: "newsletters"; page: NewslettersPage }
  | { section: "newsletters"; tab: "needs"; needs: NewsletterNeed[] }
  | { section: "newsletters"; tab: "templates"; templates: NewsletterTemplateRow[] }
  | { section: "subscribers"; page: SubscribersPage }

/** What every part of the dashboard is handed by the frame. */
export type NewsletterSectionProps<Data> = {
  data: Data
  search: NewsletterSearch
  frame: CrmFrame
  /** The signed-in address, which Send a test starts on. */
  myAddress: string
  /** Something changed: the counts on the left and the list are read again. */
  onChanged: () => Promise<unknown>
}

/** The order the list is in when the address says nothing. */
export const newsletterSort = (search: NewsletterSearch) => {
  const sort = readOneOf(search.sort, NEWSLETTER_SORT_COLUMNS) ?? "written"
  return { sort, direction: search.direction ?? newsletterSortDirection(sort) }
}
export const newsletterSortDirection = (sort: (typeof NEWSLETTER_SORT_COLUMNS)[number]) => (sort === "written" ? "desc" : "asc")

export const subscriberSort = (search: NewsletterSearch) => {
  const sort = readOneOf(search.sort, SUBSCRIBER_SORT_COLUMNS) ?? "joined"
  return { sort, direction: search.direction ?? subscriberSortDirection(sort) }
}
export const subscriberSortDirection = (sort: (typeof SUBSCRIBER_SORT_COLUMNS)[number]) => (sort === "joined" ? "desc" : "asc")

/** The main template first, then by name, until a heading is clicked. */
export const templateSort = (search: NewsletterSearch) => {
  const sort = readOneOf(search.sort, TEMPLATE_SORT_COLUMNS) ?? "name"
  return { sort, direction: search.direction ?? templateSortDirection(sort) }
}
export const templateSortDirection = (sort: TemplateSortColumn) => (sort === "name" ? "asc" : "desc")

export const pageOf = (search: NewsletterSearch) => ({ page: search.page ?? 1, size: search.size ?? DEFAULT_DASHBOARD_ROWS_PER_PAGE })

export async function loadNewsletterSection(search: NewsletterSearch): Promise<NewsletterLoaded> {
  const section = newsletterSectionOf(search)
  if (section === "overview") return { section }
  if (section === "subscribers") return { section, page: await loadSubscribers({ words: search.q, ...subscriberSort(search), ...pageOf(search) }) }
  const tab = search.tab ?? "newsletters"
  switch (tab) {
    case "needs":
      return { section, tab, needs: await loadNewsletterNeeds() }
    case "templates":
      return { section, tab, templates: await loadNewsletterTemplates() }
    case "newsletters":
      return { section, tab, page: await loadNewsletters({ view: search.view ?? "all", words: search.q, ...newsletterSort(search), ...pageOf(search) }) }
  }
}
