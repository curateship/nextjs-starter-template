import { Link } from "@tanstack/react-router"
import { Building2Icon, HouseIcon } from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import type { ListingRealEstate } from "@/lib/api/directory/public"
import { focusRing } from "@/lib/layout/focus-ring"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"

/**
 * "For sale and for rent": the newest properties posted through a listing, on
 * that listing's own page (task real-estate/01, Part 22), with a link to the
 * rest on the Real estate page. Left out entirely when it has none, so a café
 * has no empty box.
 *
 * Rows, as "What's on here" is, with the property's photo where an event has
 * its day.
 */
export function ListingRealEstateBox({
  properties,
  listingSlug,
}: {
  properties: ListingRealEstate | null
  listingSlug: string
}) {
  if (!properties?.cards.length) return null
  const more = properties.total - properties.cards.length
  // The link opens on the tab the newest one is on, so it never opens on an empty tab.
  const tab = properties.cards[0]!.deal === "rent" ? ("rent" as const) : undefined

  return (
    <Card>
      <CardContent>
        <h2 className="text-lg font-semibold">For sale and for rent</h2>
      </CardContent>
      <ul className="divide-y border-t">
        {properties.cards.map((property) => {
          const Empty = property.building ? Building2Icon : HouseIcon
          return (
            <li key={property.slug} className="relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40">
              {property.image ? (
                <img
                  src={property.image}
                  srcSet={mediaImageSrcSet(property.image)}
                  sizes="64px"
                  alt=""
                  loading="lazy"
                  className="size-12 shrink-0 rounded-md object-cover"
                />
              ) : (
                <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Empty aria-hidden="true" className="size-5 text-muted-foreground/60" />
                </div>
              )}
              <div className="grid min-w-0 flex-1 gap-0.5">
                <h3 className="min-w-0 text-sm font-medium">
                  {/* The whole row is the link. */}
                  <Link
                    to="/real-estate/$slug"
                    params={{ slug: property.slug }}
                    className={`block truncate after:absolute after:inset-0 ${focusRing}`}
                  >
                    {property.title}
                  </Link>
                </h3>
                <p className="truncate text-sm text-muted-foreground">
                  {[property.price, property.specs].filter(Boolean).join(" · ")}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      {more > 0 ? (
        <div className="border-t px-4 py-3">
          <Link
            to="/real-estate"
            search={{ by: listingSlug, tab }}
            className={`rounded-sm text-sm font-medium hover:underline ${focusRing}`}
          >
            See all {properties.total} properties
          </Link>
        </div>
      ) : null}
    </Card>
  )
}
