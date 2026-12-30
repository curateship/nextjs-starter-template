import { and, asc, eq, inArray, max, min, sql } from "drizzle-orm"

import { dayPlus, lastDayOf, trackerDateText } from "@/lib/city-tracker/tracker-date"
import { TRACKER_STATUS_LABELS, type TrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { DISAGREEMENT_WORDS, listingDisagreement, oneRowEach, type TrackerNeed } from "@/lib/city-tracker/tracker-needs"
import { now } from "@/server/auth/security"
import { placesOnSite } from "@/server/city-tracker/access"
import { readTrackerPlaces, type TrackerPlace } from "@/server/city-tracker/places"
import { cityTrackerPlaces, cityTrackerSteps, cityTrackerTips } from "@/server/city-tracker/schema"
import { dateEndsNow, statusNow, trackerToday } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import { photoUrlOf } from "@/server/directory-people/suggestions"
import { directoryListingReports, directoryListings } from "@/server/directory/schema"

/**
 * Everything that waits for an admin, on one list (task city-tracker/01, Parts
 * 1, 3, 12 and 14): "It hasn't closed" reports, places past their date, places
 * that disagree with their listing, then confirmed tips. A draft is still being
 * written, so none of the first three count one.
 */
export async function trackerNeeds(workspaceId: string, database: CustomShellDb = db, at: Date = now()): Promise<TrackerNeed[]> {
  const today = await trackerToday(workspaceId, database, at)
  const found = await Promise.all([
    reports(workspaceId, today, database),
    late(workspaceId, today, database),
    disagreeing(workspaceId, today, database),
    tips(workspaceId, database),
  ])
  return oneRowEach(found.flat())
}

const faceOf = ({ photo, photoFocus, status, kind }: TrackerPlace): TrackerNeed["face"] => ({ photo, photoFocus, status, kind })

async function reports(workspaceId: string, today: string, database: CustomShellDb): Promise<TrackerNeed[]> {
  const rows = await database
    .select({ placeId: cityTrackerPlaces.id, since: min(directoryListingReports.createdAt), said: sql<number>`count(*)::int` })
    .from(directoryListingReports)
    .innerJoin(cityTrackerPlaces, eq(cityTrackerPlaces.id, directoryListingReports.trackerPlaceId))
    .where(
      and(
        placesOnSite(workspaceId),
        eq(directoryListingReports.workspaceId, workspaceId),
        eq(directoryListingReports.reason, "not_closed"),
        eq(directoryListingReports.status, "open")
      )
    )
    .groupBy(cityTrackerPlaces.id)
  if (!rows.length) return []
  const places = await readTrackerPlaces(workspaceId, inArray(cityTrackerPlaces.id, rows.map((row) => row.placeId)), today, database)
  return places.flatMap((place) => {
    const row = rows.find((each) => each.placeId === place.id)
    if (!row) return []
    const why = row.said > 1 ? `${row.said} people say it hasn't closed` : "Somebody says it hasn't closed"
    return [{ kind: "report" as const, id: place.id, name: place.name, face: faceOf(place), why, waitingSince: row.since ?? new Date(0) }]
  })
}

/** Opening soon or under construction, with a date that has gone by (Part 14). */
async function late(workspaceId: string, today: string, database: CustomShellDb): Promise<TrackerNeed[]> {
  const where = and(
    placesOnSite(workspaceId),
    inArray(cityTrackerPlaces.status, ["soon", "building"]),
    sql`${dateEndsNow(today)} < ${today}::date`
  )
  const places = await readTrackerPlaces(workspaceId, where, today, database)
  return places.flatMap((place) =>
    place.date
      ? [
          {
            kind: "late" as const,
            id: place.id,
            name: place.name,
            face: faceOf(place),
            why: `Was due ${trackerDateText(place.date)}`,
            // It has waited since the day after its date.
            waitingSince: new Date(`${dayPlus(lastDayOf(place.date), 1)}T12:00:00Z`),
          },
        ]
      : []
  )
}

/** Closed here and published there, or open here and closed there (Part 3). */
async function disagreeing(workspaceId: string, today: string, database: CustomShellDb): Promise<TrackerNeed[]> {
  const status = statusNow(today)
  const rows = await database
    .select({
      id: cityTrackerPlaces.id,
      listed: max(directoryListings.updatedAt),
      changed: max(cityTrackerSteps.savedAt),
      made: max(cityTrackerPlaces.createdAt),
    })
    .from(cityTrackerPlaces)
    .innerJoin(directoryListings, eq(directoryListings.id, cityTrackerPlaces.listingId))
    .leftJoin(cityTrackerSteps, eq(cityTrackerSteps.placeId, cityTrackerPlaces.id))
    .where(
      and(
        placesOnSite(workspaceId),
        sql`((${status} = 'closed' and ${directoryListings.status} = 'published') or (${status} = 'open' and ${directoryListings.status} = 'closed'))`
      )
    )
    .groupBy(cityTrackerPlaces.id)
  if (!rows.length) return []
  const places = await readTrackerPlaces(workspaceId, inArray(cityTrackerPlaces.id, rows.map((row) => row.id)), today, database)
  return places.flatMap((place) => {
    const row = rows.find((each) => each.id === place.id)
    const which = listingDisagreement(place, place.listing)
    if (!row || !which) return []
    // Closed here first: since this place changed. Closed there first: since the listing did.
    const since = (which === "listing-open" ? (row.changed ?? row.made) : row.listed) ?? new Date(0)
    return [{ kind: "disagree" as const, id: place.id, name: place.name, face: faceOf(place), why: DISAGREEMENT_WORDS[which], waitingSince: since }]
  })
}

/** Tips whose sender clicked the link in their email. One nobody confirmed is nowhere in Admin. */
async function tips(workspaceId: string, database: CustomShellDb): Promise<TrackerNeed[]> {
  const rows = await database
    .select()
    .from(cityTrackerTips)
    .where(and(eq(cityTrackerTips.workspaceId, workspaceId), eq(cityTrackerTips.status, "pending_review")))
    .orderBy(asc(cityTrackerTips.verifiedAt))
  return Promise.all(
    rows.map(async (row) => {
      const status = row.what as TrackerStatus
      return {
        kind: "tip" as const,
        id: row.id,
        name: row.name,
        face: { photo: await photoUrlOf(row.photo), photoFocus: null, status, kind: null },
        why: `A tip: ${TRACKER_STATUS_LABELS[status].toLowerCase()}`,
        waitingSince: row.verifiedAt ?? row.createdAt,
      }
    })
  )
}
