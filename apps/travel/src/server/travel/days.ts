import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm"

import { cityRecordOf } from "@/lib/travel/city"
import { sortColumn } from "@/lib/travel/board"
import { daysBetween } from "@/lib/travel/dates"
import { MAX_TRIP_DAYS, partOfTime } from "@/lib/travel/rules"
import type { CardTimes, SplitActivityInput } from "@/lib/travel/schemas"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { now, uuid } from "@/server/auth/security"
import { copyActivityPhotos } from "@/server/travel/activity-photos"
import { db, type CustomShellDb } from "@/server/db"
import { requireActivity, requireTrip, type ActivityRow, type TripRow } from "@/server/travel/access"
import { travelActivities, travelActivityTypes, travelTrips } from "@/server/travel/schema"
import { dayInfoAfterSwap, dayInfoInOrder, orderAfterMove, placeSwap, readDayInfo } from "@/lib/travel/trip-days"
import { blankActivity, MAX_ACTIVITIES, writePositions, writeTimes } from "@/server/travel/trips"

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
  // The days that hold a card, the bin's included, since a binned card keeps the day it had.
  const held = await tx
    .selectDistinct({ day: travelActivities.day })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNotNull(travelActivities.day)))
  const moves = held.flatMap(({ day }) => {
    const next = day === null ? null : map(day)
    return day !== null && next !== null && next !== day ? [{ day, next }] : []
  })
  if (moves.length === 0) return
  // Every card moves in one query, which reads each card's old day before it writes any new one.
  const next = sql.join(
    moves.map((move) => sql`when ${move.day}::smallint then ${move.next}::smallint`),
    sql` `
  )
  await tx
    .update(travelActivities)
    .set({ day: sql`case ${travelActivities.day} ${next} end`, updatedAt: now() })
    .where(
      and(
        eq(travelActivities.tripId, trip.id),
        inArray(
          travelActivities.day,
          moves.map((move) => move.day)
        )
      )
    )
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
    // An idea keeps its time (Travel features 9, part 64), and has no part of a day.
    .set({ day: null, dayPart: null, updatedAt: at })
    .where(inArray(travelActivities.id, ids))
  // Day by day, as they were on the board.
  const ideas = all.filter((activity) => activity.day === null)
  await writePositions([...ideas, ...lost.sort((a, b) => a.day! - b.day!)].map((activity) => activity.id), tx)
  return []
}

