import { loadAwardsPage, type AwardsPage } from "@/lib/api/directory/awards"
import { loadCategories, type Category } from "@/lib/api/directory/categories"
import { type ClaimsPage, type EditRequestsPage, loadClaimsPage, loadEditRequestsPage } from "@/lib/api/directory/claims"
import { loadCustomSectionRows, loadCustomSections } from "@/lib/api/directory/custom-sections"
import { loadDuplicatesPage, type DuplicatesPage } from "@/lib/api/directory/duplicates"
import { loadFeaturedAdmin } from "@/lib/api/directory/featured"
import { spotsAsked } from "@/lib/api/directory/featured-spots-input"
import { loadListingTypes, type ListingType } from "@/lib/api/directory/listing-types"
import { loadListingsPage, type ListingsPage } from "@/lib/api/directory/listings"
import { type ListingNeedsPage, loadListingNeeds } from "@/lib/api/directory/listing-requests"
import { loadOutreach } from "@/lib/api/directory/outreach"
import { loadQuestionsPage } from "@/lib/api/my-dashboard/owner"
import { loadListingReportsPage } from "@/lib/api/directory/reports"
import { loadSavesAdmin, SAVED_COLLECTION_SORT_COLUMNS } from "@/lib/api/directory/saves"
import { loadSubmissionsPage } from "@/lib/api/directory/submissions"
import { loadPromotionsPage, type PromotionsPage } from "@/lib/api/promotions/promotions"
import { loadPromotionRequestsPage, type PromotionRequestsPage } from "@/lib/api/promotions/requests"
import { ALL_TAB } from "@/lib/directory/all-tab"
import { AWARD_SORT_COLUMNS } from "@/lib/directory/awards"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { LISTING_SORT_COLUMNS } from "@/lib/directory/listing-sort"
import { DIRECTORY_LISTING_STATUSES } from "@/lib/directory/listing-status"
import { PROMOTION_SORT_COLUMNS } from "@/lib/promotions/promotion-sort"
import { PROMOTION_REQUEST_STATUSES } from "@/lib/promotions/request-status"
import {
  sectionOf,
  statusIn,
  type ListingsSearch,
} from "@/lib/directory/listings-dashboard-search"
import { type ListingRequestKind, requestStatus } from "@/lib/directory/listing-requests"
import { INVITATION_STATUSES, invitationSortOf } from "@/lib/directory/invitation-sort"
import { requestSortOf } from "@/lib/directory/request-sort"
import { LISTING_REPORT_STATUSES } from "@/lib/directory/report-reasons"
import { EDIT_REQUEST_STATUSES, QUESTION_STATUSES, REVIEW_STATUSES } from "@/lib/directory/review-status"

/**
 * What the route reads for the row showing. Each row reads only its own
 * records, through the same API its old page used, so a row with thousands
 * of listings never waits on another's.
 */
export type ListingsLoaded =
  | { section: "overview" }
  | { section: "listings"; page: ListingsPage; categories: Category[]; types: ListingType[]; customSections: CustomSection[] }
  | { section: "categories"; categories: Category[] }
  | { section: "types"; types: ListingType[] }
  | { section: "fields"; sections: Awaited<ReturnType<typeof loadCustomSectionRows>> }
  | { section: "promotions"; page: PromotionsPage }
  | { section: "votes"; page: AwardsPage; categories: Category[] }
  | { section: "submissions"; page: Awaited<ReturnType<typeof loadSubmissionsPage>> }
  | { section: "needs"; page: ListingNeedsPage }
  | { section: "claims"; page: ClaimsPage }
  | { section: "changes"; page: EditRequestsPage }
  | { section: "dealRequests"; page: PromotionRequestsPage }
  | { section: "reports"; page: Awaited<ReturnType<typeof loadListingReportsPage>> }
  | { section: "questions"; page: Awaited<ReturnType<typeof loadQuestionsPage>> }
  | { section: "duplicates"; page: DuplicatesPage }
  | { section: "placements"; featured: Awaited<ReturnType<typeof loadFeaturedAdmin>> }
  | { section: "saved"; saves: Awaited<ReturnType<typeof loadSavesAdmin>> }
  | { section: "outreach"; outreach: Awaited<ReturnType<typeof loadOutreach>> }

