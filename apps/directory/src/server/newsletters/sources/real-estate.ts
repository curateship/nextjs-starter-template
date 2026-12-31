import { and, desc, eq, ilike, inArray } from "drizzle-orm"

import { siteSearchPattern } from "@/lib/pages/site-search"
import { firstSentence } from "@/lib/posts/first-sentence"
import { realEstateListHref } from "@/lib/real-estate/real-estate-page"
import { aboutText, categorySlug, duringWindow, found, idsIn, newSince, notThese, reasons, type PlaceSource } from "@/server/newsletters/sources/shared"
import { cardOf } from "@/server/real-estate/public"
import { realEstateMatching } from "@/server/real-estate/public-filters"
import { readRealEstate } from "@/server/real-estate/real-estate"
import { siteRealEstate } from "@/server/real-estate/schema"

/** New properties. The card is the public one, so a hidden address stays its street alone. */
export const realEstateSource: PlaceSource = {
  pages: ["/real-estate"],

  async find({ narrow, window, limit, leaveOut, used, only, words }, context) {
    const { site, database, at } = context
    const deal = narrow.deal === "sale" || narrow.deal === "rent" ? narrow.deal : undefined
    const properties = await readRealEstate(
      and(
        realEstateMatching(site.id, { deal, kindId: narrow.kind, neighbourhoodId: narrow.neighbourhood }, at),
        duringWindow(siteRealEstate.listedAt, window),
        only ? inArray(siteRealEstate.id, [...only]) : undefined,
        words ? ilike(siteRealEstate.title, siteSearchPattern(words)) : undefined,
        notThese(siteRealEstate.id, idsIn("real-estate", leaveOut, used))
      ),
      database,
      { order: [desc(siteRealEstate.listedAt)], limit }
    )
    return properties.map((property) => {
      const card = cardOf(property, at)
      return found(
        {
          block: "real-estate",
          id: card.id,
          name: card.title,
          path: `/real-estate/${card.slug}`,
          photo: card.image,
          facts: [card.price, card.specs, card.neighbourhood || card.address],
          own: firstSentence(property.description),
          about: aboutText(property.description),
          why: newSince(window),
          stamp: card.price,
        },
        context
      )
    })
  },

  async gone(ids, { site, database }) {
    const rows = await database
      .select({ id: siteRealEstate.id, status: siteRealEstate.status, endReason: siteRealEstate.endReason })
      .from(siteRealEstate)
      .where(and(eq(siteRealEstate.workspaceId, site.id), inArray(siteRealEstate.id, ids)))
    return reasons(ids, rows, ({ endReason }) => (endReason === "sold" || endReason === "rented" ? `was ${endReason}` : "was taken down"))
  },

  async seeAll({ deal, kind, neighbourhood }, context) {
    const area = await categorySlug(neighbourhood, context)
    return realEstateListHref({ ...(deal === "rent" && { tab: "rent" as const }), ...(kind && { kind }), ...(area && { area }) })
  },
}
