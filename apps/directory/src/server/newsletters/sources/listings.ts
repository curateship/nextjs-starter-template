import { and, desc, eq, ilike, inArray, sql } from "drizzle-orm"

import { cleanContactLinks } from "@/lib/directory/contact-links"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { categoryForCards } from "@/server/directory/public"
import { directoryListings, LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { aboutText, bodyText, categorySlug, duringWindow, filedUnderCategory, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"

/** When a listing first went up. One made before the day was kept counts from the day it was made. */
export const listingWentUpAt = sql`coalesce(${directoryListings.firstPublishedAt}, ${directoryListings.createdAt})`

export const listingsSource: PlaceSource = {
  pages: ["/directory"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database } = context
    const rows = await database
      .select({
        id: directoryListings.id,
        title: directoryListings.title,
        slug: directoryListings.slug,
        summary: directoryListings.metaDescription,
        photo: directoryListings.featuredImage,
        contactLinks: directoryListings.contactLinks,
        body: directoryListings.body,
      })
      .from(directoryListings)
      .where(
        and(
          eq(directoryListings.workspaceId, site.id),
          eq(directoryListings.status, "published"),
          duringWindow(listingWentUpAt, window),
          narrow.category ? filedUnderCategory(LISTING_CONTENT_TYPE, directoryListings.id, narrow.category, context) : undefined,
          narrow.neighbourhood ? filedUnderCategory(LISTING_CONTENT_TYPE, directoryListings.id, narrow.neighbourhood, context) : undefined,
          narrow.type ? eq(directoryListings.typeId, narrow.type) : undefined,
          only ? inArray(directoryListings.id, [...only]) : undefined,
          words ? ilike(directoryListings.title, siteSearchPattern(words)) : undefined,
          notThese(directoryListings.id, idsIn("listings", leaveOut, used))
        )
      )
      .orderBy(desc(listingWentUpAt), directoryListings.id)
      .limit(limit)
    const { shownUnder, neighbourhood } = await categoryForCards(site.id, rows.map((row) => row.id), context.neighbourhoodCategoryId, database)
    return rows.map((row) => {
      const area = neighbourhood.get(row.id)?.name
      const category = shownUnder.get(row.id)?.name
      return found(
        {
          block: "listings",
          id: row.id,
          name: row.title,
          path: `/directory/${row.slug}`,
          photo: row.photo,
          facts: [category && category !== area ? category : "", area || cleanContactLinks(row.contactLinks).address],
          own: row.summary,
          about: aboutText(row.summary, bodyText(row.body)),
          why: newSince(window),
          stamp: row.title,
        },
        context
      )
    })
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: directoryListings.id, status: directoryListings.status })
      .from(directoryListings)
      .where(and(eq(directoryListings.workspaceId, site.id), inArray(directoryListings.id, ids)))
    return reasons(ids, rows, (row) => (row.status === "closed" ? "has closed" : "was taken down"))
  },

  async seeAll({ category, neighbourhood }, context) {
    // The directory's address holds either as a category. A type has no filter there.
    const slugs = await Promise.all([categorySlug(category, context), categorySlug(neighbourhood, context)])
    const picked = slugs.filter(Boolean).join(",")
    return picked ? `/directory?category=${encodeURIComponent(picked)}` : "/directory"
  },
}
