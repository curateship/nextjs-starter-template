import { createFileRoute, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { DirectoryPagination } from "@/components/directory/public/directory-pagination"
import { RealEstatePlainHero, SoldRealEstateCards } from "@/components/real-estate/public/real-estate-cards"
import { Card, CardContent } from "@/components/ui/card"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadSoldRealEstate } from "@/lib/api/real-estate/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { readPage } from "@/lib/nav/list-search"

/**
 * Recently sold, at /real-estate/sold (task real-estate/01, Part 23): the
 * properties marked sold or rented with "Show it as Sold on the site" ticked,
 * newest first, for 12 months. It shows no price. It follows the Real estate
 * page's on/off switch.
 */

type SoldSearch = { page?: number }

const readSearch = (search: Record<string, unknown>): SoldSearch => {
  const page = readPage(search.page)
  return page ? { page } : {}
}

export const Route = createFileRoute("/real-estate_/sold")({
  validateSearch: readSearch,
  loaderDeps: ({ search }) => readSearch(search),
  loader: async ({ deps }) => {
    const [, data] = await Promise.all([requirePageVisible("/real-estate"), loadSoldRealEstate(deps.page)])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(
      directoryTitle("Recently sold and rented", name),
      directoryDescription(`Properties sold and rented on ${name} in the last 12 months.`)
    )
  },
  component: SoldRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function SoldRoute() {
  const { site, properties, total, page, pageSize } = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <RealEstatePlainHero
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[{ label: site.name, home: true }, { label: "Real estate", realEstate: true }, { label: "Recently sold" }]}
            />
          }
          title="Recently sold and rented"
          intro={`Sold and rented on ${site.name} in the last 12 months.`}
        />
      }
    >
      {properties.length ? (
        <SoldRealEstateCards properties={properties} />
      ) : (
        <Card>
          <CardContent className="py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              {total ? "There are no properties on this page." : "Nothing has been shown as sold or rented yet."}
            </p>
          </CardContent>
        </Card>
      )}
      <DirectoryPagination
        page={page}
        pageSize={pageSize}
        total={total}
        hrefForPage={(next) => (next > 1 ? `/real-estate/sold?page=${next}` : "/real-estate/sold")}
        label="Sold property pages"
      />
    </DirectoryFrame>
  )
}
