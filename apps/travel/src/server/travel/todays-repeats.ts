import { and, asc, eq, isNotNull, isNull } from "drizzle-orm"

import { minutesOf } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import type { RepeatRun } from "@/lib/travel/repeats"
import { db, type CustomShellDb } from "@/server/db"
import { planTripRepeats } from "@/server/travel/repeat-plan"
import { travelTrips } from "@/server/travel/schema"

/** A repeat on today, for Overview's "Today's repeats" (Travel features 9, part 134). */
export type TodaysRepeat = Pick<RepeatRun, "day" | "slot" | "startTime" | "durationMinutes" | "done"> & {
  /** The repeat on that day, which the trip opens it by. */
  id: string
  repeatId: string
  title: string
  tripId: string
  tripName: string
}

export type TodaysRepeats = { onTrip: boolean; repeats: TodaysRepeat[] }

/** What repeats today on the trips that are on, each trip's own today. */
export async function listTodaysRepeats(userId: string, database: CustomShellDb = db, at: Date = new Date()): Promise<TodaysRepeats> {
  const trips = (
    await database
      .select()
      .from(travelTrips)
      .where(
        and(eq(travelTrips.ownerUserId, userId), isNull(travelTrips.deletedAt), isNull(travelTrips.archivedAt), isNotNull(travelTrips.startDate))
      )
      .orderBy(asc(travelTrips.startDate), asc(travelTrips.id))
  ).flatMap((trip) => {
    const today = todaysDay(trip, at)
    return today === null ? [] : { trip, today }
  })
  const lists = await Promise.all(
    trips.map(async ({ trip, today }) =>
      (await planTripRepeats(trip, database, at)).on(today).map(({ id, title, repeat, run }): TodaysRepeat => {
        const { day, slot, startTime, durationMinutes, done } = run!
        return { id, repeatId: repeat.id, title, tripId: trip.id, tripName: trip.name, day, slot, startTime, durationMinutes, done }
      })
    )
  )
  // As a day reads: one with no time first, then by the clock.
  const clock = ({ startTime }: TodaysRepeat) => (startTime ? minutesOf(startTime) : -1)
  return { onTrip: trips.length > 0, repeats: lists.flatMap((list) => list.sort((a, b) => clock(a) - clock(b))) }
}
