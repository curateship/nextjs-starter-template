import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { RealEstateDashboard } from "@/components/real-estate/real-estate-dashboard/real-estate-dashboard"
import { loadRealEstateSection } from "@/components/real-estate/real-estate-dashboard/load-section"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"
import {
  readRealEstateDashboardSearch,
  REAL_ESTATE_PLACE_KEY,
  REAL_ESTATE_SECTION_LABELS,
  realEstateSectionOf,
  withoutUnknownRealEstateSection,
} from "@/lib/real-estate/real-estate-dashboard-search"

/**
 * The Real estate dashboard (task real-estate/01, Part 1). `?open=<id>` opens
 * one property, or a poster's change to one.
 * `src/lib/real-estate/real-estate-dashboard-search.ts` says what the address
 * holds.
 */
export const Route = createFileRoute("/_authenticated/admin/real-estate")({
  // Drawn in the browser only, as the Listings dashboard is: on the server
  // the shell's three-panel frame has no Settings → Styling to read, and
  // drew the side panels at other widths than the browser then did.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    // An unknown row name leaves the address first, as on Listings.
    const cleaned = withoutUnknownRealEstateSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/real-estate", search: cleaned, replace: true })
    restoreDashboardPlace(REAL_ESTATE_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readRealEstateDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadRealEstateSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("Real estate", REAL_ESTATE_SECTION_LABELS[realEstateSectionOf(match.search)], matches)] }),
  component: AdminRealEstateRoute,
  errorComponent: routeErrorComponent(getDashboardErrorMessage),
})

function AdminRealEstateRoute() {
  return (
    <SiteSettingsProvider>
      <RealEstateDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
