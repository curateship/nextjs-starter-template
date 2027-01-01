import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { RealEstateSettingRows, RealEstateToggles } from "@/components/directory/dashboard-settings/small-settings"
import { allTab } from "@/components/directory/filled-filter"
import { FeaturedPlans } from "@/components/directory/listings-dashboard/featured-plans"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import type { RealEstateLoaded } from "@/components/real-estate/real-estate-dashboard/load-section"
import { NewRealEstateDropdown } from "@/components/real-estate/real-estate-dashboard/new-real-estate-dropdown"
import { RealEstateOverview } from "@/components/real-estate/real-estate-dashboard/real-estate-overview"
import { EnquiriesSection } from "@/components/real-estate/real-estate-dashboard/sections/enquiries-section"
import { FeaturedPropertiesSection } from "@/components/real-estate/real-estate-dashboard/sections/featured-properties-section"
import { KindsSection } from "@/components/real-estate/real-estate-dashboard/sections/kinds-section"
import { RealEstateListSection } from "@/components/real-estate/real-estate-dashboard/sections/real-estate-list-section"
import { RentalApplicationsSection } from "@/components/real-estate/real-estate-dashboard/sections/rental-applications-section"
import { ViewingsSection } from "@/components/real-estate/real-estate-dashboard/sections/viewings-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadRealEstateCounts, loadRealEstateDashboardPage } from "@/lib/api/real-estate/real-estate-dashboard"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { REAL_ESTATE_SECTIONS_NODE, REAL_ESTATE_WIDGET_OFFER } from "@/lib/real-estate/real-estate-dashboard-page"
import {
  isMessages,
  REAL_ESTATE_FILTERS,
  REAL_ESTATE_LIST_TABS,
  REAL_ESTATE_PLACE_KEY,
  REAL_ESTATE_SECTION_LABELS,
  realEstateSectionOf,
  realEstateSectionSearch,
  type RealEstateListTab,
  type RealEstateSearch,
  type RealEstateSection,
} from "@/lib/real-estate/real-estate-dashboard-search"
import { REAL_ESTATE_TAB_LABELS, REAL_ESTATE_TABS } from "@/lib/real-estate/real-estate-sort"

const API: DashboardApi<Awaited<ReturnType<typeof loadRealEstateDashboardPage>>> = {
  remember: "directory-real-estate-page",
  load: loadRealEstateDashboardPage,
  counts: loadRealEstateCounts,
  ...dashboardDoors("real-estate"),
}

const BLOCKS = [dashboardsBlock({ key: "realEstateSections", node: REAL_ESTATE_SECTIONS_NODE, kind: "directory-real-estate-sections" })]

/**
 * Admin → Real estate, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + adds a property. The ⋮ has
 * a Plans toggle with the plans that feature a property.
 */
export function RealEstateDashboard({ loaded, search }: { loaded: RealEstateLoaded; search: RealEstateSearch }) {
  const navigate = useNavigate({ from: "/admin/real-estate" })
  const section = realEstateSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: REAL_ESTATE_FILTERS, filterName: "directory-real-estate-filter" })
  const { read } = dash
  const setListSearch = useListSearchNavigate()
  const goTo = (next: RealEstateSearch) => void navigate({ search: next })
  /** On Properties a tab keeps the search and the filters, and starts on its own sort. */
  const pickTab = (picked: RealEstateListTab) => {
    if (picked === "featured") return goTo(realEstateSectionSearch(picked, dash.recall(picked)))
    const tab = picked === "active" ? undefined : picked
    if (section === "properties") setListSearch({ tab, sort: undefined, direction: undefined, page: undefined })
    else goTo({ tab })
  }
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "properties") {
    middle = <RealEstateListSection key="properties" {...props} data={loaded} />
  } else if (loaded.section === "enquiries") {
    middle = <EnquiriesSection key="enquiries" {...props} counts={read?.counts} data={loaded} />
  } else if (loaded.section === "viewings") {
    middle = <ViewingsSection key="viewings" {...props} counts={read?.counts} data={loaded} />
  } else if (loaded.section === "applications") {
    middle = <RentalApplicationsSection key="applications" {...props} counts={read?.counts} data={loaded} />
  } else if (loaded.section === "featured") {
    middle = <FeaturedPropertiesSection key="featured" {...props} data={loaded} />
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="property" {...props} data={loaded.sections} />
  }


  return (
    <ThreePanelDashboard
      dash={dash}
      title="Real estate"
      placeKey={REAL_ESTATE_PLACE_KEY}
      sectionLabel={REAL_ESTATE_SECTION_LABELS[section]}
      rows={[
        { key: "properties", label: "Properties", count: read?.counts.properties },
        // Saved under Enquiries, the first of its three lists, so a row hidden or dragged before stays so.
        {
          key: "enquiries",
          label: "Messages",
          count: read ? read.counts.enquiries + read.counts.viewings + read.counts.applications : undefined,
        },
        { key: "kinds", label: REAL_ESTATE_SECTION_LABELS.kinds, count: read?.counts.kinds },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      current={isMessages(section) ? "enquiries" : section === "featured" ? "properties" : section}
      onPick={(row, filters) => goTo({ ...realEstateSectionSearch(row as RealEstateSection), ...filters })}
      add={<NewRealEstateDropdown left />}
      addLabel="New property"
      settings={<RealEstateSettingRows />}
      settingsToggles={
        <>
          <FeaturedPlans kinds={["property"]} onSaved={() => void dash.onChanged()} />
          <RealEstateToggles />
        </>
      }
      listTabs={{
        name: "Properties",
        shown: REAL_ESTATE_TABS.length,
        tabs: [
          ...REAL_ESTATE_LIST_TABS.map((tab) => ({
            key: tab,
            label: tab === "featured" ? REAL_ESTATE_SECTION_LABELS.featured : REAL_ESTATE_TAB_LABELS[tab],
            count: read?.tabs[tab],
          })),
          ...allTab(search.tab),
        ],
        onPick: (tab) => pickTab(tab as RealEstateListTab),
      }}
      offer={REAL_ESTATE_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <RealEstateOverview layout={layout} onChange={onChange} />}
      recordLabel="Property"
      notice={usePageOffNotice("/real-estate", "Real estate")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
