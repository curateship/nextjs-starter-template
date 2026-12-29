import { createFileRoute } from "@tanstack/react-router"

import { MyEnquiries } from "@/components/real-estate/my-enquiries"
import { routeErrorComponent } from "@/components/shell/route-error"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadMyEnquiries } from "@/lib/api/real-estate/visitor-forms"

/**
 * The properties a signed-in account asked about on this site (task
 * real-estate/01, Part 33). Like My applications it is a member page, and
 * nothing links to it until an admin adds it to the member left menu, which
 * is Settings data.
 */
export const Route = createFileRoute("/_authenticated/my-enquiries")({
  loader: loadMyEnquiries,
  head: async ({ matches }) => ({ meta: [await titleHere("My enquiries", matches)] }),
  component: MyEnquiriesRoute,
  errorComponent: routeErrorComponent(() => "Your enquiries could not be read. Please try again."),
})

function MyEnquiriesRoute() {
  const { enquiries, propertiesOn } = Route.useLoaderData()
  return <MyEnquiries enquiries={enquiries} propertiesOn={propertiesOn} />
}
