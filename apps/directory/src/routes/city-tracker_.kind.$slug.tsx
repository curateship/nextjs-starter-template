import type * as React from "react"
import { createFileRoute, Link } from "@tanstack/react-router"

import { TrackerBrowse } from "@/components/city-tracker/public/tracker-browse"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { MissingRecord } from "@/components/directory/public/missing-record"
import { loadTrackerKindPage } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { forwardOldAddress } from "@/lib/api/directory/old-addresses"
import { readTrackerPageSearch, type TrackerPageSearch } from "@/lib/city-tracker/city-tracker-page"
import { TRACKER_PAGE_LISTED_FROM } from "@/lib/city-tracker/tracker-fields"
import { missingHead } from "@/lib/directory/missing-record"
import { directoryDescription, directoryHead, directoryTitle, orNotListed } from "@/lib/directory/public-seo"

/**
 * One kind's page, such as `/city-tracker/kind/condos` (task city-tracker/01,
 * Part 40): the City tracker page with the kind picked, under the kind's own
 * name and introduction. With fewer than three places it opens and asks search
 * engines not to list it. A renamed kind's old address forwards.
 */
export const Route = createFileRoute("/city-tracker_/kind/$slug")({
  validateSearch: readTrackerPageSearch,
  loaderDeps: ({ search }) => readTrackerPageSearch(search),
  loader: async ({ params, deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerKindPage(params.slug, deps)])
    if (!data?.kind) return forwardOldAddress("tracker-kind", params.slug)
    return { ...data, kind: data.kind }
  },
  head: ({ loaderData, match }) => {
    if (!loaderData) return missingHead(match)
    const { kind, site, pageTotal } = loaderData
    return orNotListed(
      pageTotal >= TRACKER_PAGE_LISTED_FROM,
      directoryHead(
        directoryTitle(kind.pluralName, "City tracker", site.name),
        directoryDescription(kind.intro, `${kind.pluralName} opening, closing and under construction on ${site.name}.`)
      )
    )
  },
  component: TrackerKindRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
  notFoundComponent: MissingRecord,
})

const exact = { exact: true }

/** A link that stays on this kind's page with a new address. */
function ListLink({ search, ...props }: { search: TrackerPageSearch } & Omit<React.ComponentProps<"a">, "href">) {
  const { slug } = Route.useParams()
  return <Link to="/city-tracker/kind/$slug" params={{ slug }} search={search} activeOptions={exact} {...props} />
}

function TrackerKindRoute() {
  const data = Route.useLoaderData()
  // A kind in the address says nothing here: the page is the kind.
  const { kind: _kind, ...search } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { kind, site } = data

  return (
    <TrackerBrowse
      // Another kind's page starts with its own search box.
      key={kind.slug}
      data={data}
      search={search}
      path={`/city-tracker/kind/${kind.slug}`}
      title={kind.pluralName}
      intro={kind.intro}
      crumbs={
        <DirectoryBreadcrumbs
          inBand
          crumbs={[{ label: site.name, home: true }, { label: "City tracker", cityTracker: true }, { label: kind.pluralName }]}
        />
      }
      ownPage
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
