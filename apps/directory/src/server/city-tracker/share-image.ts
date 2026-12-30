import { and, eq } from "drizzle-orm"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { TrackerKindIcon } from "@/components/city-tracker/tracker-icon"
import { LISTING_SHARE_IMAGE_HEIGHT } from "@/lib/directory/listing-share-image"
import { standingLabel, TRACKER_STATUS_COLORS, type TrackerIcon } from "@/lib/city-tracker/tracker-fields"
import { trackerShareImagePath } from "@/lib/city-tracker/tracker-share-image"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { PERSON_SHARE_PHOTO_WIDTH, renderSideShareImage } from "@/lib/directory-people/person-share-image"
import type { enforceRateLimit } from "@/server/auth/rate-limit"
import { placesOnSite } from "@/server/city-tracker/access"
import { readTrackerPlaces } from "@/server/city-tracker/places"
import { trackerShareVersion } from "@/server/city-tracker/public"
import { trackerIsPublic } from "@/server/city-tracker/public-lists"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { trackerToday } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { photoForShareImage, readStoredPhoto } from "@/server/directory-people/share-image"
import type { VisitorSite } from "@/server/directory/public"
import { publicShareImageResponse } from "@/server/directory/share-image"

const ICON_SIZE = 200

/** The kind's own icon in the middle of the colour, as a picture inside the picture. */
const drawnIcon = (icon: TrackerIcon) => (color: string) =>
  `<svg x="${(PERSON_SHARE_PHOTO_WIDTH - ICON_SIZE) / 2}" y="${(LISTING_SHARE_IMAGE_HEIGHT - ICON_SIZE) / 2}" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24" color="${color}">${renderToStaticMarkup(createElement(TrackerKindIcon, { icon }))}</svg>`

/**
 * The drawn picture for sharing a place, at /city-tracker/share-image/<address>
 * (task city-tracker/01, Part 44): the photo or the kind's icon on the
 * status's colour, with the status, the name and the date. Drawn only while
 * the City tracker page is open to everyone. A photo that can't be read gives
 * way to the icon.
 */
export function trackerShareImageResponse(input: {
  request: Request
  site: VisitorSite | null
  slug: string
  requestAddress: string
  database?: CustomShellDb
  limit?: typeof enforceRateLimit
  readPhoto?: typeof readStoredPhoto
}): Promise<Response> {
  const readPhoto = input.readPhoto ?? readStoredPhoto
  return publicShareImageResponse({
    ...input,
    kind: "tracker-place",
    path: trackerShareImagePath,
    read: async (site, slug, database = db) => {
      if (!(await trackerIsPublic(site.id, database))) return null
      const today = await trackerToday(site.id, database)
      const [place] = await readTrackerPlaces(site.id, and(placesOnSite(site.id), eq(cityTrackerPlaces.slug, slug)), today, database, {
        limit: 1,
      })
      if (!place) return null
      const photo = place.photo
        ? await readPhoto(place.photo)
            .then((data) => (data ? photoForShareImage(data, place.photoFocus) : null))
            .catch(() => null)
        : null
      return {
        svg: renderSideShareImage(
          {
            name: place.name,
            over: standingLabel(place),
            under: standingDateText(place, today),
            color: TRACKER_STATUS_COLORS[place.status ?? "closed"],
            siteName: site.name,
            accentColor: site.accentColor ?? "",
            photo,
          },
          drawnIcon(place.kind?.icon ?? "building")
        ),
        version: trackerShareVersion(site, place, today),
      }
    },
  })
}
