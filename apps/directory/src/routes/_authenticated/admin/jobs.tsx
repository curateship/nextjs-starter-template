import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { JobsDashboard } from "@/components/jobs/jobs-dashboard/jobs-dashboard"
import { loadJobsSection } from "@/components/jobs/jobs-dashboard/load-section"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import {
  JOBS_PLACE_KEY,
  JOBS_SECTION_LABELS,
  jobsSectionOf,
  readJobsDashboardSearch,
  withoutUnknownJobsSection,
} from "@/lib/jobs/jobs-dashboard-search"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"

/**
 * The Jobs dashboard (task jobs/01, Part 1). `?open=<id>` opens one job, or an
 * owner's change to one. `src/lib/jobs/jobs-dashboard-search.ts` says what the
 * address holds.
 */
export const Route = createFileRoute("/_authenticated/admin/jobs")({
  // Drawn in the browser only, as the Listings dashboard is: on the server
  // the shell's three-panel frame has no Settings → Styling to read, and
  // drew the side panels at other widths than the browser then did.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    // An unknown row name leaves the address first, as on Listings.
    const cleaned = withoutUnknownJobsSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/jobs", search: cleaned, replace: true })
    restoreDashboardPlace(JOBS_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readJobsDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadJobsSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("Jobs", JOBS_SECTION_LABELS[jobsSectionOf(match.search)], matches)] }),
  component: AdminJobsRoute,
  errorComponent: routeErrorComponent(getDashboardErrorMessage),
})

function AdminJobsRoute() {
  return (
    <SiteSettingsProvider>
      <JobsDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
