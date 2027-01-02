import { createFileRoute } from "@tanstack/react-router"

import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { ListingPage } from "@/components/directory/public/listing-page"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { loadDirectoryListing } from "@/lib/api/directory/public"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle, listingPageShareImage } from "@/lib/directory/public-seo"

/**
 * One listing's page (`components/directory/public/listing-page.tsx`).
 *
 * The address is `/directory/<slug>`, and the underscore in this file's name
 * keeps it out from under the browse page — otherwise the browse route would
 * have to render this one inside itself.
 *
 * A closed listing opens like any other. That keeps the link working for
 * everybody who saved it, and it is in no list on the site.
 *
 * Three misses look identical from out here — no such address, a draft, and
 * another site's listing — because the endpoint answers null to all three. A
 * visitor is told the same thing in each case, which is the point: a draft
 * must not be distinguishable from a page that was never written.
 */
type ListingSearch = { claim?: "start" }

export const Route = createFileRoute("/directory_/$slug")({
  validateSearch: (search: Record<string, unknown>): ListingSearch =>
    search.claim === "start" ? { claim: "start" } : {},
  loader: async ({ params }) => {
    // A listing page follows the directory's own switch. Hiding the directory
    // and leaving every listing inside it readable would be the switch not
    // working.
    const [, page] = await Promise.all([
      requirePageVisible("/directory"),
      loadDirectoryListing(params.slug),
    ])

    // An address the record used to have forwards to the one it has now.
    if (!page) return forwardOldAddress("listing", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    return directoryHead(
      directoryTitle(loaderData.listing.title, loaderData.site.name),
      directoryDescription(
        loaderData.listing.metaDescription,
        `${loaderData.listing.title} on ${loaderData.site.name}.`
      ),
      listingPageShareImage({
        featuredImage: loaderData.listing.featuredImage,
        siteUrl: loaderData.site.url,
        slug: loaderData.listing.slug,
        version: loaderData.shareImageVersion,
      })
    )
  },
  component: ListingRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

function ListingRoute() {
  return <ListingPage data={Route.useLoaderData()} startClaimOpen={Route.useSearch().claim === "start"} />
}
