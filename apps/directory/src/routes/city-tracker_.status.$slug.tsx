import type * as React from "react"
import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { TrackerBrowse } from "@/components/city-tracker/public/tracker-browse"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { loadTrackerStatusPage } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import {
  readTrackerPageSearch,
  statusOfPage,
  TRACKER_STATUS_PAGES,
  type TrackerPageSearch,
} from "@/lib/city-tracker/city-tracker-page"
import { TRACKER_PAGE_LISTED_FROM } from "@/lib/city-tracker/tracker-fields"
import { directoryDescription, directoryHead, directoryTitle, orNotListed } from "@/lib/directory/public-seo"

/**
 * One status's page, such as `/city-tracker/status/opening-soon` (task
 * city-tracker/01, Part 39): the City tracker page with the status picked,
 * under its own title and the introduction from Settings. With fewer than
 * three places it opens and asks search engines not to list it.
 */
export const Route = createFileRoute("/city-tracker_/status/$slug")({
  validateSearch: readTrackerPageSearch,
  loaderDeps: ({ search }) => readTrackerPageSearch(search),
  loader: async ({ params, deps }) => {
    const status = statusOfPage(params.slug)
    if (!status) throw notFound()
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerStatusPage(params.slug, deps)])
    if (!data) throw notFound()
    return { ...data, status }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { status, intro, site, pageTotal } = loaderData
    const { title } = TRACKER_STATUS_PAGES[status]
    return orNotListed(
      pageTotal >= TRACKER_PAGE_LISTED_FROM,
      directoryHead(directoryTitle(title, site.name), directoryDescription(intro))
    )
  },
  component: TrackerStatusRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const exact = { exact: true }

/** A link that stays on this status's page with a new address. */
function ListLink({ search, ...props }: { search: TrackerPageSearch } & Omit<React.ComponentProps<"a">, "href">) {
  const { slug } = Route.useParams()
  return <Link to="/city-tracker/status/$slug" params={{ slug }} search={search} activeOptions={exact} {...props} />
}

function TrackerStatusRoute() {
  const data = Route.useLoaderData()
  // A status in the address says nothing here: the page is the status.
  const { status: _status, built: _built, ...search } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { slug, title } = TRACKER_STATUS_PAGES[data.status]

  return (
    <TrackerBrowse
      // Another status's page starts with its own search box.
      key={slug}
      data={data}
      search={search}
      path={`/city-tracker/status/${slug}`}
      title={title}
      intro={data.intro}
      crumbs={
        <DirectoryBreadcrumbs
          inBand
          crumbs={[{ label: data.site.name, home: true }, { label: "City tracker", cityTracker: true }, { label: title }]}
        />
      }
      status={data.status}
      ownPage
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
