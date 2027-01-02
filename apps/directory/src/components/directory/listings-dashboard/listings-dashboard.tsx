import * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { ListingsSettings, ListingsToggles } from "@/components/directory/dashboard-settings/listings-settings"
import { allTab } from "@/components/directory/filled-filter"
import { FeaturedPlans } from "@/components/directory/listings-dashboard/featured-plans"
import { ListingsOverview } from "@/components/directory/listings-dashboard/listings-overview"
import type { ListingsLoaded } from "@/components/directory/listings-dashboard/load-section"
import { NewListingDropdown } from "@/components/directory/listings-dashboard/new-listing-dropdown"
import { CategoriesSection } from "@/components/directory/listings-dashboard/sections/categories-section"
import { ChangesSection } from "@/components/directory/listings-dashboard/sections/changes-section"
import { ClaimsSection } from "@/components/directory/listings-dashboard/sections/claims-section"
import { DealRequestsSection } from "@/components/directory/listings-dashboard/sections/deal-requests-section"
import { DuplicatesSection } from "@/components/directory/listings-dashboard/sections/duplicates-section"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { ListingsSection as ListingsRow } from "@/components/directory/listings-dashboard/sections/listings-section"
import { NeedsSection } from "@/components/directory/listings-dashboard/sections/needs-section"
import { OutreachSection } from "@/components/directory/listings-dashboard/sections/outreach-section"
import { PlacementsSection } from "@/components/directory/listings-dashboard/sections/placements-section"
import { PromotionsSection } from "@/components/directory/listings-dashboard/sections/promotions-section"
import { VotesSection } from "@/components/directory/listings-dashboard/sections/votes-section"
import { QuestionsSection } from "@/components/directory/listings-dashboard/sections/questions-section"
import { ReportsSection } from "@/components/directory/listings-dashboard/sections/reports-section"
import { SavedSection } from "@/components/directory/listings-dashboard/sections/saved-section"
import { SubmissionsSection } from "@/components/directory/listings-dashboard/sections/submissions-section"
import { TypesSection } from "@/components/directory/listings-dashboard/sections/types-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadListingsCounts, loadListingsDashboardPage } from "@/lib/api/directory/listings-dashboard"
import { DIRECTORY_LISTING_STATUS_LABELS, isListingStatus } from "@/lib/directory/listing-status"
import { LISTINGS_SECTIONS_NODE, LISTINGS_WIDGET_OFFER } from "@/lib/directory/listings-dashboard-page"
import {
  blockRowOf,
  LISTINGS_FILTERS,
  LISTINGS_PLACE_KEY,
  LISTINGS_SECTION_LABELS,
  LISTINGS_TABS,
  LISTINGS_TABS_SHOWN,
  sectionOf,
  sectionSearch,
  type ListingsSearch,
  type ListingsSection,
  type ListingsTab,
} from "@/lib/directory/listings-dashboard-search"
import { useListSearchNavigate } from "@/lib/nav/list-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadListingsDashboardPage>>> = {
  remember: "directory-listings-page",
  load: loadListingsDashboardPage,
  counts: loadListingsCounts,
  ...dashboardDoors("listings"),
}

const BLOCKS = [dashboardsBlock({ key: "listingsSections", node: LISTINGS_SECTIONS_NODE, kind: "directory-listings-sections" })]

/**
 * Admin → Listings (Tyler, 18 Nov 2026: "Cosolidate listings into one 3 panel
 * dashboard. Match design pattern of the shell 1 to 1"), drawn in the shell's
 * dashboard frame (`shared/three-panel/dashboard.tsx`). What is its own:
 *
 * - The + adds a listing. The ⋮ has Claims, which is what the
 *   site says about claiming, and a Plans toggle with what listings and deals
 *   are featured on.
 * - Listings' header has its tabs, and a ⋮ with every list that is one.
 */
