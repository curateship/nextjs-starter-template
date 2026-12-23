import { createFileRoute } from "@tanstack/react-router"

import { MyApplications } from "@/components/jobs/my-applications"
import { routeErrorComponent } from "@/components/shell/route-error"
import { loadMyApplications } from "@/lib/api/jobs/public"

/**
 * The jobs a signed-in account applied to on this site. Like Saved listings it
 * is a member page, reached from the member left menu, which is Settings data.
 */
export const Route = createFileRoute("/_authenticated/my-applications")({
  loader: loadMyApplications,
  component: MyApplicationsRoute,
  errorComponent: routeErrorComponent(() => "Your applications could not be read. Please try again."),
})

function MyApplicationsRoute() {
  const { applications, jobsOn } = Route.useLoaderData()
  return <MyApplications applications={applications} jobsOn={jobsOn} />
}
