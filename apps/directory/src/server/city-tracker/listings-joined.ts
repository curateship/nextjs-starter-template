import { and, eq } from "drizzle-orm"

import type { TrackerDate } from "@/lib/city-tracker/tracker-date"
import type { TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import type { DuplicateMatch } from "@/lib/directory/submission-duplicates"
import { now } from "@/server/auth/security"
import {
  findTrackerPlace,
  placeOfListing,
  thisPlace,
  TRACKER_ERRORS,
  trackerStateCounts,
  updateTrackerPlace,
  writeNewTrackerPlace,
} from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { trackerToday } from "@/server/city-tracker/status-now"
import { moveTrackerPlace } from "@/server/city-tracker/steps"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { featuredSpotEndsAt } from "@/server/directory/featured"
import { createListing, findListing, saveListingAsAdmin, setListingCategories, updateListing } from "@/server/directory/listings"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListingReports } from "@/server/directory/schema"
import { possibleDuplicatesFor } from "@/server/directory/submissions"

/**
 * Where City tracker and the Directory meet (task city-tracker/01, Parts 9 to
 * 11): a listing that closes joins City tracker, and a place that opened
 * becomes a listing. Each is one save, so half of one never happens.
 */

export type CloseQuestion = {
  /** When its paid spot runs out, or null when it holds none. Closing ends it. */
  spotEnds: Date | null
  /** What the box offers, or null where there is none: on a site that doesn't use City tracker, or for a place marked closed already. */
  tracker: { place: { name: string; status: TrackerStatus | null } | null; hasAddress: boolean; today: string } | null
}

/** What "Close this listing?" has to say, asked when it opens because the open record can be an old copy. */
export async function closeQuestion(workspaceId: string, listingId: string, database: CustomShellDb = db, at: Date = now()): Promise<CloseQuestion> {
  const [spotEnds, place, places, page, listing, today] = await Promise.all([
    featuredSpotEndsAt(workspaceId, listingId, database),
    placeOfListing(workspaceId, listingId, database, at),
    trackerStateCounts(workspaceId, {}, database),
    readPageVisibility(workspaceId, "/city-tracker", database),
    findListing(workspaceId, listingId, database),
    trackerToday(workspaceId, database, at),
  ])
  const used = places.published + places.draft > 0 || page === "everyone" || page === "members"
  return {
    spotEnds,
    tracker:
      used && place?.status !== "closed"
        ? {
            place: place && { name: place.name, status: place.status },
            hasAddress: Boolean(place?.address || listing?.contactLinks.address.trim()),
            today,
          }
        : null,
  }
}

/**
 * Closes a listing, and with `closed` puts it on City tracker as Closed on
 * that day. A place it has already gains a step instead. `fixReports` marks
 * every open "Closed for good" report on it fixed (Part 10).
 */
export async function closeListing(
  workspaceId: string,
  listingId: string,
  input: { closed: TrackerDate | null; fixReports: boolean },
  adminId: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<void> {
  await saveListingAsAdmin(workspaceId, listingId, { status: "closed" }, adminId, database, async (tx) => {
    if (input.closed) await markClosedOnTracker(tx, workspaceId, listingId, input.closed, adminId, at)
    if (!input.fixReports) return
    await tx
      .update(directoryListingReports)
      .set({ status: "fixed", closedAt: at, closedByUserId: adminId, updatedAt: at })
      .where(
        and(
          eq(directoryListingReports.workspaceId, workspaceId),
          eq(directoryListingReports.listingId, listingId),
          eq(directoryListingReports.reason, "closed"),
          eq(directoryListingReports.status, "open")
        )
      )
  })
}

async function markClosedOnTracker(tx: CustomShellDb, workspaceId: string, listingId: string, date: TrackerDate, adminId: string, at: Date) {
  const standing = { status: "closed", date } as const
  const place = await placeOfListing(workspaceId, listingId, tx, at)
  if (place) {
    await moveTrackerPlace(tx, workspaceId, place.id, standing, at, await trackerToday(workspaceId, tx, at))
    return
  }
  const listing = await findListing(workspaceId, listingId, tx)
  await writeNewTrackerPlace(
    tx,
    workspaceId,
    {},
    // With no address it waits as a draft, because a page on the site needs one.
    { standing, listingId, published: Boolean(listing?.contactLinks.address.trim()), userId: adminId },
    at
  )
}

async function placeWithNoListing(workspaceId: string, placeId: string, database: CustomShellDb) {
  const place = await findTrackerPlace(workspaceId, placeId, database)
  if (!place) throw new Error(TRACKER_ERRORS.gone)
  if (place.listing) throw new Error(`It has a listing already, ${place.listing.title}.`)
  return place
}

/** Listings that look like this place, offered before a new one is made (Part 11). */
export async function listingsLikePlace(workspaceId: string, placeId: string, database: CustomShellDb = db): Promise<DuplicateMatch[]> {
  const place = await placeWithNoListing(workspaceId, placeId, database)
  const found = await possibleDuplicatesFor(
    workspaceId,
    [{ id: place.id, businessName: place.name, phone: "", website: place.website }],
    database
  )
  return found.get(place.id) ?? []
}

/** A draft listing with what the place holds, linked to it. */
export async function makeListingFromPlace(workspaceId: string, placeId: string, database: CustomShellDb = db): Promise<{ id: string }> {
  const id = await database.transaction(async (tx) => {
    // Held first, so two admins clicking at once never make two drafts.
    await tx.select({ id: cityTrackerPlaces.id }).from(cityTrackerPlaces).where(thisPlace(workspaceId, placeId)).for("update")
    const place = await placeWithNoListing(workspaceId, placeId, tx)
    const listing = await createListing(workspaceId, { title: place.name }, tx)
    await updateListing(
      workspaceId,
      listing.id,
      {
        featuredImage: place.photo,
        contactLinks: {
          address: place.address,
          menuLinks: place.website ? [{ type: "website", label: "", value: place.website }] : [],
          socialLinks: [],
        },
      },
      tx
    )
    const filed = [...(place.neighbourhood ? [place.neighbourhood] : []), ...place.categories].map((category) => category.id)
    if (filed.length) await setListingCategories(workspaceId, listing.id, filed, null, tx)
    await updateTrackerPlace(workspaceId, place.id, { listingId: listing.id }, tx)
    return listing.id
  })
  clearPublicDirectoryCache(workspaceId)
  return { id }
}