export function ListingsDashboard({ loaded, search }: { loaded: ListingsLoaded; search: ListingsSearch }) {
  const navigate = useNavigate({ from: "/admin/listings" })
  const section = sectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: LISTINGS_FILTERS, filterName: "directory-listings-filter" })
  const { read, menu, recall } = dash
  const counts = read?.counts
  const setListSearch = useListSearchNavigate()
  const goTo = (next: ListingsSearch) => void navigate({ search: next })
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  // An old link to the Featured plans row opens the ⋮ at Settings, which holds them, once.
  const { openAt } = menu
  const menuAsked = search.menu
  React.useEffect(() => {
    if (!menuAsked) return
    openAt("settings")
    void navigate({ search: (was: ListingsSearch) => ({ ...was, menu: undefined }), replace: true })
  }, [menuAsked, openAt, navigate])

  /** On Listings a status keeps the search and the filters. A list in the ⋮ opens with the ones it was left with. */
  const pickTab = (tab: ListingsTab) => {
    if (!isListingStatus(tab)) return goTo(sectionSearch(tab, recall(tab)))
    const status = tab === "published" ? undefined : tab
    if (section === "listings") setListSearch({ status, page: undefined })
    else goTo({ ...recall("listings"), status })
  }

  let middle: React.ReactNode = null
  if (loaded.section === "listings") {
    middle = <ListingsRow key="listings" {...props} data={loaded} />
  } else if (loaded.section === "categories") {
    middle = <CategoriesSection key="categories" {...props} data={loaded.categories} />
  } else if (loaded.section === "types") {
    middle = <TypesSection key="types" {...props} data={loaded.types} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="listing" {...props} data={loaded.sections} />
  } else if (loaded.section === "promotions") {
    middle = <PromotionsSection key="promotions" {...props} data={loaded.page} />
  } else if (loaded.section === "votes") {
    middle = <VotesSection key="votes" {...props} data={loaded.page} categories={loaded.categories} />
  } else if (loaded.section === "needs") {
    middle = <NeedsSection key="needs" {...props} data={loaded.page} />
  } else if (loaded.section === "dealRequests") {
    middle = <DealRequestsSection key="dealRequests" {...props} data={loaded.page} />
  } else if (loaded.section === "submissions") {
    middle = <SubmissionsSection key="submissions" {...props} data={loaded.page} />
  } else if (loaded.section === "claims") {
    middle = <ClaimsSection key="claims" {...props} data={loaded.page} />
  } else if (loaded.section === "changes") {
    middle = <ChangesSection key="changes" {...props} data={loaded.page} />
  } else if (loaded.section === "reports") {
    middle = <ReportsSection key="reports" {...props} data={loaded.page} />
  } else if (loaded.section === "questions") {
    middle = <QuestionsSection key="questions" {...props} data={loaded.page} />
  } else if (loaded.section === "duplicates") {
    middle = <DuplicatesSection key="duplicates" {...props} data={loaded.page} />
  } else if (loaded.section === "placements") {
    middle = <PlacementsSection key="placements" {...props} data={loaded.featured} />
  } else if (loaded.section === "saved") {
    middle = <SavedSection key="saved" {...props} data={loaded.saves} />
  } else if (loaded.section === "outreach") {
    middle = <OutreachSection key="outreach" {...props} data={loaded.outreach} />
  }


  return (
    <ThreePanelDashboard
      dash={dash}
      title="Listings"
      placeKey={LISTINGS_PLACE_KEY}
      sectionLabel={LISTINGS_SECTION_LABELS[section]}
      rows={[
        { key: "listings", label: "Listings", count: counts?.listings },
        { key: "categories", label: "Categories", count: counts?.categories },
        { key: "types", label: LISTINGS_SECTION_LABELS.types, count: counts?.types },
        { key: "fields", label: "Fields", count: counts?.fields },
        { key: "outreach", label: LISTINGS_SECTION_LABELS.outreach, count: counts?.outreach },
      ]}
      // Everything in the ⋮ of Listings' header belongs under Listings.
      current={blockRowOf(section)}
      onPick={(row, filters) => goTo(sectionSearch(row as ListingsSection, filters))}
      add={<NewListingDropdown left />}
      addLabel="New listing"
      settings={<ListingsSettings />}
      settingsToggles={
        <>
          <FeaturedPlans kinds={["listing", "deal"]} onSaved={() => void dash.onChanged()} />
          <ListingsToggles />
        </>
      }
      listTabs={{
        name: "Listings",
        shown: LISTINGS_TABS_SHOWN,
        tabs: [
          ...LISTINGS_TABS.map((tab) =>
            isListingStatus(tab)
              ? { key: tab, label: DIRECTORY_LISTING_STATUS_LABELS[tab], count: counts?.listingStatuses[tab] }
              : { key: tab, label: LISTINGS_SECTION_LABELS[tab], count: counts?.[tab] }
          ),
          ...allTab(section === "listings" ? search.status : undefined),
        ],
        onPick: (tab) => pickTab(tab as ListingsTab),
      }}
      offer={LISTINGS_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <ListingsOverview layout={layout} onChange={onChange} />}
      recordLabel="Record"
      notice={usePageOffNotice("/directory", "Listings")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
