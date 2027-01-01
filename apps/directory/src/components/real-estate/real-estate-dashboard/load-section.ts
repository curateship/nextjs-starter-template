import type { AnyRouter } from "@tanstack/react-router"

import type { CrmFrame } from "@/components/crm/crm-frame"
import { type CustomSection, loadCustomSectionRows, loadCustomSections, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { spotsAsked } from "@/lib/api/directory/featured-spots-input"
import { loadFeaturedPropertiesPage, type FeaturedPropertiesPage } from "@/lib/api/real-estate/featured"
import { loadRealEstateKinds, type RealEstateKind } from "@/lib/api/real-estate/kinds"
import {
  loadEnquiriesPage,
  loadRentalApplicationsPage,
  loadViewingsPage,
  type EnquiriesPage,
  type RentalApplicationsPage,
  type ViewingsPage,
} from "@/lib/api/real-estate/people"
import { loadRealEstateList, type RealEstateListPage } from "@/lib/api/real-estate/real-estate"
import { VISITOR_SORT_COLUMNS } from "@/lib/directory/visitor-sort"
import { readOneOf } from "@/lib/nav/list-search"
import { ENQUIRY_STAGES } from "@/lib/real-estate/enquiry-fields"
import { RENTAL_STAGES } from "@/lib/real-estate/rental-application-fields"
import { REAL_ESTATE_SORT_COLUMNS } from "@/lib/real-estate/real-estate-sort"
import { realEstateSectionOf, type RealEstateSearch } from "@/lib/real-estate/real-estate-dashboard-search"

/** What the route reads for the Real estate dashboard's row showing. Each row reads only its own records. */
export type RealEstateLoaded =
  | { section: "overview" }
  | { section: "properties"; page: RealEstateListPage; kinds: RealEstateKind[]; sections: CustomSection[] }
  | { section: "enquiries"; page: EnquiriesPage }
  | { section: "viewings"; page: ViewingsPage }
  | { section: "applications"; page: RentalApplicationsPage }
  | { section: "featured"; page: FeaturedPropertiesPage }
  | { section: "kinds"; kinds: RealEstateKind[] }
  | { section: "fields"; sections: CustomSectionSummary[] }

/** What every row of the dashboard is handed by the frame. */
export type RealEstateSectionProps<Data> = {
  data: Data
  search: RealEstateSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

/**
 * Forgets the lists of the tabs seen earlier, before a property is opened on
 * another tab. A remembered list is drawn the moment its tab opens and read
 * again behind it, so a property just made, copied or moved there was missing
 * from it for that moment, and the list's first row opened in its place.
 */
export function forgetRealEstateLists(router: AnyRouter) {
  router.clearCache({ filter: (match) => match.routeId === "/_authenticated/admin/real-estate" })
}

export async function loadRealEstateSection(search: RealEstateSearch): Promise<RealEstateLoaded> {
  const section = realEstateSectionOf(search)
  // What the three rows of people share: one property's only, the words searched for, and the page.
  const people = {
    propertyId: search.property,
    q: search.q,
    page: search.page,
    limit: search.size,
    sort: readOneOf(search.sort, VISITOR_SORT_COLUMNS),
    direction: search.direction,
  }
  switch (section) {
    case "overview":
      return { section }
    case "fields":
      return { section, sections: await loadCustomSectionRows("property") }
    case "kinds":
      return { section, kinds: await loadRealEstateKinds() }
    case "enquiries":
      return {
        section,
        // A stage of the other row left in the address is read as no stage.
        page: await loadEnquiriesPage({ ...people, stage: ENQUIRY_STAGES.find((stage) => stage === search.stage) }),
      }
    case "viewings":
      return { section, page: await loadViewingsPage({ ...people, passed: search.when === "passed" }) }
    case "applications":
      return {
        section,
        page: await loadRentalApplicationsPage({ ...people, stage: RENTAL_STAGES.find((stage) => stage === search.stage) }),
      }
    case "featured":
      return {
        section,
        page: await loadFeaturedPropertiesPage(spotsAsked(search)),
      }
    case "properties": {
      const [page, kinds, sections] = await Promise.all([
        loadRealEstateList({
          tab: search.tab ?? "active",
          kindId: search.kind,
          filled: search.filled,
          deal: search.deal,
          sort: readOneOf(search.sort, REAL_ESTATE_SORT_COLUMNS),
          direction: search.direction,
          days: search.days,
          q: search.q,
          page: search.page,
          limit: search.size,
        }),
        loadRealEstateKinds(),
        loadCustomSections("property"),
      ])
      return { section, page, kinds, sections }
    }
  }
}
