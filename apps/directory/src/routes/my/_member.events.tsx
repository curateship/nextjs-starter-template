import { createFileRoute } from "@tanstack/react-router"

import { MemberSignUps } from "@/components/my-dashboard/member-sign-ups"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMySignUps } from "@/lib/api/my-dashboard/member"

export const Route = createFileRoute("/my/_member/events")({
  loader: loadMySignUps,
  head: async ({ matches }) => ({ meta: [await titleHere("Event sign-ups", matches)] }),
  component: MemberSignUpsRoute,
  errorComponent: routeErrorComponent(() => "Your event sign-ups could not be read. Please try again."),
})

function MemberSignUpsRoute() {
  return <MemberSignUps {...Route.useLoaderData()} />
}
