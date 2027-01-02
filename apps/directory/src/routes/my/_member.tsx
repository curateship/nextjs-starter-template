import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { MemberLayout } from "@/components/my-dashboard/member-layout"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getMyDashboardErrorMessage, loadMyFrame } from "@/lib/api/my-dashboard/my-dashboard"
import { useAppName } from "@/lib/branding"

export const Route = createFileRoute("/my/_member")({
  staleTime: 60_000,
  gcTime: 0,
  loader: loadMyFrame,
  component: MemberRoute,
  errorComponent: routeErrorComponent(getMyDashboardErrorMessage),
})

const my = getRouteApi("/my")

function MemberRoute() {
  return <MemberLayout user={my.useLoaderData().user} siteName={useAppName()} frame={Route.useLoaderData()} />
}
