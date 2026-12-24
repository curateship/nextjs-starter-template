import * as React from "react"
import { createFileRoute, Link, notFound } from "@tanstack/react-router"
import { Building2Icon, HouseIcon } from "lucide-react"

import { DirectoryBreadcrumbs } from "@/components/directory/public/directory-breadcrumbs"
import { DirectoryRouteError } from "@/components/directory/public/directory-error"
import { DirectoryFrame } from "@/components/directory/public/directory-frame"
import { RealEstatePlainHero } from "@/components/real-estate/public/real-estate-cards"
import { useCompareList } from "@/components/real-estate/public/real-estate-compare"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { LoadingRow } from "@/components/ui/loading-row"
import { requirePageVisible } from "@/lib/api/content/pages"
import { loadComparedRealEstate } from "@/lib/api/real-estate/public"
import { directoryDescription, directoryHead, directoryTitle } from "@/lib/directory/public-seo"
import { focusRing } from "@/lib/layout/focus-ring"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { clearCompare, removeFromCompare } from "@/lib/real-estate/real-estate-browser-lists"
import { COMPARE_MOST, COMPARE_ROWS, type ComparedRealEstate } from "@/lib/real-estate/real-estate-compare"
import { DEAL_LABELS } from "@/lib/real-estate/real-estate-fields"
import { cn } from "@/lib/utils"

/**
 * Compare properties, at /real-estate/compare (task real-estate/01, Part 29):
 * the properties this browser ticked, side by side. It follows the Real
 * estate page's on/off switch.
 *
 * The server does not know what was ticked, so it sends the page with nothing
 * in it and the browser asks for its own properties once it is open. A phone
 * shows two at a time and scrolls sideways to the rest. An ended property
 * stays in its place and says so, with no price.
 */
export const Route = createFileRoute("/real-estate_/compare")({
  loader: async () => {
    const [, data] = await Promise.all([requirePageVisible("/real-estate"), loadComparedRealEstate([])])
    if (!data) throw notFound()
    return data
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {}
    const { name } = loaderData.site
    const head = directoryHead(
      directoryTitle("Compare properties", name),
      directoryDescription(`Compare properties on ${name} side by side.`)
    )
    // The page is one browser's own, and empty to everybody else, so it is kept out of search engines.
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex" }] }
  },
  component: CompareRoute,
  // A visitor must never be shown the server's own words for a failure.
  errorComponent: DirectoryRouteError,
})

const noStore = () => () => undefined

function CompareRoute() {
  const { site } = Route.useLoaderData()
  const list = useCompareList()
  // False on the server and for the first browser render, which cannot know what was ticked.
  const inBrowser = React.useSyncExternalStore(
    noStore,
    () => true,
    () => false
  )
  const asked = list.ids.join(",")
  /** Bumped by Try again, so the same properties are read once more. */
  const [attempt, setAttempt] = React.useState(0)
  const [read, setRead] = React.useState<{ asked: string; properties: ComparedRealEstate[]; failed: boolean } | null>(null)

  React.useEffect(() => {
    if (!asked) return
    let current = true
    const ids = asked.split(",")
    loadComparedRealEstate(ids)
      .then((page) => {
        if (!current) return
        const properties = page?.properties ?? []
        setRead({ asked, properties, failed: false })
        // One that is not on this site any more is taken off the list, so the count is right everywhere.
        for (const id of ids) if (!properties.some((property) => property.id === id)) removeFromCompare(id)
      })
      .catch(() => {
        if (current) setRead({ asked, properties: [], failed: true })
      })
    return () => {
      current = false
    }
  }, [asked, attempt])

  // What was read last, in the order ticked. Taking one off needs no new read.
  const properties = list.ids.flatMap((id) => read?.properties.find((property) => property.id === id) ?? [])
  const waiting = !inBrowser || (list.ids.length > 0 && read?.asked !== asked && properties.length < list.ids.length)

  return (
    <DirectoryFrame
      hero={
        <RealEstatePlainHero
          crumbs={
            <DirectoryBreadcrumbs
              inBand
              crumbs={[{ label: site.name, home: true }, { label: "Real estate", realEstate: true }, { label: "Compare" }]}
            />
          }
          title="Compare properties"
          intro={`Up to ${COMPARE_MOST} properties side by side. Tick Compare on a property to add it.`}
        />
      }
    >
      {waiting ? (
        <LoadingRow label="Reading the properties you ticked" />
      ) : read?.failed && !properties.length ? (
        <Note>
          The properties could not be read.
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setRead(null)
              setAttempt((count) => count + 1)
            }}
          >
            Try again
          </Button>
        </Note>
      ) : properties.length ? (
        <>
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {properties.length === 1 ? "1 property" : `${properties.length} properties`}{" "}
              {DEAL_LABELS[properties[0].deal].toLowerCase()}.
              {properties.length === 1 ? " Tick one more to see them side by side." : ""}
            </p>
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to="/real-estate" search={properties[0].deal === "rent" ? { tab: "rent" } : {}}>
                  Add another
                </Link>
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearCompare}>
                Clear
              </Button>
            </div>
          </div>
          <Compared properties={properties} />
        </>
      ) : (
        <Note>
          Nothing is ticked to compare. Tick Compare on up to {COMPARE_MOST} properties and they show here side by side.
          <Button asChild variant="outline" size="sm">
            <Link to="/real-estate">Browse properties</Link>
          </Button>
        </Note>
      )}
    </DirectoryFrame>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full">
      <CardContent className="flex flex-col items-center gap-3 py-6 text-center text-sm text-muted-foreground" role="status">
        {children}
      </CardContent>
    </Card>
  )
}

