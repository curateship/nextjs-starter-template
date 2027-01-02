import { createFileRoute } from "@tanstack/react-router"

import { MemberCodes } from "@/components/my-dashboard/member-codes"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMyDealCodes } from "@/lib/api/my-dashboard/member"

export const Route = createFileRoute("/my/_member/codes")({
  loader: loadMyDealCodes,
  head: async ({ matches }) => ({ meta: [await titleHere("Deal codes", matches)] }),
  component: MemberCodesRoute,
  errorComponent: routeErrorComponent(() => "Your deal codes could not be read. Please try again."),
})

function MemberCodesRoute() {
  return <MemberCodes codes={Route.useLoaderData()} />
}
