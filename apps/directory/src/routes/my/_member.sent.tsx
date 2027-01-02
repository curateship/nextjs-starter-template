import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { MemberSentIn } from "@/components/my-dashboard/member-sent-in"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMySentIn } from "@/lib/api/my-dashboard/member"

export const Route = createFileRoute("/my/_member/sent")({
  loader: loadMySentIn,
  head: async ({ matches }) => ({ meta: [await titleHere("Sent in", matches)] }),
  component: MemberSentInRoute,
  errorComponent: routeErrorComponent(() => "What you sent in could not be read. Please try again."),
})

const my = getRouteApi("/my")

function MemberSentInRoute() {
  const { sentIn, votes } = Route.useLoaderData()
  return <MemberSentIn sentIn={sentIn} votes={votes} email={my.useLoaderData().user.email} />
}
