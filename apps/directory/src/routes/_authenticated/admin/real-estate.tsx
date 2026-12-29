import { createFileRoute, redirect } from "@tanstack/react-router"

import { RealEstateDashboard } from "@/components/real-estate/real-estate-dashboard/real-estate-dashboard"
import { loadRealEstateSection } from "@/components/real-estate/real-estate-dashboard/load-section"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { getRealEstateDashboardErrorMessage } from "@/lib/api/real-estate/real-estate-dashboard"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"
import {
  readRealEstateDashboardSearch,
  withoutUnknownRealEstateSection,
} from "@/lib/real-estate/real-estate-dashboard-search"
import { REAL_ESTATE_PLACE_KEY } from "@/lib/real-estate/real-estate-panel-keys"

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
  loaderDeps: ({ search: { open: _open, ...rest } }) => rest,
  loader: ({ deps }) => loadRealEstateSection(deps),
  head: async ({ matches }) => ({ meta: [await titleHere("Real estate", matches)] }),
  component: AdminRealEstateRoute,
  errorComponent: routeErrorComponent(getRealEstateDashboardErrorMessage),
})

function AdminRealEstateRoute() {
  return <RealEstateDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
}
