import { createFileRoute } from "@tanstack/react-router"

import { WrittenHelp } from "@/components/my-dashboard/written-help"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { getMyDashboardErrorMessage, loadHelpPage } from "@/lib/api/my-dashboard/my-dashboard"

export const Route = createFileRoute("/my/_member/help")({
  loader: () => loadHelpPage(),
  head: async ({ matches }) => ({ meta: [await titleHere("Help", matches)] }),
  component: HelpRoute,
  errorComponent: routeErrorComponent(getMyDashboardErrorMessage),
})

function HelpRoute() {
  return <WrittenHelp help={Route.useLoaderData()} />
}
