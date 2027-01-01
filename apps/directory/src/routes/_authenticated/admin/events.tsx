import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { EventsDashboard } from "@/components/events/events-dashboard/events-dashboard"
import { loadEventsSection } from "@/components/events/events-dashboard/load-section"
import { routeErrorComponent } from "@/components/shell/route-error"
import { dashboardTitle } from "@/lib/api/directory/page-title"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import {
  EVENTS_PLACE_KEY,
  EVENTS_SECTION_LABELS,
  eventsSectionOf,
  readEventsDashboardSearch,
  withoutUnknownEventsSection,
} from "@/lib/events/events-dashboard-search"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"

/**
 * The Events dashboard (task events/37, Part 1): Admin → Events as one
 * three-panel dashboard, as Listings is. `?open=<id>` still opens one event,
 * so every link made to the old Events page keeps working.
 * `src/lib/events/events-dashboard-search.ts` says what the address holds.
 */
export const Route = createFileRoute("/_authenticated/admin/events")({
  // Drawn in the browser only, as the Listings dashboard is: on the server
  // the shell's three-panel frame has no Settings → Styling to read, and
  // drew the side panels at other widths than the browser then did.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    // An unknown row name leaves the address first, as on Listings.
    const cleaned = withoutUnknownEventsSection(search as Record<string, unknown>)
    if (cleaned) throw redirect({ to: "/admin/events", search: cleaned, replace: true })
    restoreDashboardPlace(EVENTS_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readEventsDashboardSearch,
  // Everything except `open`: a record loads itself, so opening one never
  // reads the list underneath again.
  loaderDeps: ({ search: { open: _open, setting: _setting, ...rest } }) => rest,
  loader: ({ deps }) => loadEventsSection(deps),
  head: async ({ match, matches }) => ({ meta: [await dashboardTitle("Events", EVENTS_SECTION_LABELS[eventsSectionOf(match.search)], matches)] }),
  component: AdminEventsRoute,
  errorComponent: routeErrorComponent(getDashboardErrorMessage),
})

function AdminEventsRoute() {
  return (
    <SiteSettingsProvider>
      <EventsDashboard loaded={Route.useLoaderData()} search={Route.useSearch()} />
    </SiteSettingsProvider>
  )
}
