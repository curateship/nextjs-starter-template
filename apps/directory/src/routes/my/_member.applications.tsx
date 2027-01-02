import { createFileRoute } from "@tanstack/react-router"

import { MyApplications } from "@/components/jobs/my-applications"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMyApplications } from "@/lib/api/jobs/public"

/** The jobs a signed-in account applied to on its site. */
export const Route = createFileRoute("/my/_member/applications")({
  loader: loadMyApplications,
  head: async ({ matches }) => ({ meta: [await titleHere("My applications", matches)] }),
  component: ApplicationsRoute,
  errorComponent: routeErrorComponent(() => "Your applications could not be read. Please try again."),
})

function ApplicationsRoute() {
  const { applications, jobsOn } = Route.useLoaderData()
  return <MyApplications applications={applications} jobsOn={jobsOn} />
}
