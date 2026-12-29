import { and, eq, inArray } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import type { PublicListingCard, PublicMapPin } from "@/server/directory/public"
import { directoryListings } from "@/server/directory/schema"
import { directoryMapDisplayKey, directorySettingsFor } from "@/server/directory/settings"

/** One pin is not a map worth drawing. */
const POST_MAP_MIN_PINS = 2

export type PostMap = { apiKey: string; pins: PublicMapPin[] }

/**
 * The places on a post's cards that have both coordinates, in the post's
 * order, or none when fewer than two have. A site that never switched its map
 * on must not hand out its listings' coordinates, so none are read there.
 */
export async function postPins(
  siteId: string,
  cards: PublicListingCard[],
  database: CustomShellDb = db
): Promise<PublicMapPin[]> {
  if (cards.length < POST_MAP_MIN_PINS) return []
  if (!(await directorySettingsFor(siteId, database)).mapEnabled) return []
  const rows = await database
    .select({ id: directoryListings.id, latitude: directoryListings.latitude, longitude: directoryListings.longitude })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.workspaceId, siteId),
        inArray(
          directoryListings.id,
          cards.map((card) => card.id)
        )
      )
    )
  const at = new Map(rows.map((row) => [row.id, row]))
  const pins = cards.flatMap((card) => {
    const point = at.get(card.id)
    if (point?.latitude == null || point.longitude == null) return []
    return [{ ...card, latitude: Number(point.latitude), longitude: Number(point.longitude) }]
  })
  return pins.length < POST_MAP_MIN_PINS ? [] : pins
}

/**
 * A drawn post with its pins turned into a map, or into null while the site has
 * no map key. The key is read here, after the page's cache, so one pasted a
 * minute ago reaches the next reader.
 */
export async function withPostMap<Page extends { pins: PublicMapPin[] }>(
  siteId: string,
  page: Page,
  database: CustomShellDb = db
): Promise<Omit<Page, "pins"> & { map: PostMap | null }> {
  const { pins, ...rest } = page
  const apiKey = pins.length ? await directoryMapDisplayKey(siteId, database) : null
  return { ...rest, map: apiKey ? { apiKey, pins } : null }
}
