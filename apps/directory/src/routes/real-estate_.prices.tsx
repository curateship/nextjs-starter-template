import { createFileRoute, Link, notFound } from "@tanstack/react-router"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { RealEstatePlainHero } from "@/components/real-estate/public/real-estate-cards"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadTypicalPrices, type TypicalPriceLine } from "@/lib/api/real-estate/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"
import { DEAL_LABELS, DEALS, type Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * Typical prices by area, at /real-estate/prices (task real-estate/01, Part
 * 24): for each neighbourhood and kind, the middle asking price of the
 * properties for sale and the middle monthly rent of the ones for rent, over
 * the last 12 months. A line that would stand on fewer than 5 properties is
 * left out. It follows the Real estate page's on/off switch.
 */
export const Route = createFileRoute("/real-estate_/prices")({
  loader: async () => {
    const [, data] = await Promise.all([requirePageVisible("/real-estate"), loadTypicalPrices()])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    return directoryHead(
      directoryTitle("Typical prices by area", name),
      directoryDescription(`Typical asking prices and monthly rents by neighbourhood on ${name}.`)
    )
  },
  component: PricesRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const PRICE_HEADING: Record<Deal, string> = { sale: "Typical asking price", rent: "Typical rent" }

function PricesRoute() {
  const { site, lines } = Route.useLoaderData()
  const any = DEALS.some((deal) => lines[deal].length > 0)
  return (
    <DirectoryFrame
      hero={
        <RealEstatePlainHero
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[{ label: site.name, home: true }, { label: "Real estate", realEstate: true }, { label: "Typical prices" }]}
            />
          }
          title="Typical prices by area"
          intro={`What homes on ${site.name} were listed for in the last 12 months. These are asking prices, not what anything sold or rented for.`}
        />
      }
    >
      {any ? (
        DEALS.filter((deal) => lines[deal].length).map((deal) => <PriceTable key={deal} deal={deal} lines={lines[deal]} />)
      ) : (
        <Card>
          <CardContent className="py-6">
            <p role="status" className="text-center text-sm text-muted-foreground">
              There are not enough properties yet to say what is typical. An area needs at least 5 of one kind.
            </p>
          </CardContent>
        </Card>
      )}
    </DirectoryFrame>
  )
}

function PriceTable({ deal, lines }: { deal: Deal; lines: TypicalPriceLine[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{DEAL_LABELS[deal]}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Neighbourhood</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead className="text-right">{PRICE_HEADING[deal]}</TableHead>
              <TableHead className="text-right">Properties</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={`${line.neighbourhood}-${line.kind}`}>
                <TableCell className="font-medium">
                  {line.neighbourhoodSlug ? (
                    <Link
                      to="/real-estate/neighbourhood/$slug"
                      params={{ slug: line.neighbourhoodSlug }}
                      search={deal === "rent" ? { tab: "rent" } : {}}
                      className={`-my-1 inline-block rounded-sm py-1 underline underline-offset-4 ${focusRing}`}
                    >
                      {line.neighbourhood}
                    </Link>
                  ) : (
                    line.neighbourhood
                  )}
                </TableCell>
                <TableCell>{line.kind}</TableCell>
                <TableCell className="text-right tabular-nums">{line.typical}</TableCell>
                <TableCell className="text-right tabular-nums">{line.count}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
