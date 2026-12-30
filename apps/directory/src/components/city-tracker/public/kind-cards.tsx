import { Link } from "@tanstack/react-router"

import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { Card, CardContent } from "@/components/ui/card"
import type { TrackerKindsRowData } from "@/lib/directory/front-page-row-data"
import { trackerPlacesText } from "@/lib/city-tracker/tracker-card"
import { LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { photoFocusStyle } from "@/lib/directory-people/person-photo"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/** A card per kind, drawn as the role cards are (task city-tracker/01, Part 52). */
export function KindCards({ kinds, columns }: { kinds: TrackerKindsRowData["kinds"]; columns?: number }) {
  return (
    <ul
      className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"))}
      style={{ gap: pageGutter }}
    >
      {kinds.map((kind) => (
        <li key={kind.id} className="flex">
          <Card className={`group/card relative w-full pt-0 ${publicCardHover}`}>
            {kind.photo ? (
              <div className="overflow-hidden">
                <img
                  src={kind.photo}
                  srcSet={mediaImageSrcSet(kind.photo)}
                  sizes="(min-width: 1280px) 288px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  alt=""
                  loading="lazy"
                  className="aspect-[3/2] w-full bg-muted object-cover transition-opacity duration-200 group-hover/card:opacity-75"
                  style={photoFocusStyle(kind.photoFocus)}
                />
              </div>
            ) : (
              <div aria-hidden className={cn("flex aspect-[3/2] items-center justify-center", LISTING_TYPE_COLOR_CHIPS[kind.color])}>
                <TrackerKindIcon icon={kind.icon} className="size-1/4" />
              </div>
            )}
            <CardContent className="grid gap-1">
              <h3 className="text-base leading-snug font-medium wrap-break-word">
                <Link
                  to="/city-tracker/kind/$slug"
                  params={{ slug: kind.slug }}
                  search={{}}
                  className={`rounded-sm after:absolute after:inset-0 ${focusRing}`}
                >
                  {kind.pluralName}
                </Link>
              </h3>
              <p className="text-xs text-muted-foreground">{trackerPlacesText(kind.places)}</p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}
