import { and, asc, count, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { firstOpenDay } from "@/lib/travel/dates"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { copiedNotes, storedNotes } from "@/lib/travel/notes"
import { MAX_REPEATS, picksDays, type DaySkip, type RepeatRule } from "@/lib/travel/repeat-rules"
import type {
  ClashDays,
  CreateRepeatInput,
  RepeatDayPatch,
  RepeatDaysInput,
  UpdateRepeatInput,
} from "@/lib/travel/repeat-schemas"
import { byPart, covers, hasDaysBefore, NEW_REPEAT, type Repeat } from "@/lib/travel/repeats"
import { switchedOff, switchedOn } from "@/lib/travel/repeat-off"
import { MAX_CARD_PHOTOS, type PhotoCredit } from "@/lib/travel/rules"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { checkPicture, requireTrip, type TravelDb, type TripRow } from "@/server/travel/access"
import { ownNotes } from "@/server/travel/note-places"
import { travelActivityPhotos, travelRepeatDays, travelRepeats, travelTrips } from "@/server/travel/schema"
import { checkTypeId } from "@/server/travel/types"

/**
 * Repeat activities on the server (Travel features 9, stage 2). A repeat is one
 * row, and a day has a row of its own only where it differs. A change to a
 * repeat reaches both halves of one that "From this day on" cut in two, unless
 * it is asked for from a day on. Nothing here touches the trip's cards.
 */

export type RepeatRow = typeof travelRepeats.$inferSelect
type DayRow = typeof travelRepeatDays.$inferSelect

/** The columns the trip page never shows. */
type ServerOnly = "tripId" | "deletedAt" | "createdAt" | "updatedAt"

function toRepeat(row: RepeatRow, days: readonly DayRow[], photos: Repeat["photos"]): Repeat {
  const { tripId: _trip, deletedAt: _deleted, createdAt: _created, updatedAt: _updated, ...rest } = row satisfies Record<ServerOnly, unknown>
  return { ...rest, photos, days: days.map(({ repeatId: _repeat, updatedAt: _at, ...day }) => day) }
}

/** A trip's repeats outside the bin, or only the ones in it, oldest first, each with its days and photos. */
export async function listRepeats(tripId: string, database: Pick<CustomShellDb, "select"> = db, { inBin = false } = {}): Promise<Repeat[]> {
  const rows = await database
    .select()
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, tripId), inBin ? isNotNull(travelRepeats.deletedAt) : isNull(travelRepeats.deletedAt)))
    .orderBy(asc(travelRepeats.createdAt), asc(travelRepeats.id))
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  const [days, photos] = await Promise.all([
    database.select().from(travelRepeatDays).where(inArray(travelRepeatDays.repeatId, ids)).orderBy(asc(travelRepeatDays.day), asc(travelRepeatDays.slot)),
    database
      .select({ repeatId: travelActivityPhotos.repeatId, url: travelActivityPhotos.url, credit: travelActivityPhotos.credit })
      .from(travelActivityPhotos)
      .where(inArray(travelActivityPhotos.repeatId, ids))
      .orderBy(asc(travelActivityPhotos.position)),
  ])
  return rows.map((row) =>
    toRepeat(
      row,
      days.filter((day) => day.repeatId === row.id),
      photos.flatMap(({ repeatId, ...photo }) => (repeatId === row.id ? photo : []))
    )
  )
}

/** A repeat on one of the person's own trips, not in the bin unless asked. Someone else's answers like one that isn't there. */
export async function requireRepeat(userId: string, repeatId: string, database: TravelDb = db, { inBin = false } = {}) {
  const [row] = await database
    .select({ repeat: travelRepeats, trip: travelTrips })
    .from(travelRepeats)
    .innerJoin(travelTrips, eq(travelTrips.id, travelRepeats.tripId))
    .where(
      and(
        eq(travelRepeats.id, repeatId),
        eq(travelTrips.ownerUserId, userId),
        isNull(travelTrips.deletedAt),
        inBin ? isNotNull(travelRepeats.deletedAt) : isNull(travelRepeats.deletedAt)
      )
    )
    .limit(1)
  if (!row) throw new Error(TRAVEL_ERRORS.repeatNotFound)
  return row
}

export async function touch(tripId: string, database: TravelDb) {
  await database.update(travelTrips).set({ updatedAt: now() }).where(eq(travelTrips.id, tripId))
}

export async function refusePastLimit(tripId: string, adding: number, database: TravelDb) {
  const [row] = await database
    .select({ value: count() })
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, tripId), isNull(travelRepeats.deletedAt)))
  if ((row?.value ?? 0) + adding > MAX_REPEATS) throw new Error(TRAVEL_ERRORS.tooManyRepeats)
}

