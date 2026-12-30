import { and, desc, eq, isNull, max } from "drizzle-orm"

import { cityNameKey, cityOf, NO_CITY } from "@/lib/travel/city"
import { placeNoteLine } from "@/lib/travel/notes"
import { placeNameKey } from "@/lib/travel/same-place"
import { db, type CustomShellDb } from "@/server/db"
import { travelActivityTypes, travelRepeatDays, travelRepeats, travelTrips } from "@/server/travel/schema"

/**
 * The person's repeats that count as somewhere they have been, or would go
 * again: each once however many of its days are Done, on the last of them
 * (Travel features 9, stage 2). One whose place was changed from a day on is
 * two places. Trips and repeats in a bin are left out.
 */
export async function listRepeatVisits(userId: string, database: Pick<CustomShellDb, "select"> = db) {
  const rows = await database
    .select({
      repeat: travelRepeats,
      builtin: travelActivityTypes.builtin,
      lastDone: max(travelRepeatDays.day),
      tripId: travelTrips.id,
      tripName: travelTrips.name,
      tripStart: travelTrips.startDate,
    })
    .from(travelRepeats)
    .innerJoin(travelTrips, eq(travelTrips.id, travelRepeats.tripId))
    .leftJoin(travelActivityTypes, eq(travelActivityTypes.id, travelRepeats.typeId))
    .leftJoin(travelRepeatDays, and(eq(travelRepeatDays.repeatId, travelRepeats.id), eq(travelRepeatDays.done, true)))
    .where(and(eq(travelTrips.ownerUserId, userId), isNull(travelTrips.deletedAt), isNull(travelRepeats.deletedAt)))
    .groupBy(travelRepeats.id, travelTrips.id, travelActivityTypes.id)
    .orderBy(desc(travelTrips.startDate), desc(travelRepeats.createdAt))
  const visits = new Map<string, ReturnType<typeof visitOf>>()
  for (const row of rows) {
    if (row.lastDone === null && !row.repeat.goAgain) continue
    const city = cityOf({ ...NO_CITY, place: row.repeat.place })
    const key = [row.repeat.seriesId, placeNameKey(row.repeat), city ? cityNameKey(city.name) : ""].join(" ")
    const was = visits.get(key)
    const visit = visitOf(row)
    if (!was || (visit.done && (!was.done || visit.day > was.day))) visits.set(key, visit)
  }
  return [...visits.values()]
}

function visitOf({ repeat, builtin, lastDone, ...trip }: {
  repeat: typeof travelRepeats.$inferSelect
  builtin: string | null
  lastDone: number | null
  tripId: string
  tripName: string
  tripStart: string | null
}) {
  const { id, title, typeId, place, photoUrl, photoCredit, website, phone, menuUrl, notes, rating, goAgain, rule, updatedAt } = repeat
  return {
    ...trip,
    id,
    title,
    typeId,
    place,
    ...NO_CITY,
    photoUrl,
    photoCredit,
    website,
    phone,
    menuUrl,
    line: placeNoteLine(notes),
    rating,
    goAgain,
    done: lastDone !== null,
    day: lastDone ?? rule.part.from ?? rule.from ?? 1,
    flight: builtin === "flight",
    repeat: true,
    updatedAt,
  }
}
