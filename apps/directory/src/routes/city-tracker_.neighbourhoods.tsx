import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { PublicTitleBand } from "@/components/shared/public-title-band"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { loadTrackerNeighbourhoods } from "@/lib/api/city-tracker/public"
import { requirePageVisible } from "@/lib/api/content/pages"
import { NEIGHBOURHOODS_FROM } from "@/lib/city-tracker/tracker-numbers"
import { directoryDescription, directoryHead, directoryTitle, orNotListed } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"

/**
 * The busiest neighbourhoods, at `/city-tracker/neighbourhoods` (task
 * city-tracker/01, Part 43): what opened and closed over the last 12 months
 * and what is being built today, busiest first. A site with no neighbourhoods
 * has no such page.
 */
export const Route = createFileRoute("/city-tracker_/neighbourhoods")({
  loader: async () => {
    const [, data] = await Promise.all([requirePageVisible("/city-tracker"), loadTrackerNeighbourhoods()])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { site, rows } = loaderData
    return orNotListed(
      rows.length >= NEIGHBOURHOODS_FROM,
      directoryHead(
        directoryTitle("Busiest neighbourhoods", "City tracker", site.name),
        directoryDescription(`Where the most is opening, closing and being built, by neighbourhood, on ${site.name}.`)
      )
    )
  },
  component: NeighbourhoodsRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

function NeighbourhoodsRoute() {
  const { site, rows } = Route.useLoaderData()
  return (
    <DirectoryFrame
      hero={
        <PublicTitleBand
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[{ label: site.name, home: true }, { label: "City tracker", cityTracker: true }, { label: "Busiest neighbourhoods" }]}
            />
          }
          title="Busiest neighbourhoods"
          intro="Where the most is opening, closing and going up."
        />
      }
    >
      <Card>
        <CardContent className="grid gap-4">
          {rows.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="max-sm:px-2!">Neighbourhood</TableHead>
                  <TableHead className="text-right max-sm:px-2">Opened</TableHead>
                  <TableHead className="text-right max-sm:px-2">Closed</TableHead>
                  <TableHead className="text-right max-sm:px-2! max-sm:whitespace-normal">Being built</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.slug}>
                    <TableCell className="font-medium whitespace-normal max-sm:px-2!">
                      <Link
                        to="/city-tracker"
                        search={{ area: row.slug }}
                        className={`-my-1 inline-block rounded-sm py-1 underline underline-offset-4 ${focusRing}`}
                      >
                        {row.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums max-sm:px-2">{row.opened}</TableCell>
                    <TableCell className="text-right tabular-nums max-sm:px-2">{row.closed}</TableCell>
                    <TableCell className="text-right tabular-nums max-sm:px-2!">{row.beingBuilt}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p role="status" className="py-4 text-center text-sm text-muted-foreground">
              Nothing has opened or closed in a neighbourhood in the last 12 months.
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Opened and closed count the last 12 months. Being built is today. Only places tracked on {site.name}.
          </p>
        </CardContent>
      </Card>
    </DirectoryFrame>
  )
}