/** Both halves of a repeat, or the one row of a whole one, the earlier half first. */
export async function halvesOf(repeat: RepeatRow, database: TravelDb) {
  const rows = await database
    .select()
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, repeat.tripId), eq(travelRepeats.seriesId, repeat.seriesId), isNull(travelRepeats.deletedAt)))
  return rows.sort(byPart)
}

/** A rule that says something, with each time's number used once. */
export function checkedRule(rule: RepeatRule): RepeatRule {
  if (new Set(rule.times.map((time) => time.slot)).size !== rule.times.length) throw new Error(TRAVEL_ERRORS.repeatTimesTwice)
  if (rule.kind === "weekdays" && !rule.weekdays.length) throw new Error(TRAVEL_ERRORS.repeatNoWeekday)
  if (rule.from !== null && rule.to !== null && rule.to < rule.from) throw new Error(TRAVEL_ERRORS.repeatEndsFirst)
  return { ...rule, weekdays: [...new Set(rule.weekdays)] }
}

export async function createRepeat(userId: string, input: CreateRepeatInput, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  await checkTypeId(userId, input.typeId, database)
  await refusePastLimit(trip.id, 1, database)
  const at = now()
  const id = uuid()
  const row: RepeatRow = {
    ...NEW_REPEAT,
    tripId: trip.id,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
    id,
    seriesId: id,
    title: input.title,
    typeId: input.typeId ?? null,
    rule: checkedRule({ ...input.rule, part: { from: null, to: null } }),
  }
  await database.transaction(async (tx) => {
    await tx.insert(travelRepeats).values(row)
    await writeClashDays([row], trip, input.days ?? [], tx)
  })
  await touch(trip.id, database)
  return { id }
}

/**
 * Cuts a half in two at a day. The days from it on keep the half's id, so the
 * open repeat, its notes being typed included, stays what it was. The days
 * before it go to a new row, with their Done ticks and their photos.
 */
async function cutAt(half: RepeatRow, day: number, tx: TravelDb): Promise<RepeatRow> {
  await refusePastLimit(half.tripId, 1, tx)
  const at = now()
  const before = { ...half, id: uuid(), rule: { ...half.rule, part: { ...half.rule.part, to: day - 1 } }, updatedAt: at }
  const after = { ...half, rule: { ...half.rule, part: { ...half.rule.part, from: day } }, updatedAt: at }
  await tx.insert(travelRepeats).values(before)
  await tx.update(travelRepeats).set({ rule: after.rule, updatedAt: at }).where(eq(travelRepeats.id, half.id))
  await tx
    .update(travelRepeatDays)
    .set({ repeatId: before.id })
    .where(and(eq(travelRepeatDays.repeatId, half.id), lt(travelRepeatDays.day, day)))
  await copyRepeatPhotos(new Map([[half.id, before.id]]), tx)
  return after
}

/** The halves a change from a day on reaches, once the one that day is in has been cut there. On its first day nothing is cut. */
async function halvesFrom(halves: RepeatRow[], day: number, startDate: string | null, tx: TravelDb) {
  const on = halves.find((half) => covers(half.rule, day)) ?? halves.at(-1)!
  const later = halves.slice(halves.indexOf(on) + 1)
  const days = await tx.select({ day: travelRepeatDays.day }).from(travelRepeatDays).where(eq(travelRepeatDays.repeatId, on.id))
  const cuts = covers(on.rule, day) && hasDaysBefore({ rule: on.rule, days }, day, startDate)
  return [cuts ? await cutAt(on, day, tx) : on, ...later]
}

/** The rule's parts that say how its days are counted. One changed from a day on counts from that day. */
const PATTERN = ["kind", "every", "everyOther", "weekdays"] as const satisfies readonly (keyof RepeatRule)[]

