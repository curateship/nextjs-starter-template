import { createFileRoute, getRouteApi } from "@tanstack/react-router"

import { MemberOverview } from "@/components/my-dashboard/member-overview"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadDirectoryIsOn, loadMySaved } from "@/lib/api/directory/saves"
import { loadMyApplications } from "@/lib/api/jobs/public"
import { loadMyOverview } from "@/lib/api/my-dashboard/member"
import { getMemberHomeErrorMessage, loadMemberHomePage } from "@/lib/api/people/member-home"
import { loadMyEnquiries } from "@/lib/api/real-estate/visitor-forms"

export const Route = createFileRoute("/my/_member/")({
  loader: async () => {
    const [home, saved, enquiries, applications, mine, directoryOn] = await Promise.all([
      loadMemberHomePage(),
      loadMySaved(),
      loadMyEnquiries(),
      loadMyApplications(),
      loadMyOverview(),
      loadDirectoryIsOn(),
    ])
    return { home, saved, enquiries: enquiries.enquiries, applications: applications.applications, mine, directoryOn }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Your account", matches)] }),
  component: OverviewRoute,
  errorComponent: routeErrorComponent(getMemberHomeErrorMessage),
})

const my = getRouteApi("/my")
const member = getRouteApi("/my/_member")

function OverviewRoute() {
  const { entries, business } = member.useLoaderData()
  const { home, saved, enquiries, applications, mine, directoryOn } = Route.useLoaderData()
  return (
    <MemberOverview
      home={home}
      saved={saved}
      enquiries={entries.includes("enquiries") ? enquiries : null}
      applications={entries.includes("applications") ? applications : null}
      business={business}
      mine={mine}
      entries={entries}
      directoryOn={directoryOn}
      email={my.useLoaderData().user.email}
    />
  )
}
