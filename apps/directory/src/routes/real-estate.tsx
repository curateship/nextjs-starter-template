import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { RealEstateBrowse } from "@/components/real-estate/public/real-estate-browse"
import type { RealEstateListLink } from "@/components/real-estate/public/real-estate-cards"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadOpenRealEstate } from "@/lib/api/real-estate/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { readRealEstatePageSearch } from "@/lib/real-estate/real-estate-page"

/**
 * The Real estate page (task real-estate/01, Parts 1 and 15 to 17): the
 * site's active properties behind two tabs, For sale first, with a search bar,
 * filters, an order and a map. A property leaves by itself the moment its days
 * end. The page follows its own on/off switch on the Pages screen.
 *
 * Every filter lives in the address, so a narrowed page can be sent to
 * somebody and survives a reload.
 */
export const Route = createFileRoute("/real-estate")({
  validateSearch: readRealEstatePageSearch,
  loaderDeps: ({ search }) => readRealEstatePageSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/real-estate"), loadOpenRealEstate(deps)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(
      directoryTitle(loaderData.deal === "rent" ? "Real estate for rent" : "Real estate", name),
      directoryDescription(`Places for sale and for rent on ${name}.`)
    )
  },
  component: RealEstateRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const exact = { exact: true }

/** A link that stays on this page with a new address. */
const ListLink: RealEstateListLink = ({ search, ...props }) => (
  <Link to="/real-estate" search={search} activeOptions={exact} {...props} />
)

function RealEstateRoute() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()

  return (
    <RealEstateBrowse
      data={data}
      search={search}
      path="/real-estate"
      title="Real estate"
      intro={`Places for sale and for rent on ${data.site.name}.`}
      crumbs={<DirectoryBreadcrumbs inBand crumbs={[{ label: data.site.name, home: true }, { label: "Real estate" }]} />}
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
