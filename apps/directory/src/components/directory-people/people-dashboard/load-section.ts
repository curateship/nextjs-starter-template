import type { CrmFrame } from "@/components/crm/crm-frame"
import { loadCustomSectionRows, type CustomSectionSummary } from "@/lib/api/directory/custom-sections"
import { spotsAsked } from "@/lib/api/directory/featured-spots-input"
import { loadPersonClaims, type PersonClaimsPage } from "@/lib/api/directory-people/claims"
import { loadFeaturedPeoplePage, type FeaturedPeoplePage } from "@/lib/api/directory-people/featured"
import { loadInvitations, type InvitationsPage } from "@/lib/api/directory-people/invitations"
import { loadPeoplePage, type PeoplePage } from "@/lib/api/directory-people/people"
import { loadPeopleRoles } from "@/lib/api/directory-people/roles"
import { peopleSectionOf, type PeopleSearch } from "@/lib/directory-people/people-dashboard-search"
import type { PeopleRole } from "@/lib/directory-people/person-roles"
import { PEOPLE_SORT_COLUMNS } from "@/lib/directory-people/person-sort"
import { invitationSortOf } from "@/lib/directory/invitation-sort"
import { REQUEST_SORTS, requestSortOf } from "@/lib/directory/request-sort"

/** What the route reads for the People dashboard's row showing. Each row reads only its own records. */
export type PeopleLoaded =
  | { section: "overview" }
  | { section: "people"; page: PeoplePage; roles: PeopleRole[] }
  | { section: "fields"; sections: CustomSectionSummary[]; roles: PeopleRole[] }
  | { section: "roles"; roles: PeopleRole[] }
  | { section: "claims"; page: PersonClaimsPage }
  | { section: "invitations"; page: InvitationsPage }
  | { section: "featured"; page: FeaturedPeoplePage }

/** What every row of the dashboard is handed by the frame. */
export type PeopleSectionProps<Data> = {
  data: Data
  search: PeopleSearch
  frame: CrmFrame
  /** Something changed: the counts on the left and the list read again. */
  onChanged: () => Promise<unknown>
}

export async function loadPeopleSection(search: PeopleSearch): Promise<PeopleLoaded> {
  const section = peopleSectionOf(search)
  switch (section) {
    case "overview":
      return { section }
    case "claims":
      return {
        section,
        page: await loadPersonClaims({
          ...requestSortOf(search, search.status !== undefined),
          status: search.status === "all" ? undefined : (search.status ?? "pending_review"),
          search: search.q,
          page: search.page,
          limit: search.size,
        }),
      }
    case "invitations":
      return { section, page: await loadInvitations({ search: search.q, page: search.page, limit: search.size, ...invitationSortOf(search) }) }
    case "featured":
      return {
        section,
        page: await loadFeaturedPeoplePage(spotsAsked(search)),
      }
    case "roles":
      return { section, roles: await loadPeopleRoles() }
    case "fields": {
      const [sections, roles] = await Promise.all([loadCustomSectionRows("person"), loadPeopleRoles()])
      return { section, sections, roles }
    }
    case "people": {
      const [page, roles] = await Promise.all([
        loadPeoplePage({
          tab: search.tab ?? "published",
          q: search.q,
          roleId: search.role,
          listingId: search.place,
          gap: search.gap,
          claimed: search.claimed && search.claimed === "yes",
          views: search.days,
          sort: [...PEOPLE_SORT_COLUMNS, ...REQUEST_SORTS].find((each) => each === search.sort),
          direction: search.direction,
          page: search.page,
          limit: search.size,
        }),
        loadPeopleRoles(),
      ])
      return { section, page, roles }
    }
  }
}
