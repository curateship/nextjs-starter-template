import { createFileRoute } from "@tanstack/react-router"

import { MyEnquiries } from "@/components/real-estate/my-enquiries"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMyViewingsAndMessages } from "@/lib/api/my-dashboard/member"
import { loadMyEnquiries } from "@/lib/api/real-estate/visitor-forms"

export const Route = createFileRoute("/my/_member/enquiries")({
  loader: async () => {
    const [asked, rest] = await Promise.all([loadMyEnquiries(), loadMyViewingsAndMessages()])
    return { ...asked, ...rest }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("My enquiries", matches)] }),
  component: EnquiriesRoute,
  errorComponent: routeErrorComponent(() => "Your enquiries could not be read. Please try again."),
})

function EnquiriesRoute() {
  return <MyEnquiries {...Route.useLoaderData()} />
}
