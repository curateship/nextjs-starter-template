import { createFileRoute } from "@tanstack/react-router"

import { MyListings } from "@/components/directory/my-listings"
import { routeErrorComponent } from "@/components/shell/route-error"
import {
  getClaimErrorMessage,
  loadMyListings,
} from "@/lib/api/directory/claims"
import { loadFeaturedOnSale } from "@/lib/api/directory/featured"
import { titleHere } from "@/lib/api/directory/page-title"
import { loadDirectoryIsOn } from "@/lib/api/directory/saves"
import { loadMyPersonPages } from "@/lib/api/directory-people/claims"
import { loadMyListingEvents } from "@/lib/api/events/submissions"
import { loadMyListingJobs } from "@/lib/api/jobs/owner"
import { loadMyListingProperties } from "@/lib/api/real-estate/owner"
import { loadMyListingDeals } from "@/lib/api/promotions/owner"

/**
 * The listings, and the pages about a person, that a signed-in account looks after.
 *
 * A member route, not an admin one, and it answers on **every** host — which
 * matters more than it looks. The session cookie belongs to one host, and an
 * owner signs in from the claim button on the site's own address, so their
 * session is that site's. Somebody sent to the deployment's address instead
 * would arrive signed out.
 *
 * The list itself is by account rather than by site, so an owner who looks
 * after a café on one site and a shop on another sees both here, each with its
 * site named — wherever they happen to open it.
 *
 * It is reached from the member sidebar, which is Settings data rather than
 * code: nothing here has to be registered anywhere for the link to exist.
 */
type MyListingsSearch = {
  featured_session?: string
  featured_checkout?: "cancelled"
  /** The job whose applicants are open. The email about an application links to it. */
  applicants?: string
  /** The property whose enquiries, viewings or rental applications are open. Their emails link to each. */
  enquiries?: string
  viewings?: string
  applications?: string
}

const readId = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9-]{1,36}$/.test(value) ? value : undefined)

export const Route = createFileRoute("/_authenticated/my-listings")({
  validateSearch: (search: Record<string, unknown>): MyListingsSearch => ({
    featured_session:
      typeof search.featured_session === "string" &&
      /^cs_(?:test_|live_)?[A-Za-z0-9]+$/.test(search.featured_session)
        ? search.featured_session
        : undefined,
    featured_checkout: search.featured_checkout === "cancelled" ? "cancelled" : undefined,
    applicants: readId(search.applicants),
    enquiries: readId(search.enquiries),
    viewings: readId(search.viewings),
    applications: readId(search.applications),
  }),
  loader: async () => {
    const [listings, ownerEvents, ownerDeals, ownerJobs, ownerProperties, onSale, people] = await Promise.all([
      loadMyListings(),
      loadMyListingEvents(),
      loadMyListingDeals(),
      loadMyListingJobs(),
      loadMyListingProperties(),
      loadFeaturedOnSale(),
      loadMyPersonPages(),
    ])
    // Only an empty page has a use for the way to the directory.
    const directoryOn = !listings.length && !people.pages.length && (await loadDirectoryIsOn())
    return { listings, ownerEvents, ownerDeals, ownerJobs, ownerProperties, onSale, people, directoryOn }
  },
  head: async ({ matches }) => ({ meta: [await titleHere("My listings", matches)] }),
  component: MyListingsRoute,
  errorComponent: routeErrorComponent(getClaimErrorMessage),
})

function MyListingsRoute() {
  const { listings, ownerEvents, ownerDeals, ownerJobs, ownerProperties, onSale, people, directoryOn } = Route.useLoaderData()
  return (
    <MyListings
      listings={listings}
      ownerEvents={ownerEvents}
      ownerDeals={ownerDeals}
      ownerJobs={ownerJobs}
      ownerProperties={ownerProperties}
      people={people}
      onSale={onSale}
      directoryOn={directoryOn}
      checkout={Route.useSearch()}
    />
  )
}
