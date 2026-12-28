import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import { eachOfSeries } from "@/lib/travel/repeat-cards"
import { repeatLine } from "@/lib/travel/repeat-words"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import type { TravelDb } from "@/server/travel/access"
import { copyRepeatPhotos, listRepeats } from "@/server/travel/repeats"
import { travelRepeats, travelTrips } from "@/server/travel/schema"

/** New trip brings the repeats of the trip made last (Travel features 9, part 135). */

export type LastTripRepeat = { id: string; title: string; line: string }

/** From the first day of the trip to its last, whatever stretch it had. */
const WHOLE_TRIP = { from: null, to: null, part: { from: null, to: null } }

/** What New trip lists. A repeat on days of its own has none on another trip, so it is left out. */
export async function lastTripRepeats(userId: string, database: CustomShellDb = db): Promise<LastTripRepeat[]> {
  const [last] = await database
    .select({ id: travelTrips.id })
    .from(travelTrips)
    .where(and(eq(travelTrips.ownerUserId, userId), eq(travelTrips.isSample, false), isNull(travelTrips.deletedAt)))
    .orderBy(desc(travelTrips.createdAt))
    .limit(1)
  if (!last) return []
  return eachOfSeries(await listRepeats(last.id, database)).flatMap(({ id, title, rule }) =>
    rule.kind === "days" ? [] : { id, title, line: repeatLine([{ rule: { ...rule, ...WHOLE_TRIP } }]) }
  )
}

/**
 * The ticked ones, on a trip just made. What belongs to the old trip stays
 * there: its places with what came with them, "Only in", the days changed, Done
 * and stars, and a cost in another currency.
 */
export async function bringRepeats(userId: string, trip: { id: string; currency: string }, repeatIds: readonly string[], tx: TravelDb) {
  if (!repeatIds.length) return
  const rows = await tx
    .select({ repeat: travelRepeats, currency: travelTrips.currency })
    .from(travelRepeats)
    .innerJoin(travelTrips, eq(travelTrips.id, travelRepeats.tripId))
    .where(and(inArray(travelRepeats.id, [...repeatIds]), eq(travelTrips.ownerUserId, userId), isNull(travelRepeats.deletedAt)))
  if (!rows.length) return
  const at = now()
  const ids = new Map(rows.map(({ repeat }) => [repeat.id, uuid()]))
  await tx.insert(travelRepeats).values(
    rows.map(({ repeat, currency }) => {
      const id = ids.get(repeat.id)!
      return {
        ...repeat,
        id,
        seriesId: id,
        tripId: trip.id,
        rule: { ...repeat.rule, ...WHOLE_TRIP },
        place: null,
        ...(repeat.place ? { openingHours: null, website: null, phone: null, menuUrl: null, photoUrl: null, photoCredit: null } : {}),
        onlyCity: null,
        costCents: currency === trip.currency ? repeat.costCents : null,
        rating: null,
        goAgain: false,
        offDays: [],
        createdAt: at,
        updatedAt: at,
      }
    })
  )
  await copyRepeatPhotos(new Map([...ids].filter(([from]) => !rows.find(({ repeat }) => repeat.id === from)!.repeat.place)), tx)
}
