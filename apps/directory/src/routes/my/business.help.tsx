import { createFileRoute } from "@tanstack/react-router"

import { BusinessHelp } from "@/components/my-dashboard/business-pages"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getMyDashboardErrorMessage, loadHelpPage } from "@/lib/api/my-dashboard/my-dashboard"

export const Route = createFileRoute("/my/business/help")({
  loader: () => loadHelpPage(),
  component: HelpRoute,
  errorComponent: routeErrorComponent(getMyDashboardErrorMessage),
})

function HelpRoute() {
  return <BusinessHelp help={Route.useLoaderData()} />
}
