import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadCategories, type Category } from "@/lib/api/directory/categories"
import { type CustomSection, loadCustomSectionRows, loadCustomSections, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { spotsAsked } from "@/lib/api/directory/featured-spots-input"
import { loadEventsPage, type EventsPage } from "@/lib/api/events/events"
import { loadFeaturedEventsPage, loadSignUpsPage } from "@/lib/api/events/events-dashboard"
import { loadEventSubmissionsPage, type EventSubmissionsPage } from "@/lib/api/events/submissions"
import { type FestivalChoice, loadFestivalChoices, loadFestivalsPage, type FestivalsPage } from "@/lib/api/events/festivals"
import { requestSortOf } from "@/lib/directory/request-sort"
import { EVENT_SORT_COLUMNS } from "@/lib/events/event-sort"
import { eventsSectionOf, SUGGESTION_STATUSES, SIGN_UP_SORT_COLUMNS, type EventsSearch } from "@/lib/events/events-dashboard-search"
import { FESTIVAL_SORT_COLUMNS, FESTIVAL_STATUSES } from "@/lib/events/festivals"
import { readOneOf } from "@/lib/nav/list-search"

/**
 * What the route reads for the Events dashboard's row showing. Each row reads
 * only its own records, and every row that opens an event brings the category
 * tree, because the event record on the right files it under categories.
 */
export type EventsLoaded =
  | { section: "overview" }
  | { section: "events"; page: EventsPage; categories: Category[]; festivals: FestivalChoice[]; sections: CustomSection[] }
  | { section: "needs"; page: EventSubmissionsPage }
  | { section: "festivals"; page: FestivalsPage }
  | { section: "signups"; page: Awaited<ReturnType<typeof loadSignUpsPage>> }
  | { section: "featured"; page: Awaited<ReturnType<typeof loadFeaturedEventsPage>> }
  | { section: "fields"; sections: CustomSectionSummary[] }

/** What every row of the dashboard is handed by the frame. */
export type EventsSectionProps<Data> = {
  data: Data
  search: EventsSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

export async function loadEventsSection(search: EventsSearch): Promise<EventsLoaded> {
  const section = eventsSectionOf(search)
  if (section === "overview") return { section }
  if (section === "fields") return { section, sections: await loadCustomSectionRows("event") }
  if (section === "festivals") {
    const page = await loadFestivalsPage({
      search: search.q,
      status: readOneOf(search.status, FESTIVAL_STATUSES),
      sort: readOneOf(search.sort, FESTIVAL_SORT_COLUMNS),
      direction: search.direction,
      page: search.page,
      limit: search.size,
    })
    return { section, page }
  }
  if (section === "needs") {
    const status = readOneOf(search.status, SUGGESTION_STATUSES)
    const page = await loadEventSubmissionsPage({
      status: status ?? "pending",
      search: search.q,
      ...requestSortOf(search, status !== undefined),
      page: search.page,
      limit: search.size,
    })
    return { section, page }
  }
  const paging = { q: search.q, page: search.page, limit: search.size }
  if (section === "signups") {
    const page = await loadSignUpsPage({
      who: search.who ?? "coming",
      sort: readOneOf(search.sort, SIGN_UP_SORT_COLUMNS),
      direction: search.direction,
      ...paging,
    })
    return { section, page }
  }
  if (section === "featured") return { section, page: await loadFeaturedEventsPage(spotsAsked(search)) }
  const [page, categories, festivals, sections] = await Promise.all([
    loadEventsPage({
      search: search.q,
      tab: search.tab ?? "upcoming",
      categoryId: search.category,
      festivalId: search.festival,
      visibility: search.visibility,
      filled: search.filled,
      sort: readOneOf(search.sort, EVENT_SORT_COLUMNS),
      direction: search.direction,
      days: search.days,
      page: search.page,
      limit: search.size,
    }),
    loadCategories(),
    loadFestivalChoices(),
    loadCustomSections("event"),
  ])
  return { section, page, categories, festivals, sections }
}
