import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { loadTrackerSection } from "@/components/city-tracker/tracker-dashboard/load-section"
import { TrackerDashboard } from "@/components/city-tracker/tracker-dashboard/tracker-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import {
  readTrackerDashboardSearch,
  TRACKER_PLACE_KEY,
  TRACKER_SECTION_LABELS,
  trackerSectionOf,
  withoutUnknownTrackerSection,
} from "@/lib/city-tracker/tracker-dashboard-search"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"

/**
 * The City tracker dashboard (task city-tracker/01, Part 1). `?open=<id>` opens one
 * place, or one tip.
 * `src/lib/city-tracker/tracker-dashboard-search.ts` says what the address
 * holds.
 */
export const Route = createFileRoute("/_authenticated/admin/city-tracker")({
  // Drawn in the browser only, as every three-panel dashboard here is.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    // An unknown row name leaves the address first, as on Listings.
    const cleaned = withoutUnknownTrackerSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/city-tracker", search: cleaned, replace: true })
    restoreDashboardPlace(TRACKER_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readTrackerDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadTrackerSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("City tracker", TRACKER_SECTION_LABELS[trackerSectionOf(match.search)], matches)] }),
  component: AdminCityTrackerRoute,
  errorComponent: routeErrorComponent(getDashboardErrorMessage),
})

function AdminCityTrackerRoute() {
  return (
    <SiteSettingsProvider>
      <TrackerDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
