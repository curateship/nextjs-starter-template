import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { RealEstateBrowse } from "@/components/real-estate/public/real-estate-browse"
import type { RealEstateListLink } from "@/components/real-estate/public/real-estate-cards"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadOpenRealEstate } from "@/lib/api/real-estate/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import type { Deal } from "@/lib/real-estate/real-estate-fields"
import { readRealEstatePageSearch, type RealEstatePageSearch } from "@/lib/real-estate/real-estate-page"

/**
 * A neighbourhood's own page of properties at
 * /real-estate/neighbourhood/<address> (task real-estate/01, Part 18): the two
 * tabs and the filters of the Real estate page, already narrowed to one of
 * the site's neighbourhoods.
 *
 * A neighbourhood is a child of the category the site named for them in
 * Settings. A site that named none has no page here, and neither has an
 * address that is not one of its neighbourhoods.
 */

/** The page is the neighbourhood, so the address never holds one of its own. */
function readSearch(search: Record<string, unknown>): RealEstatePageSearch {
  const { area: _area, ...rest } = readRealEstatePageSearch(search)
  return rest
}

const headingFor = (deal: Deal, name: string) => `Homes for ${deal === "rent" ? "rent" : "sale"} in ${name}`

export const Route = createFileRoute("/real-estate_/neighbourhood/$slug")({
  validateSearch: readSearch,
  loaderDeps: ({ search }) => readSearch(search),
  loader: async ({ deps, params }) => {
    const [, data] = await Promise.all([
      requirePageVisible("/real-estate"),
      loadOpenRealEstate({ ...deps, area: params.slug }),
    ])
    if (!data?.area) throw notFound()
    return { ...data, area: data.area }
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { site, area, deal } = loaderData
    return directoryHead(
      directoryTitle(headingFor(deal, area.name), site.name),
      directoryDescription(`Places for sale and for rent in ${area.name} on ${site.name}.`)
    )
  },
  component: NeighbourhoodRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const exact = { exact: true }

function NeighbourhoodRoute() {
  const data = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { slug } = Route.useParams()

  /** A link that stays on this neighbourhood's page with a new address. */
  const ListLink: RealEstateListLink = ({ search: next, ...props }) => (
    <Link to="/real-estate/neighbourhood/$slug" params={{ slug }} search={next} activeOptions={exact} {...props} />
  )

  return (
    <RealEstateBrowse
      data={data}
      search={search}
      path={`/real-estate/neighbourhood/${slug}`}
      title={headingFor(data.deal, data.area.name)}
      intro={`Places for sale and for rent in ${data.area.name} on ${data.site.name}.`}
      crumbs={
        <DirectoryBreadcrumbs
          inBand
          crumbs={[
            { label: data.site.name, home: true },
            { label: "Real estate", realEstate: true },
            { label: data.area.name },
          ]}
        />
      }
      fixedArea
      ListLink={ListLink}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
