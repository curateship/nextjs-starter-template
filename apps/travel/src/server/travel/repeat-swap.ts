import { and, eq, inArray, isNull } from "drizzle-orm"

import { cityFields } from "@/lib/travel/city"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { canJoin, joinCards } from "@/lib/travel/join-cards"
import { dayNotes, splitTicks } from "@/lib/travel/line-marks"
import { picksDays } from "@/lib/travel/repeat-rules"
import type { RepeatCardInput } from "@/lib/travel/repeat-schemas"
import { covers, NEW_REPEAT, ruleTime } from "@/lib/travel/repeats"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requireActivity, type TravelDb } from "@/server/travel/access"
import { checkedRule, halvesOf, refusePastLimit, requireRepeat, touch, writeClashDays, writeDays, type RepeatRow } from "@/server/travel/repeats"
import { travelActivities, travelActivityPhotos, travelRepeatDays, travelRepeats } from "@/server/travel/schema"
import { blankActivity, columnIds, refuseFullTrip } from "@/server/travel/trips"

/**
 * Cards and repeats made from each other (Travel features 9, parts 108 to
 * 110). A repeat takes the id of the card it was made from, so a note's block,
 * an address and an open panel that point at the card go on pointing at it.
 * The card goes in the same save and never to the Bin, where Put back would
 * make a second one.
 */

/** Takes the cards off the trip, with any photos that aren't the repeat's by now. */
const dropCards = (ids: string[], tx: TravelDb) => tx.delete(travelActivities).where(inArray(travelActivities.id, ids))

/** One card becomes a repeat, and stays on its own day as that day of it (part 108). */
export async function repeatFromCard(userId: string, input: RepeatCardInput, database: CustomShellDb = db) {
  const { activity, trip } = await requireActivity(userId, input.activityId, database)
  if (activity.nights) throw new Error(TRAVEL_ERRORS.stayCantRepeat)
  await refusePastLimit(trip.id, 1, database)
  const at = now()
  const { id, title, typeId, startTime, durationMinutes, place, openingHours, website, menuUrl, phone, costCents, rating, goAgain, locked, photoUrl, photoCredit } = activity
  const { notes, ticks } = splitTicks(activity.notes)
  const times = [{ slot: 0, startTime, durationMinutes }]
  const row: RepeatRow = {
    ...NEW_REPEAT,
    id,
    seriesId: id,
    tripId: trip.id,
    title,
    typeId,
    rule: checkedRule({ ...input.rule, times, byWeekday: [], part: { from: null, to: null } }),
    place,
    openingHours,
    website,
    menuUrl,
    phone,
    notes,
    costCents,
    rating,
    goAgain,
    locked,
    photoUrl,
    photoCredit,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  }
  await database.transaction(async (tx) => {
    await tx.insert(travelRepeats).values(row)
    await tx.update(travelActivityPhotos).set({ activityId: null, repeatId: id }).where(eq(travelActivityPhotos.activityId, id))
    await dropCards([id], tx)
    if (activity.day !== null) {
      const added = picksDays(row.rule)
      await writeDays([row], [{ day: activity.day, slot: 0 }], { done: activity.done, ticks, shown: input.shown && !added, added }, tx)
    }
    // The card's own day was looked at with the card on it, so it never clashes with itself.
    await writeClashDays([row], trip, (input.days ?? []).filter((each) => each.day !== activity.day), tx)
  })
  await touch(trip.id, database)
  return { id }
}

/** Copies of one activity become one repeat on exactly their days (part 109). */
export async function repeatFromCopies(userId: string, activityIds: string[], database: CustomShellDb = db) {
  const { trip } = await requireActivity(userId, activityIds[0], database)
  const cards = await database
    .select()
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), inArray(travelActivities.id, activityIds), isNull(travelActivities.deletedAt)))
  if (cards.length !== new Set(activityIds).size) throw new Error(TRAVEL_ERRORS.activityNotFound)
  if (!canJoin(cards)) throw new Error(TRAVEL_ERRORS.notCopies)
  await refusePastLimit(trip.id, 1, database)
  const at = now()
  const id = await database.transaction(async (tx) => {
    const ids = cards.map((card) => card.id)
    const more = await tx.select().from(travelActivityPhotos).where(inArray(travelActivityPhotos.activityId, ids)).orderBy(travelActivityPhotos.position)
    const { repeat, days, first } = joinCards(cards, (id) => more.filter((photo) => photo.activityId === id), { currency: trip.currency, typeName: String })
    const { photos, ...fields } = repeat
    await tx.insert(travelRepeats).values({ ...NEW_REPEAT, ...fields, id: first, seriesId: first, tripId: trip.id, deletedAt: null, createdAt: at, updatedAt: at })
    if (photos.length) {
      await tx
        .insert(travelActivityPhotos)
        .values(photos.map(({ url, credit }, position) => ({ id: uuid(), repeatId: first, url, credit, position, createdAt: at })))
    }
    await tx.insert(travelRepeatDays).values(days.map((day) => ({ ...day, repeatId: first, updatedAt: at })))
    await dropCards(ids, tx)
    return first
  })
  await touch(trip.id, database)
  return { id }
}

/** One day of a repeat becomes a card with everything it had, and that day has the repeat no more (part 110). */
export async function cardFromRepeat(userId: string, input: { repeatId: string; day: number; slot: number }, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  const { day, slot } = input
  if (day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await refuseFullTrip(trip.id, database)
  const id = uuid()
  await database.transaction(async (tx) => {
    const halves = await halvesOf(repeat, tx)
    const half = halves.find((each) => covers(each.rule, day)) ?? repeat
    const [own] = await tx
      .select()
      .from(travelRepeatDays)
      .where(and(eq(travelRepeatDays.repeatId, half.id), eq(travelRepeatDays.day, day), eq(travelRepeatDays.slot, slot)))
    const { startTime, durationMinutes } = own?.ownTime ?? ruleTime(half.rule, day, slot, trip.startDate)
    const { title, typeId, place, openingHours, website, menuUrl, phone, rating, goAgain, locked, photoUrl, photoCredit } = half
    await tx.insert(travelActivities).values({
      ...blankActivity(trip.id, now()),
      id,
      day,
      position: (await columnIds(trip.id, day, tx)).length,
      title,
      typeId,
      startTime,
      durationMinutes,
      place,
      ...cityFields(place),
      openingHours,
      website,
      menuUrl,
      phone,
      notes: dayNotes(half.notes, own?.ticks ?? null, own?.notes ?? ""),
      // A cost for the whole repeat stays the repeat's, or Budget would count it twice.
      costCents: half.costOnce ? null : half.costCents,
      done: own?.done ?? false,
      rating,
      goAgain,
      locked,
      photoUrl,
      photoCredit,
    })
    const photos = await tx.select().from(travelActivityPhotos).where(eq(travelActivityPhotos.repeatId, half.id))
    if (photos.length) await tx.insert(travelActivityPhotos).values(photos.map((photo) => ({ ...photo, id: uuid(), repeatId: null, activityId: id })))
    const nothing = { done: false, shown: false, ownTime: null, notes: "", ticks: null, overlapOk: null }
    // A day picked by hand is simply no longer picked.
    await writeDays(halves, [{ day, slot }], picksDays(half.rule) ? { ...nothing, added: false, skip: null } : { ...nothing, skip: "card" }, tx)
  })
  await touch(trip.id, database)
  return { id }
}
