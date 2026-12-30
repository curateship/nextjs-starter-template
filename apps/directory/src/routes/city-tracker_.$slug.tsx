import { createFileRoute } from "@tanstack/react-router"

import { TrackerPlacePage } from "@/components/city-tracker/public/tracker-place-page"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { loadPublicTrackerPlace } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle, trackerPageShareImage } from "@/lib/directory/public-seo"

/**
 * One place's page at `/city-tracker/<address>` (task city-tracker/01, Part
 * 8). It follows the City tracker page's own switch. No such address, a draft
 * and another site's place all answer the same not-found page, and an address
 * it used to have forwards.
 */
export const Route = createFileRoute("/city-tracker_/$slug")({
  loader: async ({ params }) => {
    const [, page] = await Promise.all([requirePageVisible("/city-tracker"), loadPublicTrackerPlace(params.slug)])
    if (!page) return forwardOldAddress("tracker-place", params.slug)
    return page
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { place, site, shareImageVersion } = loaderData
    return directoryHead(
      directoryTitle(place.name, "City tracker", site.name),
      directoryDescription(place.line),
      trackerPageShareImage({ siteUrl: site.url, slug: place.slug, version: shareImageVersion })
    )
  },
  component: PlaceRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

function PlaceRoute() {
  const data = Route.useLoaderData()
  // Afresh for each place: a photo left open belongs to the page it was opened on.
  return <TrackerPlacePage key={data.place.id} data={data} />
}
