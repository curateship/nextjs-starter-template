import { createFileRoute } from "@tanstack/react-router"

import { DatingWorkspace, type DatingSearch } from "@/components/dating/dating-workspace"
import { useProfileSwitch } from "@/components/dating/profile-switch"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadDatingDashboard } from "@/lib/api/dating/dashboard"
import { readDatingPageForRoute } from "@/lib/api/dating/page"
import { loadSavedViews } from "@/lib/api/saved-views"
import { DATING_SAVED_VIEW_KIND } from "@/lib/dating/lead-views"
import { readLeadView } from "@/lib/dating/leads"
import { datingErrorMessage } from "@/lib/dating/errors"
import { GOOGLE_RETURNS } from "@/lib/dating/options"
import { readOneOf } from "@/lib/nav/list-search"
import { savedViewScreen } from "@/lib/saved-views"

/** Ids are ours, so anything that is not a short plain id is dropped. */
function id(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9-]{1,40}$/.test(value) ? value : undefined
}

/**
 * The Dating dashboard: the summary, every lead and its status, and the open
 * lead's profile with the chat under it. In the address: the list's view
 * (`readLeadView`: the tab, the search, the filters and the sort),
 * `?open=<id>`, what is open on the right, and `?google=`, how coming back
 * from Google Calendar's screen went, which opens the left ⋮ at General.
 *
 * The open profile's left page loads with it, so the whole dashboard is drawn
 * on the first paint and another profile swaps in whole, with no page reload
 * (`useProfileSwitch`).
 */
export const Route = createFileRoute("/_authenticated/admin/dating")({
  validateSearch: (search: Record<string, unknown>): DatingSearch => ({
    ...readLeadView(search),
    open: id(search.open),
    google: readOneOf(search.google, GOOGLE_RETURNS),
  }),
  loader: async () => {
    // The views are the open profile's, so they wait for the dashboard to say which that is.
    const [dashboard, page] = await Promise.all([loadDatingDashboard(), readDatingPageForRoute()])
    const views = await loadSavedViews(savedViewScreen(DATING_SAVED_VIEW_KIND, dashboard.profile.id))
    return { dashboard, views, page }
  },
  errorComponent: routeErrorComponent(datingErrorMessage),
  component: DatingRoute,
})

function DatingRoute() {
  const { loaded, search, switchProfile } = useProfileSwitch(Route.useLoaderData(), Route.useSearch())
  const { dashboard, views, page } = loaded
  // A new profile is a new dashboard: nothing held for the last one carries over.
  return <DatingWorkspace key={dashboard.profile.id} initial={dashboard} views={views} initialPage={page} search={search} onSwitch={switchProfile} />
}
