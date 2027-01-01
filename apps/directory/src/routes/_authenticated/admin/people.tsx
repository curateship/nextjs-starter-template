import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { loadPeopleSection } from "@/components/directory-people/people-dashboard/load-section"
import { PeopleDashboard } from "@/components/directory-people/people-dashboard/people-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import {
  PEOPLE_PLACE_KEY,
  PEOPLE_SECTION_LABELS,
  peopleSectionOf,
  readPeopleDashboardSearch,
  withoutUnknownPeopleSection,
} from "@/lib/directory-people/people-dashboard-search"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"

/**
 * The People dashboard (task people/01, Part 1). `?open=<id>` opens one
 * person, or one thing waiting for an answer.
 * `src/lib/directory-people/people-dashboard-search.ts` says what the address
 * holds.
 */
export const Route = createFileRoute("/_authenticated/admin/people")({
  // Drawn in the browser only, as every three-panel dashboard here is.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    // An unknown row name leaves the address first, as on Listings.
    const cleaned = withoutUnknownPeopleSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/people", search: cleaned, replace: true })
    restoreDashboardPlace(PEOPLE_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readPeopleDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadPeopleSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("People", PEOPLE_SECTION_LABELS[peopleSectionOf(match.search)], matches)] }),
  component: AdminPeopleRoute,
  errorComponent: routeErrorComponent(getDashboardErrorMessage),
})

function AdminPeopleRoute() {
  return (
    <SiteSettingsProvider>
      <PeopleDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
