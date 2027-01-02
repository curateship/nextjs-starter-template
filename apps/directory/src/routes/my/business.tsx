import { createFileRoute } from "@tanstack/react-router"

import { BusinessLayout } from "@/components/my-dashboard/business-layout"
import { routeErrorComponent } from "@/components/shell/route-error"
import { getClaimErrorMessage, loadMyListings } from "@/lib/api/directory/claims"
import { loadFeaturedOnSale } from "@/lib/api/directory/featured"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadDirectoryIsOn } from "@/lib/api/directory/saves"
import { loadMyPersonPages } from "@/lib/api/directory-people/claims"
import { loadMyListingEvents } from "@/lib/api/events/submissions"
import { loadMyListingJobs } from "@/lib/api/jobs/owner"
import { loadOwnerDesk } from "@/lib/api/my-dashboard/owner"
import { loadMyListingDeals } from "@/lib/api/promotions/owner"
import { loadMyListingProperties } from "@/lib/api/real-estate/owner"
import { useAppName } from "@/lib/branding"
import { readBusinessSearch } from "@/lib/my-dashboard/entries"

/**
 * The business dashboard: the listings, and the pages about a person, that an
 * account looks after. It took the place of My listings on 2 Jan 2027, and its
 * pages all draw from what is read here.
 */
export const Route = createFileRoute("/my/business")({
  staleTime: 60_000,
  gcTime: 0,
  validateSearch: readBusinessSearch,
  loader: async () => {
    const [listings, events, deals, jobs, properties, onSale, people, desk, directoryOn] = await Promise.all([
      loadMyListings(),
      loadMyListingEvents(),
      loadMyListingDeals(),
      loadMyListingJobs(),
      loadMyListingProperties(),
      loadFeaturedOnSale(),
      loadMyPersonPages(),
      loadOwnerDesk(),
      loadDirectoryIsOn(),
    ])
    return { listings, events, deals, jobs, properties, onSale, people, desk, directoryOn }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("Your business", matches)] }),
  component: BusinessRoute,
  errorComponent: routeErrorComponent(getClaimErrorMessage),
})

function BusinessRoute() {
  return <BusinessLayout data={Route.useLoaderData()} search={Route.useSearch()} siteName={useAppName()} />
}
