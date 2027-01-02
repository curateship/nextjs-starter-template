import { createFileRoute } from "@tanstack/react-router"

import { BusinessPromote } from "@/components/my-dashboard/business-pages"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getOwnerDeskErrorMessage, loadPromote } from "@/lib/api/my-dashboard/owner"

export const Route = createFileRoute("/my/business/promote")({
  // Another owner may have bought the last spot since.
  staleTime: 0,
  loader: () => loadPromote(),
  component: PromoteRoute,
  errorComponent: routeErrorComponent(getOwnerDeskErrorMessage),
})

function PromoteRoute() {
  return <BusinessPromote promote={Route.useLoaderData()} />
}
