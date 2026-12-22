import { and, eq, isNull, sql } from "drizzle-orm"

import { directoryListings } from "@/server/directory/schema"
import { siteJobs } from "@/server/jobs/schema"

/**
 * How every read finds a job's place when the place is one of the site's
 * listings, the same as an event's (`server/events/place.ts`): the listing's
 * own name, address and pin as they are today, or the typed ones. Kept apart
 * with nothing but the two tables to import, because the public reads build
 * their column lists when they load.
 */

/** By id, and only on the job's own site, so a stray link never shows another site's listing. */
export const listingOfJob = and(
  eq(directoryListings.id, siteJobs.listingId),
  eq(directoryListings.workspaceId, siteJobs.workspaceId)
)

/** A real job, and not an owner's change waiting to be read. */
export const isAJob = isNull(siteJobs.changesJobId)

export const jobPlaceName = sql<string>`coalesce(${directoryListings.title}, ${siteJobs.placeName})`
export const jobPlaceAddress = sql<string>`coalesce(${directoryListings.contactLinks}->>'address', ${siteJobs.placeAddress})`

/** The listing's pin, or the typed address as looked up. A listing with no pin means no position. */
export const jobPlaceLatitude = sql<
  number | null
>`case when ${directoryListings.id} is null then ${siteJobs.latitude} else ${directoryListings.latitude} end`.mapWith(
  Number
)
export const jobPlaceLongitude = sql<
  number | null
>`case when ${directoryListings.id} is null then ${siteJobs.longitude} else ${directoryListings.longitude} end`.mapWith(
  Number
)

/** Google's word for the country, only while it was asked about this very address. */
export const jobPlaceCountry = sql<
  string | null
>`case when ${siteJobs.locatedFor} = left(btrim(${jobPlaceAddress}), 300) then ${siteJobs.placeCountry} end`
