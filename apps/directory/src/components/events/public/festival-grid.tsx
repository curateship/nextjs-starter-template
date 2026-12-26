import { Link } from "@tanstack/react-router"

import { Card, CardContent } from "@/components/ui/card"
import { festivalEventsText, type PublicFestivalCard } from "@/lib/events/festivals"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { mediaImageSrcSet } from "@/lib/media/image-sizes"
import { cn } from "@/lib/utils"

/**
 * The cards on the Festivals page and in a home page row: the cover, the
 * title, the dates, the summary and how many events. The whole card is the
 * link, the way a guide's is.
 */
export function FestivalGrid({
  festivals,
  columns,
}: {
  festivals: PublicFestivalCard[]
  /** A home page row's own column count. The Festivals page names none. */
  columns?: number
}) {
  return (
    <ul
      // `w-full` because a home page row lines its children up from the left.
      className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-3"))}
      // The site's own gutter from Settings → Styling, like every public grid.
      style={{ gap: pageGutter }}
    >
      {festivals.map((festival) => (
        <li key={festival.id}>
          <Card
            className={cn(
              `relative h-full w-full ${publicCardHover}`,
              // The cover runs to the card's edges, so it keeps no padding above.
              festival.coverImage && "pt-0"
            )}
          >
            {festival.coverImage ? (
              <img
                src={festival.coverImage}
                srcSet={mediaImageSrcSet(festival.coverImage)}
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                alt=""
                loading="lazy"
                className="aspect-[3/2] w-full object-cover"
              />
            ) : null}
            <CardContent className="grid gap-1">
              <h3 className="text-lg leading-snug font-semibold wrap-anywhere">
                <Link
                  to="/festivals/$slug"
                  params={{ slug: festival.slug }}
                  className={`after:absolute after:inset-0 ${focusRing}`}
                >
                  {festival.title}
                </Link>
              </h3>
              <p className="text-sm font-medium">{festival.dates}</p>
              {festival.summary ? (
                <p className="line-clamp-3 text-sm text-muted-foreground">{festival.summary}</p>
              ) : null}
              <p className="pt-2 text-sm text-muted-foreground">{festivalEventsText(festival.events)}</p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}
