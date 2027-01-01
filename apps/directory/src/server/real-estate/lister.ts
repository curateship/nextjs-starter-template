import { and, eq, ilike, isNull, or, sql } from "drizzle-orm"

import { filledIn } from "@/server/directory/custom-sections"
import { directoryListings } from "@/server/directory/schema"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * How every read finds who listed a property when that is one of the site's
 * listings: the listing's own name as it is today, or the typed one. Kept
 * apart with nothing but the two tables to import, because the public reads
 * build their column lists when they load. The same split a job's place has
 * (`server/jobs/place.ts`).
 *
 * A property's address and pin are always its own. The listing is who listed
 * it, never where it is.
 */

/** By id, and only on the property's own site, so a stray link never shows another site's listing. */
export const listingOfRealEstate = and(
  eq(directoryListings.id, siteRealEstate.listingId),
  eq(directoryListings.workspaceId, siteRealEstate.workspaceId)
)

/** A real property, and not a poster's change waiting to be read. */
export const isAProperty = isNull(siteRealEstate.changesPropertyId)

export const realEstateListerName = sql<string>`coalesce(${directoryListings.title}, ${siteRealEstate.listerName})`

/** What narrows the dashboard's Properties list, and with it every tab's count. */
export type RealEstateNarrowing = { search?: string; kindId?: string; deal?: string; filled?: string }

/** Read with the listing joined, whose name is part of the words searched. */
export function narrowedRealEstate({ search, kindId, deal, filled }: RealEstateNarrowing) {
  const pattern = search?.trim() ? `%${search.trim()}%` : null
  return and(
    kindId ? eq(siteRealEstate.kindId, kindId) : undefined,
    deal ? eq(siteRealEstate.deal, deal) : undefined,
    filled ? filledIn(siteRealEstate.customValues, filled) : undefined,
    pattern
      ? or(ilike(siteRealEstate.title, pattern), ilike(siteRealEstate.address, pattern), sql`${realEstateListerName} ilike ${pattern}`)
      : undefined
  )
}