/** Which requests one kind's list shows, and their order. */
function requestsAsked<const T extends string>(search: ListingsSearch, kind: ListingRequestKind, allowed: readonly T[]) {
  const { picked, asked } = requestStatus(kind, search.status)
  return { status: statusIn(asked, allowed), ...requestSortOf(search, picked !== undefined) }
}

const pick = <const T extends string>(value: string | undefined, allowed: readonly T[]) => statusIn(value, allowed)

export async function loadListingsSection(search: ListingsSearch): Promise<ListingsLoaded> {
  const section = sectionOf(search)
  const paging = { search: search.q, page: search.page, limit: search.size }
  switch (section) {
    case "overview":
      return { section }
    case "listings": {
      const [page, categories, types, customSections] = await Promise.all([
        loadListingsPage({
          ...paging,
          status: pick(search.status, [...DIRECTORY_LISTING_STATUSES, ALL_TAB]),
          sort: pick(search.sort, LISTING_SORT_COLUMNS),
          direction: search.direction,
          days: search.days,
          categoryId: search.category,
          typeId: search.type,
          nobodyLinked: search.people === "none" || undefined,
          gap: search.gap,
          filled: search.filled,
        }),
        loadCategories(),
        loadListingTypes(),
        loadCustomSections("listing"),
      ])
      return { section, page, categories, types, customSections }
    }
    case "categories":
      return { section, categories: await loadCategories() }
    case "types":
      return { section, types: await loadListingTypes() }
    case "fields":
      return { section, sections: await loadCustomSectionRows("listing") }
    case "promotions":
      return {
        section,
        page: await loadPromotionsPage({
          ...paging,
          status: pick(search.status, ["draft", "published"] as const),
          sort: pick(search.sort, PROMOTION_SORT_COLUMNS),
          direction: search.direction,
          days: search.days,
        }),
      }
    case "votes": {
      // Each question picks a category, so the record needs the list.
      const [page, categories] = await Promise.all([
        loadAwardsPage({
          ...paging,
          status: pick(search.status, ["draft", "published"] as const),
          sort: pick(search.sort, AWARD_SORT_COLUMNS),
          direction: search.direction,
        }),
        loadCategories(),
      ])
      return { section, page, categories }
    }
    case "needs":
      return { section, page: await loadListingNeeds({ ...paging, ...requestSortOf(search) }) }
    case "dealRequests":
      return { section, page: await loadPromotionRequestsPage({ ...paging, ...requestsAsked(search, section, PROMOTION_REQUEST_STATUSES) }) }
    case "submissions":
      return { section, page: await loadSubmissionsPage({ ...paging, ...requestsAsked(search, section, REVIEW_STATUSES) }) }
    case "claims":
      return { section, page: await loadClaimsPage({ ...paging, ...requestsAsked(search, section, REVIEW_STATUSES) }) }
    case "changes":
      return { section, page: await loadEditRequestsPage({ ...paging, ...requestsAsked(search, section, EDIT_REQUEST_STATUSES) }) }
    case "reports":
      return {
        section,
        page: await loadListingReportsPage({ ...paging, ...requestsAsked(search, section, LISTING_REPORT_STATUSES), kind: search.kind }),
      }
    case "questions":
      return { section, page: await loadQuestionsPage({ ...paging, ...requestsAsked(search, section, QUESTION_STATUSES) }) }
    case "duplicates":
      return { section, page: await loadDuplicatesPage({ ...paging, direction: search.direction }) }
    case "placements":
      return { section, featured: await loadFeaturedAdmin(spotsAsked(search)) }
    case "saved":
      return {
        section,
        saves: await loadSavesAdmin({
          ...paging,
          sort: pick(search.sort, SAVED_COLLECTION_SORT_COLUMNS),
          direction: search.direction,
        }),
      }
    case "outreach":
      return { section, outreach: await loadOutreach({ ...paging, status: pick(search.status, INVITATION_STATUSES), ...invitationSortOf(search) }) }
  }
}