/**
 * The columns. Every column shares the rows of one grid, so "Bedrooms" sits
 * at the same height in each however long another column's answer runs. A
 * row nobody has an answer for is left out.
 */
function Compared({ properties }: { properties: ComparedRealEstate[] }) {
  const rows = COMPARE_ROWS.filter((row) => properties.some((property) => property[row.key]))
  // The photo, the heading, the rows, and the Remove button.
  const rowCount = rows.length + 3
  return (
    <ul
      aria-label="Properties compared"
      className="grid w-full grid-flow-col auto-cols-[calc(50%-var(--compare-gap)/2)] overflow-x-auto p-px md:auto-cols-fr"
      style={
        {
          "--compare-gap": pageGutter,
          columnGap: pageGutter,
          gridTemplateRows: `repeat(${rowCount}, auto)`,
        } as React.CSSProperties
      }
    >
      {properties.map((property) => {
        const Empty = property.building ? Building2Icon : HouseIcon
        return (
          <li
            key={property.id}
            className="grid grid-rows-subgrid overflow-hidden rounded-xl bg-card text-sm ring-1 ring-foreground/10"
            style={{ gridRow: `span ${rowCount}` }}
          >
            {property.image ? (
              <img
                src={property.image}
                srcSet={mediaImageSrcSet(property.image)}
                sizes="(min-width: 768px) 25vw, 50vw"
                // The title is written under it.
                alt=""
                loading="lazy"
                className="aspect-[3/2] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[3/2] w-full items-center justify-center bg-muted">
                <Empty aria-hidden="true" className="size-8 text-muted-foreground/50" />
              </div>
            )}
            <div className="grid content-start gap-1 p-4">
              {/* An ended property shows no price, whatever it sold or rented for. */}
              {property.ended ? (
                <div>
                  <Badge variant="outline">{property.ended}</Badge>
                </div>
              ) : property.price ? (
                <p className="text-lg leading-tight font-bold wrap-anywhere">{property.price}</p>
              ) : null}
              <h2 className="font-medium wrap-anywhere">
                <Link
                  to="/real-estate/$slug"
                  params={{ slug: property.slug }}
                  className={cn("rounded-sm hover:underline", focusRing)}
                >
                  {property.title}
                </Link>
              </h2>
            </div>
            {rows.map((row) => {
              const answer = property[row.key]
              return (
                <div key={row.key} className="grid content-start gap-0.5 border-t px-4 py-2">
                  <p className="text-xs text-muted-foreground">{row.label}</p>
                  <p className={cn("wrap-anywhere", answer ? "font-medium" : "text-muted-foreground")}>
                    {/* The Units row is there because another column is a building. */}
                    {answer || (row.key === "units" && !property.building ? "Not a building" : "Not said")}
                  </p>
                </div>
              )
            })}
            <div className="border-t px-4 py-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Remove ${property.title}`}
                onClick={() => removeFromCompare(property.id)}
              >
                Remove
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
