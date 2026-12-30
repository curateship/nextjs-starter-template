import { createFileRoute, redirect } from "@tanstack/react-router"

import { loadTrackerSection } from "@/components/city-tracker/tracker-dashboard/load-section"
import { TrackerDashboard } from "@/components/city-tracker/tracker-dashboard/tracker-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { getTrackerDashboardErrorMessage } from "@/lib/api/city-tracker/tracker-dashboard"
import { readTrackerDashboardSearch, withoutUnknownTrackerSection } from "@/lib/city-tracker/tracker-dashboard-search"
import { TRACKER_PLACE_KEY } from "@/lib/city-tracker/tracker-panel-keys"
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
  loaderDeps: ({ search: { open: _open, ...rest } }) => rest,
  loader: ({ deps }) => loadTrackerSection(deps),
  head: async ({ matches }) => ({ meta: [await titleHere("City tracker", matches)] }),
  component: AdminCityTrackerRoute,
  errorComponent: routeErrorComponent(getTrackerDashboardErrorMessage),
})

function AdminCityTrackerRoute() {
  return <TrackerDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
}
