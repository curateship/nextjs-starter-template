import { and, desc, eq, isNotNull } from "drizzle-orm"

import { wallClockAt } from "@/lib/events/event-time"
import { addDays } from "@/lib/promotions/deal-times"
import { db, type CustomShellDb } from "@/server/db"
import { directorySaveItems } from "@/server/directory/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { eventsAccessFor, eventsAtListings, type PublicEventCard } from "@/server/events/public"
import { listedDealsAt, type ListedDeal } from "@/server/promotions/deal-view"
import { dealsAccessFor, dealsRunningAt } from "@/server/promotions/public"

/** The most of each that Overview lists. */
const SHOWN = 6
/** Today and the six days after it. */
const DAYS = 7

export type OnAtSaved = { events: PublicEventCard[]; deals: ListedDeal[] }

const signedIn = () => Promise.resolve(true)

/** The listings in any of this account's lists on this site, newest saved first, each once. */
export async function savedListingIds(siteId: string, userId: string, database: CustomShellDb = db): Promise<string[]> {
  const rows = await database
    .select({ id: directorySaveItems.listingId })
    .from(directorySaveItems)
    .where(
      and(eq(directorySaveItems.workspaceId, siteId), eq(directorySaveItems.userId, userId), isNotNull(directorySaveItems.listingId))
    )
    .orderBy(desc(directorySaveItems.createdAt))
  return [...new Set(rows.flatMap((row) => (row.id ? [row.id] : [])))]
}

/**
 * This week's events and the deals running today at the places a member saved
 * (task directory/52, Part 13). A switched-off Events or Deals page leaves its
 * half out, and both halves go through the filters every public list uses.
 */
export async function onAtSavedPlaces(
  siteId: string,
  userId: string,
  database: CustomShellDb = db,
  at: Date = new Date()
): Promise<OnAtSaved> {
  const ids = await savedListingIds(siteId, userId, database)
  if (!ids.length) return { events: [], deals: [] }
  const [zone, eventsOpen, dealsOpen] = await Promise.all([
    siteTimeZone(siteId, database),
    eventsAccessFor(siteId, signedIn, database),
    dealsAccessFor(siteId, signedIn, database),
  ])
  const now = wallClockAt(zone, at)
  const [events, deals] = await Promise.all([
    eventsOpen ? eventsAtListings(siteId, ids, now, addDays(now.slice(0, 10), DAYS - 1), SHOWN, database) : [],
    dealsOpen ? dealsRunningAt(siteId, ids, now, database) : [],
  ])
  return { events, deals: listedDealsAt(deals.slice(0, SHOWN), now) }
}