export async function updateRepeat(userId: string, input: UpdateRepeatInput, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  await checkTypeId(userId, input.patch.typeId, database)
  const { fromDay } = input
  if (fromDay !== null && fromDay > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const { rule: rulePatch, notes: written, ...patch } = input.patch
  const notes = written === undefined ? undefined : await ownNotes(userId, written, database)
  await database.transaction(async (tx) => {
    const all = await halvesOf(repeat, tx)
    const halves = fromDay === null ? all : await halvesFrom(all, fromDay, trip.startDate, tx)
    for (const half of halves) {
      let { rule } = half
      if (rulePatch) {
        // The first day is the whole repeat's, so a change from a day on leaves it, unless the days are now counted anew.
        const { from, ...rest } = rulePatch
        const recounts = fromDay !== null && PATTERN.some((key) => rulePatch[key] !== undefined)
        rule = checkedRule({ ...rule, ...rest, ...(recounts ? { from: fromDay } : fromDay === null && from !== undefined ? { from } : {}) })
        // A new last day reaches past where a deleted half had left it.
        if (rest.to !== undefined && half === halves.at(-1)) rule = { ...rule, part: { ...rule.part, to: null } }
      }
      const values = { ...patch, ...(notes === undefined ? {} : { notes }), rule, updatedAt: now() }
      await tx.update(travelRepeats).set(values).where(eq(travelRepeats.id, half.id))
    }
    if (input.days?.length) await writeClashDays(await halvesOf(repeat, tx), trip, input.days, tx)
  })
  await touch(trip.id, database)
}

/** Writes one patch to some days of a repeat, each on the half it is in, and drops the rows that now say nothing. */
export async function writeDays(
  halves: readonly RepeatRow[],
  days: readonly { day: number; slot: number }[],
  patch: Omit<RepeatDayPatch, "skip"> & { skip?: DaySkip | null },
  tx: TravelDb
) {
  const at = now()
  const { notes, skip, ...rest } = patch
  const values = {
    ...rest,
    ...(notes === undefined ? {} : { notes: storedNotes(notes) }),
    ...(skip === undefined ? {} : { skip, rain: skip === "rain" ? (patch.rain ?? null) : null }),
  }
  const rows = days.flatMap(({ day, slot }) => {
    const half = halves.find((each) => covers(each.rule, day))
    return half ? [{ repeatId: half.id, day, slot, ...values, updatedAt: at }] : []
  })
  if (!rows.length) return
  await tx
    .insert(travelRepeatDays)
    .values(rows)
    .onConflictDoUpdate({
      target: [travelRepeatDays.repeatId, travelRepeatDays.day, travelRepeatDays.slot],
      set: { ...values, updatedAt: at },
    })
  await tx.delete(travelRepeatDays).where(
    and(
      inArray(travelRepeatDays.repeatId, [...new Set(rows.map((row) => row.repeatId))]),
      eq(travelRepeatDays.added, false),
      eq(travelRepeatDays.shown, false),
      isNull(travelRepeatDays.skip),
      isNull(travelRepeatDays.ownTime),
      eq(travelRepeatDays.done, false),
      eq(travelRepeatDays.notes, ""),
      isNull(travelRepeatDays.ticks),
      isNull(travelRepeatDays.overlapOk)
    )
  )
}

/** The answer to the clash question (parts 19 and 20): the days to skip, and the ones at another time. */
export async function writeClashDays(halves: readonly RepeatRow[], trip: TripRow, days: ClashDays, tx: TravelDb) {
  if (days.some((each) => each.day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const skipped = days.filter((each) => each.skip)
  if (skipped.length) await writeDays(halves, skipped, { skip: "hand" }, tx)
  for (const { day, slot, ownTime, skip } of days) if (!skip && ownTime !== undefined) await writeDays(halves, [{ day, slot }], { ownTime }, tx)
}

/** One change to one day of a repeat, or the same to several (parts 11, 13, 15 and 120). */
export async function setRepeatDays(userId: string, input: RepeatDaysInput, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  if (input.days.some((each) => each.day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const { notes } = input.patch
  const patch = notes === undefined ? input.patch : { ...input.patch, notes: await ownNotes(userId, notes, database) }
  await database.transaction(async (tx) => writeDays(await halvesOf(repeat, tx), input.days, patch, tx))
  await touch(trip.id, database)
}

/**
 * No repeats on this day, and Bring repeats back (part 15). Each time of each
 * repeat gets its own skip, so a changed time and a Done tick are still there
 * when they come back. A day made into a card of its own stays one.
 */
export async function skipRepeatsOn(userId: string, input: { tripId: string; day: number; skip: boolean }, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { day, skip } = input
  if (day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await database.transaction(async (tx) => {
    const repeats = await listRepeats(trip.id, tx)
    const rows = await tx.select().from(travelRepeats).where(and(eq(travelRepeats.tripId, trip.id), isNull(travelRepeats.deletedAt)))
    for (const repeat of repeats) {
      if (!covers(repeat.rule, day)) continue
      const own = repeat.days.filter((row) => row.day === day)
      const slots = picksDays(repeat.rule)
        ? own.filter((row) => row.added).map((row) => row.slot)
        : new Set([...repeat.rule.times.map((time) => time.slot), ...own.map((row) => row.slot)])
      const changing = [...slots].filter((slot) => {
        const was = own.find((row) => row.slot === slot)?.skip ?? null
        return skip ? was !== "hand" && was !== "card" : was === "hand"
      })
      if (!changing.length) continue
      await writeDays(rows.filter((row) => row.id === repeat.id), changing.map((slot) => ({ day, slot })), { skip: skip ? "hand" : null }, tx)
    }
  })
  await touch(trip.id, database)
}

/**
 * The switch in Trip settings' Repeats and in its panel (part 119). Off, it is on no day from today on, or from the
 * first one before the trip. On again, only the days that passed meanwhile stay without it.
 */
export async function switchRepeat(userId: string, input: { repeatId: string; on: boolean }, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  const from = firstOpenDay(trip)
  await database.transaction(async (tx) => {
    for (const half of await halvesOf(repeat, tx)) {
      const offDays = input.on ? switchedOn(half.offDays, from) : switchedOff(half.offDays, from)
      await tx.update(travelRepeats).set({ offDays, updatedAt: now() }).where(eq(travelRepeats.id, half.id))
    }
  })
  await touch(trip.id, database)
}

/** Into the trip's bin, off every day or from a day on. Its Done ticks go with it, and come back with it. */
export async function binRepeat(userId: string, input: { repeatId: string; fromDay: number | null }, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  await database.transaction(async (tx) => {
    const all = await halvesOf(repeat, tx)
    const going = input.fromDay === null ? all : await halvesFrom(all, input.fromDay, trip.startDate, tx)
    const at = now()
    await tx.update(travelRepeats).set({ deletedAt: at, updatedAt: at }).where(inArray(travelRepeats.id, going.map((half) => half.id)))
  })
  await touch(trip.id, database)
}

/** The rows one Delete put in the bin together: both halves of a repeat are one row there. */
const deletedWith = (repeat: RepeatRow) =>
  and(eq(travelRepeats.tripId, repeat.tripId), eq(travelRepeats.seriesId, repeat.seriesId), eq(travelRepeats.deletedAt, repeat.deletedAt!))

export async function restoreRepeat(userId: string, repeatId: string, database: CustomShellDb = db) {
  const { repeat, trip } = await requireRepeat(userId, repeatId, database, { inBin: true })
  await database.transaction(async (tx) => bringBack([repeat], trip.id, tx))
  await touch(trip.id, database)
}

/** Every repeat in a trip's bin, for Put all back. */
export async function restoreRepeatsOfTrip(tripId: string, tx: TravelDb) {
  await bringBack(await tx.select().from(travelRepeats).where(and(eq(travelRepeats.tripId, tripId), isNotNull(travelRepeats.deletedAt))), tripId, tx)
}

async function bringBack(binned: readonly RepeatRow[], tripId: string, tx: TravelDb) {
  for (const repeat of binned) {
    const back = await tx.select({ id: travelRepeats.id }).from(travelRepeats).where(deletedWith(repeat))
    if (!back.length) continue
    await refusePastLimit(tripId, back.length, tx)
    await tx.update(travelRepeats).set({ deletedAt: null, updatedAt: now() }).where(inArray(travelRepeats.id, back.map((row) => row.id)))
    // A half left behind may have been given a later last day meanwhile. Each half ends where the next begins.
    const halves = await halvesOf(repeat, tx)
    for (const [index, half] of halves.entries()) {
      const next = halves[index + 1]?.rule.part.from
      if (next == null || half.rule.part.to === next - 1) continue
      const rule = { ...half.rule, part: { ...half.rule.part, to: next - 1 } }
      await tx.update(travelRepeats).set({ rule }).where(eq(travelRepeats.id, half.id))
    }
  }
}

/** Delete for good, from the bin. */
export async function purgeRepeat(userId: string, repeatId: string, database: CustomShellDb = db) {
  const { repeat } = await requireRepeat(userId, repeatId, database, { inBin: true })
  await database.delete(travelRepeats).where(deletedWith(repeat))
}

/** Repeats binned before a date go for good. */
export async function purgeOldRepeats(tripId: string, before: Date, database: TravelDb) {
  await database.delete(travelRepeats).where(and(eq(travelRepeats.tripId, tripId), isNotNull(travelRepeats.deletedAt), lt(travelRepeats.deletedAt, before)))
}

export type RepeatBinEntry = { id: string; title: string; typeId: string | null; deletedAt: string }

/** One row for each repeat in the trip's bin. One cut in two is named by its later half, as Trip settings names it. */
export async function listRepeatBin(userId: string, tripId: string, database: CustomShellDb = db): Promise<RepeatBinEntry[]> {
  await requireTrip(userId, tripId, database)
  const rows = await database
    .select({ id: travelRepeats.id, seriesId: travelRepeats.seriesId, title: travelRepeats.title, typeId: travelRepeats.typeId, rule: travelRepeats.rule, deletedAt: travelRepeats.deletedAt })
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, tripId), isNotNull(travelRepeats.deletedAt)))
    .orderBy(asc(travelRepeats.createdAt), asc(travelRepeats.id))
  const entries = new Map<string, RepeatBinEntry>()
  for (const { seriesId, deletedAt, rule: _rule, ...row } of rows.sort(byPart)) {
    const at = deletedAt!.toISOString()
    entries.set(seriesId + at, { ...row, deletedAt: at })
  }
  return [...entries.values()]
}

export async function countRepeatBin(tripId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select({ value: sql<number>`count(distinct (${travelRepeats.seriesId}, ${travelRepeats.deletedAt}))`.mapWith(Number) })
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, tripId), isNotNull(travelRepeats.deletedAt)))
  return row?.value ?? 0
}

