import type * as React from "react"
import { useNavigate } from "@tanstack/react-router"

import type { TrackerLoaded } from "@/components/city-tracker/tracker-dashboard/load-section"
import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { KindsSection } from "@/components/city-tracker/tracker-dashboard/sections/kinds-section"
import { PlaceNeedsSection } from "@/components/city-tracker/tracker-dashboard/sections/place-needs-section"
import { PlacesSection } from "@/components/city-tracker/tracker-dashboard/sections/places-section"
import { TrackerOverview } from "@/components/city-tracker/tracker-dashboard/tracker-overview"
import { COVER_EVERYWHERE, usePageOffNotice } from "@/components/directory/dashboard-extras"
import { TrackerSettingRows, TrackerToggles } from "@/components/directory/dashboard-settings/small-settings"
import { FieldsSection } from "@/components/directory/listings-dashboard/sections/fields-section"
import { ThreePanelDashboard, useDashboard, type DashboardApi } from "@/components/shared/three-panel/dashboard"
import { dashboardsBlock } from "@/components/shared/three-panel/dashboards-block"
import { dashboardDoors } from "@/lib/api/directory/dashboard-pages"
import { loadTrackerCounts, loadTrackerDashboardPage } from "@/lib/api/city-tracker/tracker-dashboard"
import { TRACKER_SECTIONS_NODE, TRACKER_WIDGET_OFFER } from "@/lib/city-tracker/tracker-dashboard-page"
import {
  TRACKER_FILTERS,
  TRACKER_PLACE_KEY,
  TRACKER_SECTION_LABELS,
  trackerSectionOf,
  trackerSectionSearch,
  type TrackerSearch,
  type TrackerSection,
} from "@/lib/city-tracker/tracker-dashboard-search"

const API: DashboardApi<Awaited<ReturnType<typeof loadTrackerDashboardPage>>> = {
  remember: "city-tracker-page",
  load: loadTrackerDashboardPage,
  counts: loadTrackerCounts,
  ...dashboardDoors("city-tracker"),
}

const BLOCKS = [dashboardsBlock({ key: "trackerSections", node: TRACKER_SECTIONS_NODE, kind: "city-tracker-sections" })]

/**
 * Admin → City tracker, drawn in the shell's dashboard frame
 * (`shared/three-panel/dashboard.tsx`). The + adds a place.
 */
export function TrackerDashboard({ loaded, search }: { loaded: TrackerLoaded; search: TrackerSearch }) {
  const navigate = useNavigate({ from: "/admin/city-tracker" })
  const section = trackerSectionOf(search)
  const dash = useDashboard(API, { section, loaded, search, filters: TRACKER_FILTERS, filterName: "city-tracker-filter" })
  const { read } = dash
  const goTo = (next: TrackerSearch) => void navigate({ search: next })
  const props = { search, frame: dash.frame, onChanged: dash.onChanged }

  let middle: React.ReactNode = null
  if (loaded.section === "places") {
    middle =
      search.tab === "needs" || search.tab === "tips" ? (
        <PlaceNeedsSection key="needs" {...props} tab={search.tab} data={loaded} />
      ) : (
        <PlacesSection key="places" {...props} data={loaded} />
      )
  } else if (loaded.section === "kinds") {
    middle = <KindsSection key="kinds" {...props} data={loaded.kinds} />
  } else if (loaded.section === "fields") {
    middle = <FieldsSection key="fields" kind="tracker" {...props} data={loaded.sections} audience={{ key: "kinds", options: loaded.kinds }} />
  }

  return (
    <ThreePanelDashboard
      dash={dash}
      title="City tracker"
      placeKey={TRACKER_PLACE_KEY}
      sectionLabel={TRACKER_SECTION_LABELS[section]}
      rows={[
        { key: "places", label: "Places", count: read?.counts.places },
        { key: "kinds", label: TRACKER_SECTION_LABELS.kinds, count: read?.counts.kinds },
        { key: "fields", label: "Fields", count: read?.counts.fields },
      ]}
      onPick={(row, filters) => goTo({ ...trackerSectionSearch(row as TrackerSection), ...filters })}
      add={<NewPlaceDropdown left />}
      addLabel="New place"
      settings={<TrackerSettingRows />}
      settingsToggles={<TrackerToggles />}
      offer={TRACKER_WIDGET_OFFER}
      coverEverywhere={COVER_EVERYWHERE}
      appBlocks={BLOCKS}
      overview={(layout, onChange) => <TrackerOverview layout={layout} onChange={onChange} />}
      recordLabel="Place"
      notice={usePageOffNotice("/city-tracker", "City tracker")}
    >
      {middle}
    </ThreePanelDashboard>
  )
}
