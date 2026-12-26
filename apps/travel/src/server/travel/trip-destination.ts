import { and, eq, isNotNull, sql } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { requireTrip } from "@/server/travel/access"
import { travelTrips } from "@/server/travel/schema"
import { lookUpPlace, type FoundPlace } from "@/server/travel/weather"

export type LookUpPlace = (name: string) => Promise<FoundPlace | null>

/** The most destinations one visit to the Trips dashboard looks up; the rest wait for the next. */
const CATCH_UP_MAX = 40
const AT_ONCE = 5

/** A trip whose destination's country was never looked up, or was looked up for another destination. */
const countryDue = and(isNotNull(travelTrips.destination), sql`${travelTrips.destinationCountryFor} is distinct from ${travelTrips.destination}`)

/**
 * What a trip's destination says, from one place search: its country (Travel
 * features 8, part 1) and its time zone (Travel features 4, part 1; Tyler,
 * 6 Nov 2026: "New trip + destination change"). New trip and a change of
 * destination call this after saving, so a slow or failed search never stops
 * the save.
 *
 * The time zone fills a trip with none, or one guessed before, and never one
 * picked in Trip settings. A destination that can't be placed leaves the time
 * zone as it was, but its country goes, since the old one is another place's.
 */
export async function readTripDestination(
  userId: string,
  tripId: string,
  look: LookUpPlace = lookUpPlace,
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, tripId, database)
  if (!trip.destination) return
  const found = await look(trip.destination)
  // The Trips dashboard asks again on its next visit.
  if (!found) return
  const timeZone = trip.timeZone && !trip.timeZoneGuessed ? null : found.point?.timeZone
  await database
    .update(travelTrips)
    .set({
      destinationCountry: found.countryCode,
      destinationCountryFor: trip.destination,
      ...(timeZone ? { timeZone, timeZoneGuessed: true } : {}),
    })
    // A destination changed again meanwhile has a search of its own.
    .where(and(eq(travelTrips.id, trip.id), eq(travelTrips.destination, trip.destination)))
}

/**
 * The countries of trips made before they were kept, and of any whose search
 * failed. The Trips dashboard asks for this once it has loaded, so the table
 * never waits. It answers with whether any trip changed.
 */
export async function fillTripCountries(userId: string, look: LookUpPlace = lookUpPlace, database: CustomShellDb = db) {
  const due = await database
    .selectDistinct({ destination: travelTrips.destination })
    .from(travelTrips)
    .where(and(eq(travelTrips.ownerUserId, userId), countryDue))
    .limit(CATCH_UP_MAX)
  const names = due.flatMap((row) => (row.destination ? [row.destination] : []))
  let filled = false
  for (let at = 0; at < names.length; at += AT_ONCE) {
    await Promise.all(
      names.slice(at, at + AT_ONCE).map(async (destination) => {
        const found = await look(destination)
        if (!found) return
        await database
          .update(travelTrips)
          .set({ destinationCountry: found.countryCode, destinationCountryFor: destination })
          .where(and(eq(travelTrips.ownerUserId, userId), eq(travelTrips.destination, destination), countryDue))
        filled = true
      })
    )
  }
  return { filled }
}
