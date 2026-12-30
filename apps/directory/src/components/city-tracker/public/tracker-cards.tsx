import { Link } from "@tanstack/react-router"

import { PlaceTag, StatusChip, useSiteToday } from "@/components/city-tracker/public/place-words"
import { SavePlace } from "@/components/city-tracker/public/save-place"
import { TrackerPhoto } from "@/components/city-tracker/tracker-photo"
import type { PublicTrackerCard, TrackerCardList } from "@/lib/city-tracker/tracker-card"
import { cardLabel, standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { publicCardHover } from "@/lib/layout/card-hover"
import { focusRing } from "@/lib/layout/focus-ring"
import { publicGridColumnsClassName } from "@/lib/layout/grid-columns"
import { pageGutter } from "@/lib/layout/shell-gutter"
import { cn } from "@/lib/utils"

/**
 * City tracker places as visitors meet them everywhere on the site (task
 * city-tracker/01, Parts 26 to 29): photo cards, squares or a compact list,
 * whichever the kind or the site picked. The whole card is the link.
 */
export function TrackerCards({
  places,
  style,
  clock,
  columns,
  className,
}: TrackerCardList & {
  /** A home page row's own choice. Left out, four across on a computer. */
  columns?: number
  className?: string
}) {
  const today = useSiteToday(clock)
  if (style === "list") {
    return (
      <ul
        className={cn("grid w-full gap-2.5", publicGridColumnsClassName(columns, "md:grid-cols-2"), className)}
        style={{ columnGap: pageGutter }}
      >
        {places.map((place) => (
          <li key={place.id} className="min-w-0">
            <PlaceRow place={place} today={today} />
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul
      className={cn("grid w-full", publicGridColumnsClassName(columns, "sm:grid-cols-2 lg:grid-cols-4"), className)}
      style={{ gap: pageGutter }}
    >
      {places.map((place) => (
        <li key={place.id} className="min-w-0">
          <PlaceCard place={place} today={today} square={style === "square"} />
        </li>
      ))}
    </ul>
  )
}

/** The words of one card. The date is left out beside a label that says it already. */
function wordsOf(place: PublicTrackerCard, today: string) {
  const tag = cardLabel(place, today)
  return {
    tag,
    when: tag && tag !== "Updated" ? "" : standingDateText(place, today),
    about: [place.kind?.name, place.neighbourhood].filter(Boolean).join(" · "),
  }
}

function PlaceName({ place, className }: { place: PublicTrackerCard; className?: string }) {
  return (
    <h3 className={cn("font-semibold text-balance wrap-anywhere", className)}>
      <Link
        to="/city-tracker/$slug"
        params={{ slug: place.slug }}
        className={cn("rounded-sm after:absolute after:inset-0 group-hover:underline", focusRing)}
      >
        {place.name}
      </Link>
    </h3>
  )
}

function PlaceCard({ place, today, square }: { place: PublicTrackerCard; today: string; square: boolean }) {
  const { tag, when, about } = wordsOf(place, today)
  return (
    <article className={cn("group relative grid gap-2.5", publicCardHover)}>
      <div className="relative">
        <TrackerPhoto
          place={place}
          sizes="(min-width: 1024px) 270px, (min-width: 640px) 50vw, 100vw"
          iconClassName="size-12"
          className={cn("w-full rounded-xl", square ? "aspect-square" : "aspect-[4/3]")}
        />
        <SavePlace placeId={place.id} name={place.name} overlay={Boolean(place.photo)} className="absolute top-1.5 right-1.5" />
      </div>
      <div className="grid justify-items-start gap-1">
        <div className="flex flex-wrap gap-1.5">
          <StatusChip place={place} />
          {tag ? <PlaceTag>{tag}</PlaceTag> : null}
        </div>
        <PlaceName place={place} />
        {about ? <span className="text-sm text-muted-foreground wrap-anywhere">{about}</span> : null}
        {when ? <span className="text-sm">{when}</span> : null}
        {place.fact ? <span className="text-sm text-muted-foreground wrap-anywhere">{place.fact}</span> : null}
      </div>
    </article>
  )
}

/** One place in a line, for the compact list. */
function PlaceRow({ place, today }: { place: PublicTrackerCard; today: string }) {
  const { tag, when, about } = wordsOf(place, today)
  return (
    <article
      className={cn("group relative flex min-w-0 items-start gap-3.5 rounded-xl border bg-card p-3 text-card-foreground", publicCardHover)}
    >
      <TrackerPhoto place={place} sizes="64px" iconClassName="size-7" className="size-16 rounded-lg" />
      <div className="grid min-w-0 flex-1 gap-1">
        <PlaceName place={place} />
        {about ? <span className="text-sm text-muted-foreground wrap-anywhere">{about}</span> : null}
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <StatusChip place={place} />
          {tag ? <PlaceTag>{tag}</PlaceTag> : null}
          {when ? <span className="text-muted-foreground">{when}</span> : null}
        </div>
        {place.fact ? <span className="text-sm text-muted-foreground wrap-anywhere">{place.fact}</span> : null}
      </div>
      <SavePlace placeId={place.id} name={place.name} className="shrink-0" />
    </article>
  )
}