/** Sets a repeat's whole row of photos, on both halves, as `setActivityPhotos` does for a card. */
export async function setRepeatPhotos(
  userId: string,
  input: { repeatId: string; photos: { url: string; credit: PhotoCredit | null }[] },
  database: CustomShellDb = db
) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  if (input.photos.length > MAX_CARD_PHOTOS) throw new Error(TRAVEL_ERRORS.tooManyPhotos)
  for (const photo of input.photos) await checkPicture(userId, photo.url, photo.credit, database)
  const [first, ...rest] = input.photos
  const at = now()
  await database.transaction(async (tx) => {
    const ids = (await halvesOf(repeat, tx)).map((half) => half.id)
    await tx
      .update(travelRepeats)
      .set({ photoUrl: first?.url ?? null, photoCredit: first?.credit ?? null, updatedAt: at })
      .where(inArray(travelRepeats.id, ids))
    await tx.delete(travelActivityPhotos).where(inArray(travelActivityPhotos.repeatId, ids))
    if (rest.length) {
      await tx.insert(travelActivityPhotos).values(
        ids.flatMap((repeatId) => rest.map((photo, position) => ({ id: uuid(), repeatId, url: photo.url, credit: photo.credit, position, createdAt: at })))
      )
    }
  })
  await touch(trip.id, database)
}

