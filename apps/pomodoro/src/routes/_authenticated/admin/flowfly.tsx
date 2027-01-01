import { createFileRoute } from "@tanstack/react-router"

import { FlowflyDashboard } from "@/components/pomodoro/flowfly/flowfly-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getFlowflyErrorMessage } from "@/lib/api/pomodoro/flowfly"
import { restoreDashboardPlace } from "@/lib/layout/dashboard-place"
import { loadFlowfly } from "@/lib/pomodoro/flowfly-load"
import { FLOWFLY_PLACE_KEY } from "@/lib/pomodoro/flowfly-page"
import { flowflyTabOf, readFlowflySearch } from "@/lib/pomodoro/flowfly-search"

/**
 * Flowfly: every Pomodoro admin page as one three-panel dashboard (Tyler,
 * 13 Nov 2026: "consolidate and combine all of the app's dashboard into one
 * 3 panel dashboard"). `src/lib/pomodoro/flowfly-search.ts` says what each
 * address key means; `workspace/docs/admin-dashboard.md` says what each panel
 * holds.
 */
export const Route = createFileRoute("/_authenticated/admin/flowfly")({
  // Drawn in the browser only, as every three-panel dashboard is: the server
  // can't read the panel widths or the last place kept there.
  ssr: false,
  beforeLoad: ({ search, location, matches, cause }): void => {
    restoreDashboardPlace(FLOWFLY_PLACE_KEY, { search, location, matches, cause })
  },
  validateSearch: readFlowflySearch,
  // Everything except what is open on the right, which reads itself, and the
  // setting the left ⋮ opens on, so neither reads the list underneath again.
  loaderDeps: ({ search: { open: _open, member: _member, settings: _settings, ...rest } }) => rest,
  loader: ({ deps }) => loadFlowfly(deps, flowflyTabOf(deps)),
  component: FlowflyRoute,
  errorComponent: routeErrorComponent(getFlowflyErrorMessage),
})

function FlowflyRoute() {
  return <FlowflyDashboard search={Route.useSearch()} loaded={Route.useLoaderData()} />
}
