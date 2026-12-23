import { and, eq } from "drizzle-orm"

import { readDeal, readRealEstateSource } from "@/lib/real-estate/real-estate-fields"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import type { CustomShellDb } from "@/server/db"
import { activeRealEstateOnSite } from "@/server/real-estate/public-filters"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * What the three forms on a property's page share (task real-estate/01, Parts
 * 32, 36 and 37): the hourly limits and the property a form is for.
 */

/** One person, by internet address and by email, on one site in an hour. The number "Message the owner" uses. */
export const PER_PERSON_PER_HOUR = 9

/** Counts one try against an hourly limit, and refuses in the words given once it is over. */
export async function countVisitorTry(key: string, limit: number, refusal: string, database: CustomShellDb) {
  try {
    await enforceRateLimit(key, { maxAttempts: limit, windowSeconds: 60 * 60 }, database)
  } catch (error) {
    if (error instanceof RateLimitError) throw new Error(refusal)
    throw error
  }
}

/** The property a form is for, while it is up on this site. Null for anything else, whatever was asked. */
export async function activePropertyForVisitor(siteId: string, propertyId: string, at: Date, database: CustomShellDb) {
  const [row] = await database
    .select({
      id: siteRealEstate.id,
      title: siteRealEstate.title,
      slug: siteRealEstate.slug,
      deal: siteRealEstate.deal,
      source: siteRealEstate.source,
      enquiryEmail: siteRealEstate.enquiryEmail,
      ownerUserId: siteRealEstate.ownerUserId,
      applicationsOn: siteRealEstate.applicationsOn,
    })
    .from(siteRealEstate)
    .where(and(activeRealEstateOnSite(siteId, at), eq(siteRealEstate.id, propertyId)))
    .limit(1)
  return row ? { ...row, deal: readDeal(row.deal), source: readRealEstateSource(row.source) } : null
}
