import { and, asc, eq, inArray, isNull } from "drizzle-orm"

import { daysBetween } from "@/lib/travel/dates"
import { MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { now, uuid } from "@/server/auth/security"
import { copyActivityPhotos } from "@/server/travel/activity-photos"
import { db, type CustomShellDb } from "@/server/db"
import { requireActivity, requireTrip, type ActivityRow, type TripRow } from "@/server/travel/access"
import { travelActivities, travelActivityTypes, travelTrips } from "@/server/travel/schema"
import { dayAfterMove, dayInfoAfterMove, dayInfoAfterSwap, placeSwap, readDayInfo } from "@/lib/travel/trip-days"
import { MAX_ACTIVITIES, writePositions } from "@/server/travel/trips"

type Tx = Parameters<Parameters<CustomShellDb["transaction"]>[0]>[0]

/**
 * Changing a trip's days and moving many cards at once (task parts 10, 11,
 * 14 and 16). Each change renumbers the activities and the per-day
 * description together in one transaction, so a day's things always stay with it.
 */

async function liveActivities(tripId: string, database: Pick<CustomShellDb, "select">) {
  return database
    .select()
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
    .orderBy(asc(travelActivities.position))
}

/**
 * Moves every activity on the trip by `map` (old day → new day, null for a
 * day that went). Activities on a day that went are handled by the caller.
 */
async function renumberDays(trip: TripRow, map: (day: number) => number | null, tx: Tx) {
  const at = now()
  const activities = await tx
    .select({ id: travelActivities.id, day: travelActivities.day })
    .from(travelActivities)
    .where(eq(travelActivities.tripId, trip.id))
  for (const activity of activities) {
    if (activity.day === null) continue
    const next = map(activity.day)
    if (next !== null && next !== activity.day) {
      await tx.update(travelActivities).set({ day: next, updatedAt: at }).where(eq(travelActivities.id, activity.id))
    }
  }
}

/** Takes the cards off the days that are going: to the trip's bin, or to the end of Ideas. Answers with the ids binned. */
async function clearDays(tripId: string, going: (day: number) => boolean, cards: "bin" | "ideas", at: Date, tx: Tx): Promise<string[]> {
  const all = await liveActivities(tripId, tx)
  const lost = all.filter((activity) => activity.day !== null && going(activity.day))
  if (lost.length === 0) return []
  const ids = lost.map((activity) => activity.id)
  if (cards === "bin") {
    await tx.update(travelActivities).set({ deletedAt: at, updatedAt: at }).where(inArray(travelActivities.id, ids))
    return ids
  }
  await tx
    .update(travelActivities)
    .set({ day: null, startTime: null, dayPart: null, updatedAt: at })
    .where(inArray(travelActivities.id, ids))
  // Day by day, as they were on the board.
  const ideas = all.filter((activity) => activity.day === null)
  await writePositions([...ideas, ...lost.sort((a, b) => a.day! - b.day!)].map((activity) => activity.id), tx)
  return []
}

/** Adds an empty day after `after` (0 puts it first). Later days move along by one. */
export async function addDay(
  userId: string,
  input: { tripId: string; after: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (trip.days >= MAX_TRIP_DAYS) throw new Error(TRAVEL_ERRORS.tooManyDays)
  const after = Math.max(0, Math.min(input.after, trip.days))
  await database.transaction(async (tx) => {
    await renumberDays(trip, (day) => (day > after ? day + 1 : day), tx)
    const dayInfo = readDayInfo(trip)
    dayInfo.splice(after, 0, { note: "" })
    await tx
      .update(travelTrips)
      .set({ days: trip.days + 1, dayInfo, updatedAt: now() })
      .where(eq(travelTrips.id, trip.id))
  })
}

/**
 * Removes a day. Its activities go to the bin or to Ideas, as asked, and later
 * days move back by one. On a dated trip the end date moves with it, because
 * the end is the start plus the number of days. Answers with the ids binned.
 */
export async function removeDay(
  userId: string,
  input: { tripId: string; day: number; activities: "bin" | "ideas" },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (input.day < 1 || input.day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  if (trip.days <= 1) throw new Error(TRAVEL_ERRORS.lastDay)
  return database.transaction(async (tx) => {
    const at = now()
    const binned = await clearDays(trip.id, (day) => day === input.day, input.activities, at, tx)
    // Binned cards keep the day they had, so putting one back finds a day
    // that may have moved; the bin puts it on the nearest day that exists.
    await renumberDays(trip, (day) => (day === input.day ? null : day > input.day ? day - 1 : day), tx)
    const dayInfo = readDayInfo(trip)
    dayInfo.splice(input.day - 1, 1)
    await tx
      .update(travelTrips)
      .set({ days: trip.days - 1, dayInfo, updatedAt: at })
      .where(eq(travelTrips.id, trip.id))
    return binned
  })
}

/**
 * End date in Trip settings (Travel features 6, part 13): a later one adds
 * empty days at the end, and an earlier one takes days off it, their cards
 * going to the bin or to Ideas as asked. The trip is 1 to 365 days long, so it
 * never ends before it starts. Answers with the ids binned.
 */
export async function setTripEnd(
  userId: string,
  input: { tripId: string; endDate: string; activities: "bin" | "ideas" },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (!trip.startDate) throw new Error(TRAVEL_ERRORS.noStartDate)
  const days = daysBetween(trip.startDate, input.endDate) + 1
  if (!(days >= 1)) throw new Error(TRAVEL_ERRORS.endBeforeStart)
  if (days > MAX_TRIP_DAYS) throw new Error(TRAVEL_ERRORS.tooManyDays)
  if (days === trip.days) return []
  return database.transaction(async (tx) => {
    const at = now()
    const binned = days < trip.days ? await clearDays(trip.id, (day) => day > days, input.activities, at, tx) : []
    const dayInfo = readDayInfo({ days, dayInfo: readDayInfo(trip) })
    await tx.update(travelTrips).set({ days, dayInfo, updatedAt: at }).where(eq(travelTrips.id, trip.id))
    return binned
  })
}

/**
 * Moves a whole day to another place in the trip (task part 10, dragging a
 * column). The days between shift by one to make room, as cards do in a column.
 */
export async function moveDay(
  userId: string,
  input: { tripId: string; from: number; to: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { from, to } = input
  if (from < 1 || from > trip.days || to < 1 || to > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  if (from === to) return
  await database.transaction(async (tx) => {
    await renumberDays(trip, (day) => dayAfterMove(day, from, to), tx)
    const dayInfo = dayInfoAfterMove(readDayInfo(trip), from, to)
    await tx.update(travelTrips).set({ dayInfo, updatedAt: now() }).where(eq(travelTrips.id, trip.id))
  })
}

/**
 * Swaps two days (Travel features 8, part 7): their cards and descriptions
 * trade, except the cards `placeSwap` keeps on their day, and no other day
 * changes. Cards in the bin trade by the same rule, so one put back later
 * finds its own day.
 */
export async function swapDays(
  userId: string,
  input: { tripId: string; from: number; to: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { from, to } = input
  if (from < 1 || from > trip.days || to < 1 || to > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  if (from === to) return
  await database.transaction(async (tx) => {
    const at = now()
    const cards = await tx
      .select({
        id: travelActivities.id,
        day: travelActivities.day,
        position: travelActivities.position,
        startTime: travelActivities.startTime,
        durationMinutes: travelActivities.durationMinutes,
        dayPart: travelActivities.dayPart,
        nights: travelActivities.nights,
        deletedAt: travelActivities.deletedAt,
        builtin: travelActivityTypes.builtin,
      })
      .from(travelActivities)
      .leftJoin(travelActivityTypes, eq(travelActivityTypes.id, travelActivities.typeId))
      .where(and(eq(travelActivities.tripId, trip.id), inArray(travelActivities.day, [from, to])))
    const dayOf = new Map(cards.map((card) => [card.id, card.day]))
    // The bin's cards are placed apart, so they never leave a gap in a day's numbers.
    for (const each of [cards.filter((card) => !card.deletedAt), cards.filter((card) => card.deletedAt)]) {
      for (const [id, { day, position }] of placeSwap(each, from, to)) {
        const moved = dayOf.get(id) !== day
        await tx
          .update(travelActivities)
          .set({ day, position, ...(moved ? { updatedAt: at } : {}) })
          .where(eq(travelActivities.id, id))
      }
    }
    const dayInfo = dayInfoAfterSwap(readDayInfo(trip), from, to)
    await tx.update(travelTrips).set({ dayInfo, updatedAt: at }).where(eq(travelTrips.id, trip.id))
  })
}

/** What a copy of an activity keeps: everything except Done, the rating and "would go again". */
function copyOf(activity: ActivityRow, at: Date): Omit<ActivityRow, "id" | "day" | "position"> {
  const { id: _id, day: _day, position: _position, ...rest } = activity
  return { ...rest, done: false, rating: null, goAgain: false, deletedAt: null, createdAt: at, updatedAt: at }
}

/** Copies one day's activities onto the end of another day (task part 11). Returns the new ids. */
export async function copyDay(
  userId: string,
  input: { tripId: string; from: number; to: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { from, to } = input
  if (from < 1 || from > trip.days || to < 1 || to > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const all = await liveActivities(trip.id, database)
  const source = all.filter((activity) => activity.day === from)
  if (all.length + source.length > MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const startAt = all.filter((activity) => activity.day === to).length
  const at = now()
  const made = source.map((activity, index) => ({
    ...copyOf(activity, at),
    id: uuid(),
    day: to,
    position: startAt + index,
  }))
  if (made.length) {
    await database.transaction(async (tx) => {
      await tx.insert(travelActivities).values(made)
      // Each copy keeps its card's row of photos (Travel features 3, part 5).
      await copyActivityPhotos(new Map(source.map((activity, index) => [activity.id, made[index].id])), tx)
    })
  }
  return { created: made.map((activity) => activity.id) }
}

/** A copy of one activity, right under it in its column (task part 15). */
export async function duplicateActivity(userId: string, activityId: string, database: CustomShellDb = db) {
  const { activity, trip } = await requireActivity(userId, activityId, database)
  const all = await liveActivities(trip.id, database)
  if (all.length >= MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const id = uuid()
  await database.transaction(async (tx) => {
    await tx.insert(travelActivities).values({ ...copyOf(activity, now()), id, day: activity.day, position: 0 })
    await copyActivityPhotos(new Map([[activity.id, id]]), tx)
    const column = all.filter((item) => item.day === activity.day).map((item) => item.id)
    column.splice(column.indexOf(activity.id) + 1, 0, id)
    await writePositions(column, tx)
  })
  return { id }
}

/** Moves several activities onto the end of one day, in the order given (task part 14). */
export async function moveActivities(
  userId: string,
  input: { activityIds: string[]; day: number | null },
  database: CustomShellDb = db
) {
  if (input.activityIds.length === 0) return { done: [] as string[] }
  const first = await requireActivity(userId, input.activityIds[0], database)
  const trip = first.trip
  if (input.day !== null && input.day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const all = await liveActivities(trip.id, database)
  const ids = new Set(all.map((activity) => activity.id))
  const moving = input.activityIds.filter((id) => ids.has(id))
  await database.transaction(async (tx) => {
    const at = now()
    const leftFrom = new Set<number | null>()
    for (const id of moving) {
      const activity = all.find((item) => item.id === id)!
      leftFrom.add(activity.day)
      await tx
        .update(travelActivities)
        .set({
          day: input.day,
          startTime: input.day === null ? null : activity.startTime,
          dayPart: input.day === null ? null : activity.dayPart,
          updatedAt: at,
        })
        .where(eq(travelActivities.id, id))
    }
    const stay = all.filter((activity) => activity.day === input.day && !moving.includes(activity.id))
    await writePositions([...stay.map((activity) => activity.id), ...moving], tx)
    for (const day of leftFrom) {
      if (day === input.day) continue
      await writePositions(
        all.filter((activity) => activity.day === day && !moving.includes(activity.id)).map((activity) => activity.id),
        tx
      )
    }
  })
  return { done: moving }
}
