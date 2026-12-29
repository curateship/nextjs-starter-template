import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"

import { MAX_POST_LISTING_CARDS } from "@/lib/posts/post-body"
import { db, type CustomShellDb } from "@/server/db"
import {
  categories,
  categoryRelationships,
  directoryListings,
  LISTING_CONTENT_TYPE,
} from "@/server/directory/schema"

/**
 * What a post can take from the places on its cards: a cover (task posts/01,
 * Part 19) and its categories (Part 26). Both are only offered. Nothing is
 * filled in by itself.
 */
export type FromPlaces = {
  /** Each place's photos, in the order of its cards. The credit a photo starts with is the place's name. */
  photos: { url: string; place: string }[]
  /** The categories the places share most, biggest first. */
  categories: { id: string; name: string; places: number }[]
}

const MOST_PHOTOS = 60

export async function readFromPlaces(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
): Promise<FromPlaces> {
  const ids = [...new Set(listingIds)].slice(0, MAX_POST_LISTING_CARDS)
  if (!ids.length) return { photos: [], categories: [] }
  const places = sql<number>`count(*)::int`
  const [listings, shared] = await Promise.all([
    database
      .select({
        id: directoryListings.id,
        title: directoryListings.title,
        photo: directoryListings.featuredImage,
        gallery: directoryListings.gallery,
      })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, workspaceId), inArray(directoryListings.id, ids))),
    database
      .select({ id: categories.id, name: categories.name, places })
      .from(categoryRelationships)
      .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
      .where(
        and(
          eq(categoryRelationships.workspaceId, workspaceId),
          eq(categoryRelationships.contentType, LISTING_CONTENT_TYPE),
          inArray(categoryRelationships.contentId, ids)
        )
      )
      .groupBy(categories.id, categories.name)
      .orderBy(desc(places), asc(categories.name)),
  ])
  const byId = new Map(listings.map((listing) => [listing.id, listing]))
  const seen = new Set<string>()
  const photos = ids.flatMap((id) => {
    const listing = byId.get(id)
    if (!listing) return []
    const gallery = Array.isArray(listing.gallery) ? listing.gallery : []
    return [listing.photo, ...gallery].flatMap((url) => {
      if (typeof url !== "string" || !url || seen.has(url)) return []
      seen.add(url)
      return [{ url, place: listing.title }]
    })
  })
  return { photos: photos.slice(0, MOST_PHOTOS), categories: shared }
}
