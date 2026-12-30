import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { TrackerBrowse, type TrackerListLink } from "@/components/city-tracker/public/tracker-browse"
import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { loadTrackerPage } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { readTrackerPageSearch } from "@/lib/city-tracker/city-tracker-page"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"

/**
 * The City tracker page (task city-tracker/01, Parts 8 and 33 to 38): what is
 * opening, open, going up and closing, under a heading each, with this month's
 * numbers, a search bar, filters and an order. It follows its own switch on
 * the Pages screen, and starts off.
 *
 * Everything picked lives in the address, so a narrowed page can be sent to
 * somebody and survives a reload.
 */
export const Route = createFileRoute("/city-tracker")({
  validateSearch: readTrackerPageSearch,
  loaderDeps: ({ search }) => readTrackerPageSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerPage(deps)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(directoryTitle("City tracker", name), directoryDescription(`${INTRO} On ${name}.`))
  },
  component: TrackerRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const INTRO = "What is opening, closing and under construction."

const exact = { exact: true }

/** A link that stays on this page with a new address. */
const ListLink: TrackerListLink = ({ search, ...props }) => (
  <Link to="/city-tracker" search={search} activeOptions={exact} {...props} />
)

function TrackerRoute() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <TrackerBrowse
      data={data}
      search={search}
      path="/city-tracker"
      title="City tracker"
      intro={INTRO}
      crumbs={<DirectoryBreadcrumbs inBand crumbs={[{ label: data.site.name, home: true }, { label: "City tracker" }]} />}
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
