import { and, desc, eq, ilike, inArray } from "drizzle-orm"

import { formatEventShortDay } from "@/lib/events/event-time"
import { siteSearchPattern } from "@/lib/pages/site-search"
import { firstSentence } from "@/lib/posts/first-sentence"
import { dealsListHref } from "@/lib/promotions/deals-page"
import { directoryListings, LISTING_CONTENT_TYPE } from "@/server/directory/schema"
import { aboutText, categorySlug, duringWindow, filedUnderCategory, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"
import { dealIsLiveAt, listedDealsOnSite } from "@/server/promotions/public"
import { listingOfPromotion, sitePromotions } from "@/server/promotions/schema"

/** New deals that are still on. One for the site's paying members is left out: its page is shut to most readers. */
export const dealsSource: PlaceSource = {
  pages: ["/deals"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, today, clock } = context
    const rows = await database
      .select({
        id: sitePromotions.id,
        title: sitePromotions.title,
        slug: sitePromotions.slug,
        headline: sitePromotions.headline,
        description: sitePromotions.description,
        photo: sitePromotions.coverImage,
        startDate: sitePromotions.startDate,
        endDate: sitePromotions.endDate,
        placeName: directoryListings.title,
        placePhoto: directoryListings.featuredImage,
      })
      .from(sitePromotions)
      .innerJoin(directoryListings, listingOfPromotion)
      .where(
        and(
          listedDealsOnSite(site.id),
          dealIsLiveAt(`${today}T${clock}`),
          eq(sitePromotions.membersOnly, false),
          duringWindow(sitePromotions.publishedAt, window),
          narrow.category ? filedUnderCategory(LISTING_CONTENT_TYPE, sitePromotions.listingId, narrow.category, context) : undefined,
          only ? inArray(sitePromotions.id, [...only]) : undefined,
          words ? ilike(sitePromotions.title, siteSearchPattern(words)) : undefined,
          notThese(sitePromotions.id, idsIn("deals", leaveOut, used))
        )
      )
      .orderBy(desc(sitePromotions.publishedAt), sitePromotions.id)
      .limit(limit)
    return rows.map((row) =>
      found(
        {
          block: "deals",
          id: row.id,
          name: row.title,
          path: `/deals/${row.slug}`,
          photo: row.photo || row.placePhoto,
          facts: [
            row.headline,
            row.placeName,
            row.startDate > today ? `starts ${formatEventShortDay(row.startDate)}` : "",
            row.endDate ? `until ${formatEventShortDay(row.endDate)}` : "",
          ],
          own: firstSentence(row.description),
          about: aboutText(row.description),
          why: newSince(window),
          stamp: [row.headline, row.startDate, row.endDate].join("|"),
        },
        context
      )
    )
  },

  async gone(ids, { site, database, today }) {
    const rows = await database
      .select({ id: sitePromotions.id, status: sitePromotions.status, endedAt: sitePromotions.endedAt, endDate: sitePromotions.endDate, membersOnly: sitePromotions.membersOnly })
      .from(sitePromotions)
      .where(and(eq(sitePromotions.workspaceId, site.id), inArray(sitePromotions.id, ids)))
    return reasons(ids, rows, (row) => {
      if (row.endedAt || (row.endDate && row.endDate < today)) return "has ended"
      return row.membersOnly ? "is for members only now" : "was taken down"
    })
  },

  async seeAll({ category }, context) {
    const slug = await categorySlug(category, context)
    return dealsListHref(slug ? { category: slug } : {})
  },
}
