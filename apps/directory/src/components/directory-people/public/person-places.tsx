import * as React from "react"
import { Link } from "@tanstack/react-router"
import { NavigationIcon } from "lucide-react"

import { PinMap } from "@/components/directory/public/pin-map"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { PublicPlace } from "@/lib/api/directory-people/public"
import { googleMapsDirectionsUrl, listingHoursStatus } from "@/lib/directory/listing-details"
import { peopleMarkerIcon } from "@/lib/directory-people/people-map"
import { wallClockAt } from "@/lib/events/event-time"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * "Where to find them" (task people/01, Part 29): one box per place, with the
 * hours called the place's own. For somebody off the lists it reads "Where
 * they worked" and says no hours and no way there.
 *
 * A closed place shows its name and that it closed. The day and the time are
 * the site's, worked out in the browser, because the page can have been drawn
 * a few minutes ago.
 */
export function PersonPlaces({
  places,
  timeZone,
  left,
  mapKey,
}: {
  places: PublicPlace[]
  timeZone: string
  left: boolean
  mapKey: string | null
}) {
  const [now, setNow] = React.useState<string | null>(null)
  React.useEffect(() => {
    const timer = window.setTimeout(() => setNow(wallClockAt(timeZone, new Date())), 0)
    return () => window.clearTimeout(timer)
  }, [timeZone])
  // Kept between renders, because the map is drawn again whenever its pins are new ones.
  const pins = React.useMemo(
    () =>
      places.flatMap((place) =>
        place.latitude === null || place.longitude === null
          ? []
          : [{ id: place.id, title: place.name, latitude: place.latitude, longitude: place.longitude, address: place.address }]
      ),
    [places]
  )
  if (!places.length) return null

  return (
    <Card>
      <CardContent className="grid gap-4">
        <h2 className="text-lg font-semibold">{left ? "Where they worked" : "Where to find them"}</h2>
        <ul className="grid divide-y">
          {places.map((place) => (
            <li key={place.id} className="py-3.5 first:pt-0 last:pb-0">
              <Place place={place} now={now} left={left} />
            </li>
          ))}
        </ul>
        {mapKey && !left && pins.length ? (
          <PinMap
            apiKey={mapKey}
            pins={pins}
            notice={null}
            emptyText=""
            failedText="The map could not be loaded."
            regionLabel={pins.length === 1 ? `Map of ${pins[0]!.title}` : "Map of their places"}
            groupLabel="Places on this map"
            pinLabel={(pin) => pin.title}
            pinIcon={() => peopleMarkerIcon(1)}
            renderCard={(pin) => (
              <Card className="gap-1 py-3 pr-12 pl-4">
                <p className="text-sm font-semibold wrap-anywhere">{pin.title}</p>
                {pin.address ? <p className="text-sm text-muted-foreground wrap-anywhere">{pin.address}</p> : null}
              </Card>
            )}
            small
          />
        ) : null}
      </CardContent>
    </Card>
  )
}

function Place({ place, now, left }: { place: PublicPlace; now: string | null; left: boolean }) {
  const status = place.hours && now ? listingHoursStatus(place.hours, now) : null
  const directions = left || place.closed ? null : directionsUrl(place)
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="grid min-w-0 gap-1 text-sm">
        <h3 className="text-base font-semibold wrap-anywhere">
          {place.slug ? (
            <Link
              to="/directory/$slug"
              params={{ slug: place.slug }}
              className={cn("rounded-sm underline-offset-4 hover:underline", focusRing)}
            >
              {place.name}
            </Link>
          ) : (
            place.name
          )}
        </h3>
        {place.closed ? <p className="text-muted-foreground">Permanently closed</p> : null}
        {place.address ? <p className="text-muted-foreground wrap-anywhere">{place.address}</p> : null}
        {status ? (
          <>
            <p className={cn(status.startsWith("Open") ? "font-medium text-green-800 dark:text-green-400" : "text-muted-foreground")}>
              {status}
            </p>
            {/* The place's hours, never the person's own. */}
            <p className="text-muted-foreground wrap-anywhere">Hours of {place.name}</p>
          </>
        ) : null}
      </div>
      {directions ? (
        <Button asChild variant="outline">
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={`Directions to ${place.name}`}
          >
            <NavigationIcon aria-hidden="true" />
            Directions
          </a>
        </Button>
      ) : null}
    </div>
  )
}

/** By its pin when it has one, else by the address somebody typed. A name alone finds the wrong place. */
function directionsUrl(place: PublicPlace): string | null {
  if (place.latitude !== null && place.longitude !== null) {
    return googleMapsDirectionsUrl({ latitude: place.latitude, longitude: place.longitude })
  }
  return place.address
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${place.name}, ${place.address}`)}`
    : null
}
