import { and, eq, isNull } from "drizzle-orm"

import { SKY_COVER } from "@/lib/notes/page-cover"
import { db, type CustomShellDb } from "@/server/db"
import { travelTrips } from "@/server/travel/schema"
import { searchPhotos, trackDownload, unsplashEnabled, type UnsplashPhoto } from "@/server/travel/unsplash"

/** Unsplash's search and its "this photo was used" ping. Swapped out in tests. */
export type CoverSource = {
  search: (query: string) => Promise<UnsplashPhoto[]>
  used: (downloadLocation: string) => Promise<void>
}

const unsplash: CoverSource = {
  search: (query) => searchPhotos(query, 1),
  used: trackDownload,
}

/**
 * A new trip's cover (Travel features part 9; Tyler, 3 Nov 2026: "Always, by
 * itself"): the top Unsplash photo of its destination, with the credit
 * Unsplash asks for. Unsplash is told the photo was used before it is set,
 * as its rules ask, the same as picking one by hand. With no destination, no
 * Unsplash, nothing found or anything going wrong, the trip starts on the
 * drawn sky instead (Travel features 6, part 3), and it never stops the trip
 * being made, so this says nothing back. A trip that got a cover some other
 * way in the meantime keeps it.
 */
export async function pickTripCover(
  tripId: string,
  destination: string | null | undefined,
  { database = db, source = unsplashEnabled() ? unsplash : null }: { database?: CustomShellDb; source?: CoverSource | null } = {}
) {
  const photo = await usedPhoto(destination?.trim(), source)
  try {
    await database
      .update(travelTrips)
      .set(photo ? { coverUrl: photo.url, coverCredit: photo.credit, coverImages: [{ url: photo.url, credit: photo.credit }] } : { coverUrl: SKY_COVER })
      .where(and(eq(travelTrips.id, tripId), isNull(travelTrips.coverUrl)))
  } catch {
    // The trip is made already, so it has no cover until one is picked in Trip settings.
  }
}

/** The top photo for the words, once Unsplash knows it was used, or null. */
async function usedPhoto(query: string | undefined, source: CoverSource | null) {
  if (!query || !source) return null
  try {
    const [photo] = await source.search(query)
    if (!photo) return null
    await source.used(photo.downloadLocation)
    return photo
  } catch {
    return null
  }
}