/** Copies each repeat's photos onto its copy. `ids` maps the old one to the new. */
export async function copyRepeatPhotos(ids: ReadonlyMap<string, string>, database: TravelDb) {
  const rows = await database.select().from(travelActivityPhotos).where(inArray(travelActivityPhotos.repeatId, [...ids.keys()]))
  if (!rows.length) return
  await database.insert(travelActivityPhotos).values(rows.map((row) => ({ ...row, id: uuid(), repeatId: ids.get(row.repeatId!)!, createdAt: now() })))
}

/**
 * Copy trip's repeats (part 34): no Done ticks, no rating and no changed days, as copied cards have none. The days one
 * was put on by hand are all it has, so those come too, with their times and notes.
 */
export async function copyRepeats(from: { tripId: string; to: string; cards: ReadonlyMap<string, string> }, tx: TravelDb) {
  const rows = await tx.select().from(travelRepeats).where(and(eq(travelRepeats.tripId, from.tripId), isNull(travelRepeats.deletedAt)))
  if (!rows.length) return
  const at = now()
  const ids = new Map(rows.map((row) => [row.id, uuid()]))
  const series = new Map(rows.map((row) => [row.seriesId, uuid()]))
  await tx.insert(travelRepeats).values(
    rows.map((row) => ({
      ...row,
      id: ids.get(row.id)!,
      seriesId: series.get(row.seriesId)!,
      tripId: from.to,
      notes: copiedNotes(row.notes, from.cards),
      rating: null,
      goAgain: false,
      offDays: [],
      createdAt: at,
      updatedAt: at,
    }))
  )
  await copyRepeatPhotos(ids, tx)
  const days = await tx
    .select()
    .from(travelRepeatDays)
    .where(and(inArray(travelRepeatDays.repeatId, [...ids.keys()]), eq(travelRepeatDays.added, true), isNull(travelRepeatDays.skip)))
  if (!days.length) return
  await tx.insert(travelRepeatDays).values(
    days.map(({ day, slot, ownTime, notes, repeatId }) => ({
      repeatId: ids.get(repeatId)!, day, slot, added: true, ownTime, notes: copiedNotes(notes, from.cards), updatedAt: at,
    }))
  )
}
