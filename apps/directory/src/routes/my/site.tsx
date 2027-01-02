import { createFileRoute, redirect } from "@tanstack/react-router"

import { SiteDashboard } from "@/components/my-dashboard/site-dashboard"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadAccountMenu, loadSiteSummary, getMyDashboardErrorMessage } from "@/lib/api/my-dashboard/my-dashboard"
import { titleHere } from "@/lib/api/directory/page-title"

/** The admin's summary page. Anybody else who types the address lands on their own dashboard. */
export const Route = createFileRoute("/my/site")({
  gcTime: 0,
  loader: async () => {
    if (!(await loadAccountMenu()).runsSite) throw redirect({ to: "/my", replace: true })
    return loadSiteSummary()
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Site dashboard", matches)] }),
  component: SiteRoute,
  errorComponent: routeErrorComponent(getMyDashboardErrorMessage),
})

function SiteRoute() {
  return <SiteDashboard summary={Route.useLoaderData()} />
}