/** Adds empty days after `after` (0 puts them first), one unless told. Later days move along. All of them or none. */
export async function addDays(
  userId: string,
  input: { tripId: string; after: number; count?: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { count = 1 } = input
  if (trip.days + count > MAX_TRIP_DAYS) throw new Error(TRAVEL_ERRORS.tooManyDays)
  const after = Math.max(0, Math.min(input.after, trip.days))
  await database.transaction(async (tx) => {
    await renumberDays(trip, (day) => (day > after ? day + count : day), tx)
    const dayInfo = readDayInfo(trip)
    // A day put inside a description shared by the days around it has it too (Travel features 9, part 104).
    const [before, next] = [dayInfo[after - 1], dayInfo[after]]
    const made = before?.shared && before.shared === next?.shared ? { note: before.note, shared: before.shared } : { note: "" }
    dayInfo.splice(after, 0, ...Array.from({ length: count }, () => made))
    await tx
      .update(travelTrips)
      .set({ days: trip.days + count, dayInfo, updatedAt: now() })
      .where(eq(travelTrips.id, trip.id))
  })
}

/**
 * Removes days, all of them or none, leaving the trip at least one. Their
 * activities go to the bin or to Ideas, as asked, and later days move back. On
 * a dated trip the end date moves with it, because the end is the start plus
 * the number of days. Answers with the ids binned.
 */
export async function removeDays(
  userId: string,
  input: { tripId: string; days: number[]; activities: "bin" | "ideas" },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const going = new Set(input.days)
  if ([...going].some((day) => day < 1 || day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  if (going.size >= trip.days) throw new Error(TRAVEL_ERRORS.lastDay)
  return database.transaction(async (tx) => {
    const at = now()
    const binned = await clearDays(trip.id, (day) => going.has(day), input.activities, at, tx)
    // Binned cards keep the day they had, so putting one back finds a day
    // that may have moved; the bin puts it on the nearest day that exists.
    await renumberDays(trip, (day) => (going.has(day) ? null : day - [...going].filter((gone) => gone < day).length), tx)
    const dayInfo = readDayInfo(trip).filter((_, index) => !going.has(index + 1))
    await tx
      .update(travelTrips)
      .set({ days: trip.days - going.size, dayInfo, updatedAt: at })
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
export function moveDay(userId: string, { tripId, from, to }: { tripId: string; from: number; to: number }, database: CustomShellDb = db) {
  return moveDays(userId, { tripId, days: [from], after: to > from ? to : to - 1 }, database)
}

/** Moves whole days after another one, 0 for the start, in their own order (Travel features 9, part 149). Their cards, hours and descriptions go with them. */
export async function moveDays(
  userId: string,
  input: { tripId: string; days: number[]; after: number },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const moving = [...new Set(input.days)]
  const isDay = (day: number) => day >= 1 && day <= trip.days
  if (!moving.every(isDay) || (input.after !== 0 && !isDay(input.after))) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const order = orderAfterMove(trip.days, moving, input.after)
  if (order.every((day, index) => day === index + 1)) return
  await database.transaction(async (tx) => {
    await renumberDays(trip, (day) => order.indexOf(day) + 1 || day, tx)
    await tx
      .update(travelTrips)
      .set({ dayInfo: dayInfoInOrder(readDayInfo(trip), order, moving, uuid), updatedAt: now() })
      .where(eq(travelTrips.id, trip.id))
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
    const placed = [cards.filter((card) => !card.deletedAt), cards.filter((card) => card.deletedAt)].flatMap((each) => [...placeSwap(each, from, to)])
    if (placed.length) {
      const rows = sql.join(
        placed.map(([id, { day, position }]) => sql`(${id}::varchar, ${day}::smallint, ${position}::integer)`),
        sql`, `
      )
      await tx
        .update(travelActivities)
        .set({ day: sql`placed.day`, position: sql`placed.position` })
        .from(sql`(values ${rows}) as placed(id, day, position)`)
        .where(sql`${travelActivities.id} = placed.id`)
    }
    // Only a card that changed day counts as changed.
    const moved = placed.flatMap(([id, { day }]) => (dayOf.get(id) !== day ? [id] : []))
    if (moved.length) await tx.update(travelActivities).set({ updatedAt: at }).where(inArray(travelActivities.id, moved))
    const dayInfo = dayInfoAfterSwap(readDayInfo(trip), from, to)
    await tx.update(travelTrips).set({ dayInfo, updatedAt: at }).where(eq(travelTrips.id, trip.id))
  })
}

/** What a copy of an activity keeps: everything except Done, the rating and "would go again". */
function copyOf(activity: ActivityRow, at: Date): Omit<ActivityRow, "id" | "day" | "position"> {
  const { id: _id, day: _day, position: _position, ...rest } = activity
  return { ...rest, done: false, rating: null, goAgain: false, overlapOk: null, deletedAt: null, createdAt: at, updatedAt: at }
}

/**
 * Copies days' activities onto the end of others (task part 11), several pairs
 * in one save: a day to many (Travel features 9, part 148), or days to as many
 * others (part 149). The 500 a trip holds is checked for all of them first.
 * Repeats aren't copied. Returns the new ids.
 */
export async function copyDays(
  userId: string,
  input: { tripId: string; copies: { from: number; to: number }[] },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (input.copies.some(({ from, to }) => Math.min(from, to) < 1 || Math.max(from, to) > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const all = await liveActivities(trip.id, database)
  const at = now()
  const filled = new Map<number, number>()
  const pairs = input.copies.map(({ from, to }) => {
    const source = all.filter((activity) => activity.day === from)
    const startAt = filled.get(to) ?? all.filter((activity) => activity.day === to).length
    filled.set(to, startAt + source.length)
    return source.map((activity, index) => ({ from: activity.id, made: { ...copyOf(activity, at), id: uuid(), day: to, position: startAt + index } }))
  })
  const made = pairs.flat().map((pair) => pair.made)
  if (all.length + made.length > MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  if (made.length) {
    await database.transaction(async (tx) => {
      await tx.insert(travelActivities).values(made)
      // Each copy keeps its card's row of photos (Travel features 3, part 5).
      for (const copied of pairs) await copyActivityPhotos(new Map(copied.map((pair) => [pair.from, pair.made.id])), tx)
    })
  }
  return { created: made.map((activity) => activity.id) }
}

/** A copy of one activity, right under it in its column (task part 15), at the time asked for (Travel features 9, part 67). */
export async function duplicateActivity(
  userId: string,
  { activityId, startTime }: { activityId: string; startTime?: string | null },
  database: CustomShellDb = db
) {
  const { activity, trip } = await requireActivity(userId, activityId, database)
  const all = await liveActivities(trip.id, database)
  if (all.length >= MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const id = uuid()
  await database.transaction(async (tx) => {
    const copy = copyOf(activity, now())
    await tx.insert(travelActivities).values({ ...copy, startTime: startTime ?? copy.startTime, id, day: activity.day, position: 0 })
    await copyActivityPhotos(new Map([[activity.id, id]]), tx)
    await writePositions(withAfter(all, activity, id), tx)
  })
  return { id }
}

/** A card's column with a new card right under it. */
function withAfter(all: readonly ActivityRow[], activity: ActivityRow, id: string) {
  const column = all.filter((item) => item.day === activity.day).map((item) => item.id)
  column.splice(column.indexOf(activity.id) + 1, 0, id)
  return column
}

/**
 * One card made two (Travel features 9, part 66). Both have the name, the
 * place and the type. The first keeps the rest, such as the notes, the cost,
 * the photos and Done, so the cost is never counted twice.
 */
export async function splitActivity(userId: string, input: SplitActivityInput, database: CustomShellDb = db) {
  const { activity, trip } = await requireActivity(userId, input.activityId, database)
  const all = await liveActivities(trip.id, database)
  if (all.length >= MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const at = now()
  const id = uuid()
  await database.transaction(async (tx) => {
    await tx.update(travelActivities).set({ durationMinutes: input.firstMinutes, updatedAt: at }).where(eq(travelActivities.id, activity.id))
    await tx.insert(travelActivities).values({
      ...blankActivity(trip.id, at),
      id,
      day: activity.day,
      position: 0,
      title: activity.title,
      typeId: activity.typeId,
      place: activity.place,
      ...cityRecordOf(activity),
      openingHours: activity.openingHours,
      website: activity.website,
      menuUrl: activity.menuUrl,
      phone: activity.phone,
      ...input.second,
    })
    await writePositions(withAfter(all, activity, id), tx)
  })
  return { id }
}

/** A copy of one card at the end of each day picked, at the same time (Travel features 9, part 68). All of them or none. */
export async function copyToDays(userId: string, input: { activityId: string; days: number[] }, database: CustomShellDb = db) {
  const { activity, trip } = await requireActivity(userId, input.activityId, database)
  const to = [...new Set(input.days)]
  if (to.some((day) => day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const all = await liveActivities(trip.id, database)
  if (all.length + to.length > MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  if (to.length === 0) return
  const copy = copyOf(activity, now())
  const made = to.map((day) => ({ ...copy, id: uuid(), day, position: all.filter((item) => item.day === day).length }))
  await database.transaction(async (tx) => {
    await tx.insert(travelActivities).values(made)
    for (const { id } of made) await copyActivityPhotos(new Map([[activity.id, id]]), tx)
  })
}

/** Gives cards of one trip new start times, all of them or none, such as Swap times (Travel features 9, part 57). */
export async function setCardTimes(userId: string, input: { tripId: string; times: CardTimes }, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  await database.transaction((tx) => writeTimes(trip.id, input.times, tx))
}

/** Lock times and Unlock times, for every timed card on a day (Travel features 9, part 63). */
export async function lockDayTimes(userId: string, input: { tripId: string; day: number; locked: boolean }, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  await database
    .update(travelActivities)
    .set({ locked: input.locked, updatedAt: now() })
    .where(
      and(
        eq(travelActivities.tripId, trip.id),
        eq(travelActivities.day, input.day),
        isNotNull(travelActivities.startTime),
        isNull(travelActivities.deletedAt)
      )
    )
}

/**
 * Clear times (Travel features 9, part 73): every card on the day but the
 * locked ones loses its start time. Each keeps the part of the day it was in,
 * which is what keeps the day in the order it had.
 */
export async function clearDayTimes(userId: string, input: { tripId: string; day: number }, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  const column = sortColumn((await liveActivities(trip.id, database)).filter((activity) => activity.day === input.day))
  const cleared = column.flatMap(({ id, startTime, locked }) => (startTime && !locked ? [{ id, dayPart: partOfTime(startTime) }] : []))
  await database.transaction(async (tx) => {
    if (cleared.length) {
      const rows = sql.join(
        cleared.map(({ id, dayPart }) => sql`(${id}::varchar, ${dayPart}::varchar)`),
        sql`, `
      )
      await tx
        .update(travelActivities)
        .set({ startTime: null, dayPart: sql`cleared.day_part`, updatedAt: now() })
        .from(sql`(values ${rows}) as cleared(id, day_part)`)
        .where(sql`${travelActivities.id} = cleared.id`)
    }
    await writePositions(column.map((activity) => activity.id), tx)
  })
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
    const leftFrom = new Set(all.filter((activity) => moving.includes(activity.id)).map((activity) => activity.day))
    if (moving.length) {
      await tx
        .update(travelActivities)
        // An idea has no part of a day. A card on a day keeps the one it had.
        .set({ day: input.day, ...(input.day === null ? { dayPart: null } : {}), updatedAt: now() })
        .where(inArray(travelActivities.id, moving))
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
