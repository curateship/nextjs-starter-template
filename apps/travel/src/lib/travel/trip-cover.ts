import { MAX_COVER_IMAGES, SKY_COVER } from "@/lib/notes/page-cover"
import type { PhotoCredit } from "@/lib/travel/rules"

/** One of a trip's own cover pictures, with its credit when it came from Unsplash. */
export type TripCoverImage = { url: string; credit: PhotoCredit | null }

/**
 * The pictures Trip settings → Cover photo shows as tiles (Travel features 6,
 * part 3). A cover set before trips kept their pictures comes first, so it can
 * be picked again after trying the sky.
 */
export function tripCoverTiles(trip: { coverUrl: string | null; coverImages: readonly TripCoverImage[] }): string[] {
  const kept = trip.coverImages.map((image) => image.url)
  if (!trip.coverUrl || trip.coverUrl === SKY_COVER || kept.includes(trip.coverUrl)) return kept
  return [trip.coverUrl, ...kept].slice(0, MAX_COVER_IMAGES)
}
