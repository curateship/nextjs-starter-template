import { createFileRoute } from "@tanstack/react-router"

import { BusinessPeople } from "@/components/my-dashboard/business-pages"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getOwnerDeskErrorMessage, loadMyPurchases } from "@/lib/api/my-dashboard/owner"

export const Route = createFileRoute("/my/business/people")({
  loader: () => loadMyPurchases(),
  component: PeopleRoute,
  errorComponent: routeErrorComponent(getOwnerDeskErrorMessage),
})

function PeopleRoute() {
  return <BusinessPeople purchases={Route.useLoaderData()} />
}
