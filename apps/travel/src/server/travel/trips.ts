import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import type { ActivityType, BuiltinType } from "@/lib/travel/activity-types"
import { droppedOrder, sortColumn } from "@/lib/travel/board"
import { alreadyOnTripMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import { spellTags } from "@/lib/travel/tags"
import type {
  CardTimes,
  CreateActivityInput,
  CreateTripInput,
  DayHoursInput,
  UpdateActivityInput,
  UpdateTripInput,
} from "@/lib/travel/schemas"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  checkPicture,
  requireActivity,
  requireTrip,
  type ActivityRow,
  type TravelDb,
  type TripRow,
} from "@/server/travel/access"
import {
  activityCity,
  travelActivities,
  travelActivityTypes,
  travelTripNotes,
  travelRepeats,
  travelTrips,
} from "@/server/travel/schema"
import type { Repeat } from "@/lib/travel/repeats"
import { SKY_COVER } from "@/lib/notes/page-cover"
import type { SavedView } from "@/lib/saved-views"
import { hoursOfTrip, sameHours, spanOfHours } from "@/lib/travel/day-times"
import { LATEST_END, readTripHours, type DayInfo, type HoursSpan } from "@/lib/travel/rules"
import { describeDays, readDayInfo, stretchDescription } from "@/lib/travel/trip-days"
import type { SavedCopy } from "@/lib/travel/place-copies"
import { tripCities } from "@/lib/travel/trip-cities"
import { cityFields, countryAt, NO_CITY, type City } from "@/lib/travel/city"
import { ALL_TRIPS_VIEW_SCREEN, shownTripViews, tripViewScreen } from "@/lib/travel/trip-views"
import { deleteSavedViewsFor, listSavedViews } from "@/server/saved-views"
import { citiesAreDue } from "@/server/travel/place-cities"
import { ownNotes } from "@/server/travel/note-places"
import { savedCopyOf } from "@/server/travel/place-copies"
import { checkTypeId, listTypes } from "@/server/travel/types"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import { listTripPhotos, type ActivityPhoto } from "@/server/travel/activity-photos"
import { listBeenHere, type BeenHere } from "@/server/travel/been-here"
import { savedActivityIds } from "@/server/travel/held-places"
import { bringRepeats } from "@/server/travel/repeats-from-last-trip"
import { countRepeatBin, listRepeats } from "@/server/travel/repeats"
import { NOTE_ORDER } from "@/server/travel/trip-notes"
import { isTimeZone } from "@/server/travel/weather"

export const MAX_ACTIVITIES = 500

/** One row of the Trips table. */
export type TripListRow = {
  id: string
  name: string
  destination: string | null
  /** The destination's country as two letters, or null while it isn't known (Travel features 8, part 1). */
  country: string | null
  /** Every country the trip goes to: the destination's, then those its days' addresses name (part 2). */
  countries: string[]
  days: number
  startDate: string | null
  currency: string
  status: TripRow["status"]
  coverUrl: string | null
  tags: string[]
  isSample: boolean
  archived: boolean
  /** When the trip went into the bin, or null (Travel features part 8). */
  deletedAt: string | null
  activityCount: number
  /** Whether Copy trip asks to bring its repeats (Travel features 9, part 34). */
  hasRepeats: boolean
  /** The average of the stars given to its cards, or null with none rated (the Trips table's Rating column). */
  rating: number | null
  timeZone: string | null
  /** The cities it goes to, in the order he visits them (Travel features 11, part 30). A copy kept in the browser from before has none. */
  cities?: City[]
  createdAt: string
}

export type TripsPage = {
  trips: TripListRow[]
  /** Some trip's destination was never looked up for its country, or the search failed (`fillTripCountries`). */
  countriesDue: boolean
  /** A place still needs its city read, which the dashboard asks for once it has loaded (Travel features 11, part 2). */
  citiesDue: boolean
}

export type Activity = Omit<ActivityRow, "createdAt" | "updatedAt" | "deletedAt"> & {
  updatedAt: string
}

/** One of a trip's notes, from the note icon beside its cog, pinned or not (Travel features 4, part 7). */
export type TripNote = { id: string; body: string; pinned: boolean; createdAt: string; updatedAt: string }

/** What a trip's row holds that its page never shows. */
type ServerOnly =
  | "ownerUserId"
  | "createdAt"
  | "updatedAt"
  | "archivedAt"
  | "deletedAt"
  | "calendarToken"
  | "timeZoneGuessed"
  | "destinationCountryFor"
  | "destinationLat"
  | "destinationLng"
  | "destinationPointFor"

export type Trip = Omit<TripRow, ServerOnly> & {
  /** The destination's country as two letters, or null while it isn't known for the destination as it is now. */
  destinationCountry: string | null
  archived: boolean
  hasCalendarLink: boolean
}

/** Everything the trip page draws, loaded in one go. */
export type TripPage = {
  trip: Trip
  activities: Activity[]
  types: ActivityType[]
  notes: TripNote[]
  binCount: number
  /** The person's saved views: the ones for every trip, then this trip's own (Travel features 6, part 10). */
  views: SavedView[]
  /** Each card's photos after its first, in its row's order (Travel features 3, part 5). */
  photos: ActivityPhoto[]
  /** Every repeat, oldest first, with the days that differ (Travel features 9, stage 2). Read it with `repeatsOf`. */
  repeats?: Repeat[]
  /** Cards whose place was done on another trip (Travel features 3, part 10). */
  beenHere: BeenHere[]
  /** Cards whose place is already in Places. */
  savedIds: string[]
  /**
   * Every tag on the person's trips outside the bin, A to Z, for Trip settings to offer (Travel polish 4,
   * part 16). A copy of the page kept in the browser from before that has none.
   */
  tagsInUse?: string[]
}

function toTrip(row: TripRow): Trip {
  const {
    ownerUserId: _owner,
    createdAt: _created,
    updatedAt: _updated,
    archivedAt,
    deletedAt: _deleted,
    calendarToken,
    timeZoneGuessed: _guessed,
    destinationCountry,
    destinationCountryFor,
    destinationLat: _lat,
    destinationLng: _lng,
    destinationPointFor: _pointFor,
    ...rest
  } = row
  return {
    ...rest,
    destinationCountry: destinationCountryFor === row.destination ? destinationCountry : null,
    archived: archivedAt !== null,
    hasCalendarLink: calendarToken !== null,
  }
}

export function toActivity(row: ActivityRow): Activity {
  const { createdAt: _created, deletedAt: _deleted, updatedAt, ...rest } = row
  return { ...rest, updatedAt: updatedAt.toISOString() }
}

/**
 * The countries in the addresses on each trip's days (Travel features 8, part
 * 2). Ideas, the bin and Flight cards say nothing, so a change of planes in
 * Frankfurt doesn't make it a trip to Germany.
 */
async function countriesOnDays(userId: string, database: CustomShellDb) {
  const rows = await database
    .selectDistinct({ tripId: travelActivities.tripId, address: sql<string>`${travelActivities.place}->>'address'` })
    .from(travelActivities)
    .innerJoin(travelTrips, eq(travelTrips.id, travelActivities.tripId))
    .leftJoin(travelActivityTypes, eq(travelActivityTypes.id, travelActivities.typeId))
    .where(
      and(
        eq(travelTrips.ownerUserId, userId),
        isNull(travelActivities.deletedAt),
        isNotNull(travelActivities.day),
        sql`${travelActivities.place}->>'address' <> ''`,
        sql`${travelActivityTypes.builtin} is distinct from 'flight'`
      )
    )
  const byTrip = new Map<string, Set<string>>()
  for (const { tripId, address } of rows) {
    const code = countryAt(address)?.code
    if (code) byTrip.set(tripId, (byTrip.get(tripId) ?? new Set()).add(code))
  }
  return byTrip
}

/** The cards on each trip's days that say which cities it goes to, for the trips not in the bin. */
async function cityCards(userId: string, database: CustomShellDb) {
  const rows = await database
    .select({
      id: travelActivities.id,
      tripId: travelActivities.tripId,
      day: travelActivities.day,
      position: travelActivities.position,
      startTime: travelActivities.startTime,
      durationMinutes: travelActivities.durationMinutes,
      dayPart: travelActivities.dayPart,
      nights: travelActivities.nights,
      typeId: travelActivities.typeId,
      builtin: sql<BuiltinType | null>`${travelActivityTypes.builtin}`,
      // A city is read from the address alone, so the rest of each place stays in the database.
      place: sql<{ address: string } | null>`case when ${travelActivities.place} is null then null else jsonb_build_object('address', coalesce(${travelActivities.place}->>'address', '')) end`,
      ...activityCity,
    })
    .from(travelActivities)
    .innerJoin(travelTrips, eq(travelTrips.id, travelActivities.tripId))
    .leftJoin(travelActivityTypes, eq(travelActivityTypes.id, travelActivities.typeId))
    .where(
      and(
        eq(travelTrips.ownerUserId, userId),
        isNull(travelTrips.deletedAt),
        isNull(travelActivities.deletedAt),
        isNotNull(travelActivities.day),
        or(isNotNull(travelActivities.city), sql`${travelActivities.place}->>'address' <> ''`)
      )
    )
  const byTrip = new Map<string, typeof rows>()
  for (const row of rows) byTrip.set(row.tripId, [...(byTrip.get(row.tripId) ?? []), row])
  return byTrip
}

export async function loadTripsPage(userId: string, database: CustomShellDb = db): Promise<TripsPage> {
  const [onDays, cityCardsOf, citiesDue, rows] = await Promise.all([
    countriesOnDays(userId, database),
    cityCards(userId, database),
    citiesAreDue(userId, database),
    database
      .select({
        trip: travelTrips,
        activityCount: sql<number>`count(${travelActivities.id}) filter (where ${travelActivities.deletedAt} is null)`.mapWith(Number),
        hasRepeats: sql<boolean>`exists (select 1 from ${travelRepeats} where ${travelRepeats.tripId} = ${travelTrips.id} and ${travelRepeats.deletedAt} is null)`,
        rating: sql<number | null>`avg(${travelActivities.rating}) filter (where ${travelActivities.deletedAt} is null and ${travelActivities.rating} is not null)`.mapWith(
          (value: string | null) => (value === null ? null : Math.round(Number(value) * 10) / 10)
        ),
      })
      .from(travelTrips)
      .leftJoin(travelActivities, eq(travelActivities.tripId, travelTrips.id))
      .where(eq(travelTrips.ownerUserId, userId))
      .groupBy(travelTrips.id)
      .orderBy(desc(travelTrips.createdAt)),
  ])
  // One looked up for another destination says nothing of this one.
  const looked = (trip: TripRow) => trip.destinationCountryFor === trip.destination
  const countryOf = (trip: TripRow) => (trip.destination && looked(trip) ? trip.destinationCountry : null)
  const typesById = new Map([...cityCardsOf.values()].flat().flatMap(({ typeId, builtin }) => (typeId ? [[typeId, { builtin }] as const] : [])))
  return {
    citiesDue,
    countriesDue: rows.some(({ trip }) => trip.destination && !looked(trip)),
    trips: rows.map(({ trip, activityCount, hasRepeats, rating }) => ({
      id: trip.id,
      name: trip.name,
      destination: trip.destination,
      country: countryOf(trip),
      countries: [...new Set([countryOf(trip) ?? [], ...(onDays.get(trip.id) ?? [])].flat())],
      days: trip.days,
      startDate: trip.startDate,
      currency: trip.currency,
      status: trip.status,
      coverUrl: trip.coverUrl,
      tags: trip.tags,
      isSample: trip.isSample,
      archived: trip.archivedAt !== null,
      deletedAt: trip.deletedAt?.toISOString() ?? null,
      activityCount,
      hasRepeats,
      rating,
      timeZone: trip.timeZone,
      cities: tripCities({ days: trip.days, destination: trip.destination, destinationCountry: countryOf(trip) }, cityCardsOf.get(trip.id) ?? [], typesById).cities,
      createdAt: trip.createdAt.toISOString(),
    })),
  }
}

/** The hours of the trip this person made last, which a new one starts with (Travel features 9, part 83). The sample isn't theirs. */
async function lastHours(userId: string, database: CustomShellDb) {
  const [last] = await database
    .select({ hours: travelTrips.hours })
    .from(travelTrips)
    .where(and(eq(travelTrips.ownerUserId, userId), eq(travelTrips.isSample, false)))
    .orderBy(desc(travelTrips.createdAt))
    .limit(1)
  return readTripHours(last ?? {})
}

export async function createTrip(userId: string, input: CreateTripInput, database: CustomShellDb = db) {
  const at = now()
  const id = uuid()
  const hours = await lastHours(userId, database)
  await database.transaction(async (tx) => {
    await tx.insert(travelTrips).values({
      id,
      ownerUserId: userId,
      name: input.name,
      destination: input.destination || null,
      days: input.days,
      startDate: input.startDate,
      currency: input.currency,
      timeZone: null,
      budgetCents: null,
      status: "planning",
      coverUrl: null,
      coverCredit: null,
      coverImages: [],
      dayInfo: Array.from({ length: input.days }, () => ({ note: "" })),
      hours,
      description: "",
      descriptionLocked: false,
      travelMode: "walk",
      tags: [],
      calendarToken: null,
      isSample: false,
      archivedAt: null,
      deletedAt: null,
      createdAt: at,
      updatedAt: at,
    })
    await bringRepeats(userId, { id, currency: input.currency }, input.repeatIds ?? [], tx)
  })
  return { id }
}

export async function loadTripPage(userId: string, tripId: string, database: CustomShellDb = db): Promise<TripPage> {
  const trip = await requireTrip(userId, tripId, database)
  const [activities, types, notes, bin, notesInBin, everyTripViews, thisTripViews, photos, tagged, repeats, repeatsInBin] = await Promise.all([
    database
      .select()
      .from(travelActivities)
      .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
      .orderBy(asc(travelActivities.day), asc(travelActivities.position)),
    listTypes(userId, database),
    database
      .select()
      .from(travelTripNotes)
      .where(and(eq(travelTripNotes.tripId, tripId), isNull(travelTripNotes.deletedAt)))
      .orderBy(...NOTE_ORDER),
    database
      .select({ value: count() })
      .from(travelActivities)
      .where(and(eq(travelActivities.tripId, tripId), isNotNull(travelActivities.deletedAt))),
    // Binned notes share the cards' bin (Travel features 4, part 6), so its count holds both.
    database
      .select({ value: count() })
      .from(travelTripNotes)
      .where(and(eq(travelTripNotes.tripId, tripId), isNotNull(travelTripNotes.deletedAt))),
    listSavedViews(userId, ALL_TRIPS_VIEW_SCREEN, database),
    listSavedViews(userId, tripViewScreen(tripId), database),
    listTripPhotos(tripId, database),
    database
      .select({ tags: travelTrips.tags })
      .from(travelTrips)
      .where(and(eq(travelTrips.ownerUserId, userId), isNull(travelTrips.deletedAt))),
    listRepeats(tripId, database),
    countRepeatBin(tripId, database),
  ])
  const [beenHere, savedIds] = await Promise.all([
    listBeenHere(userId, tripId, activities, database),
    savedActivityIds(userId, activities, database),
  ])
  return {
    trip: toTrip(trip),
    activities: activities.map(toActivity),
    types,
    notes: notes.map((note) => ({
      id: note.id,
      body: note.body,
      pinned: note.pinnedAt !== null,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    })),
    binCount: (bin[0]?.value ?? 0) + (notesInBin[0]?.value ?? 0) + repeatsInBin,
    views: shownTripViews(everyTripViews, thisTripViews),
    photos,
    repeats,
    beenHere,
    savedIds,
    tagsInUse: [...new Set(tagged.flatMap((row) => row.tags))].sort((a, b) => a.localeCompare(b)),
  }
}

function checkTimeZone(timeZone: string | null | undefined) {
  if (timeZone && !isTimeZone(timeZone)) throw new Error(TRAVEL_ERRORS.unknownTimeZone)
}

/** An end that isn't after the start is the next morning, which goes to 6:00 AM (Travel features 9, part 77). */
function checkHours(hours: HoursSpan) {
  if (spanOfHours(hours).end > LATEST_END) throw new Error(TRAVEL_ERRORS.hoursEndFirst)
}

/**
 * The cover to store (Travel features 6, part 3): none, the sky, or a
 * picture, with the trip's own pictures beside it. A picture picked again
 * finds its Unsplash credit among the trip's own, so the page never sends it.
 * One already on the trip was checked when it was added; every new one is.
 */
async function checkedCover(userId: string, trip: TripRow, input: UpdateTripInput, database: CustomShellDb) {
  const own = new Map(trip.coverImages.map((image) => [image.url, image.credit]))
  if (trip.coverUrl && trip.coverUrl !== SKY_COVER && !own.has(trip.coverUrl)) own.set(trip.coverUrl, trip.coverCredit)
  const credits = new Map(own)
  if (input.coverUrl && input.coverCredit && !own.has(input.coverUrl)) credits.set(input.coverUrl, input.coverCredit)
  const picture = input.coverUrl && input.coverUrl !== SKY_COVER ? [input.coverUrl] : []
  for (const url of new Set([...(input.coverImages ?? []), ...picture])) {
    if (!own.has(url)) await checkPicture(userId, url, credits.get(url), database)
  }
  const values: Partial<TripRow> = {}
  if (input.coverUrl !== undefined) {
    values.coverUrl = input.coverUrl
    values.coverCredit = (input.coverUrl && credits.get(input.coverUrl)) || null
  }
  if (input.coverImages) {
    values.coverImages = [...new Set(input.coverImages)].map((url) => ({ url, credit: credits.get(url) ?? null }))
  }
  return values
}

export async function updateTrip(userId: string, input: UpdateTripInput, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  // A locked description takes no writing until it's unlocked; the lock itself may change in the same save.
  if (input.description !== undefined && (input.descriptionLocked ?? trip.descriptionLocked)) {
    throw new Error(TRAVEL_ERRORS.blocksLocked)
  }
  checkTimeZone(input.timeZone)
  const cover = await checkedCover(userId, trip, input, database)
  const { tripId, coverUrl: _url, coverCredit: _credit, coverImages: _images, hours, ...patch } = input
  const values: PgUpdateSetSource<typeof travelTrips> = { ...patch, ...cover, updatedAt: now() }
  if (hours) {
    const next = { ...readTripHours(trip), ...hours }
    checkHours(next)
    if (next.weekend) checkHours(next.weekend)
    // Only what changed is written, so From and To picked quickly one after the other both hold.
    values.hours = sql`${travelTrips.hours} || ${JSON.stringify(hours)}::jsonb`
  }
  // A time zone set in Trip settings is the person's own, so a new destination never changes it.
  if (patch.timeZone !== undefined) values.timeZoneGuessed = false
  if (patch.tags) {
    const others = await database
      .select({ tags: travelTrips.tags })
      .from(travelTrips)
      .where(and(eq(travelTrips.ownerUserId, userId), ne(travelTrips.id, tripId), isNull(travelTrips.deletedAt)))
    values.tags = spellTags(patch.tags, trip.tags, others.map((other) => other.tags))
  }
  if (patch.description !== undefined) values.description = await ownNotes(userId, patch.description, database, { tripNotes: true })
  await database.update(travelTrips).set(values).where(eq(travelTrips.id, tripId))
}

export async function setDayInfo(
  userId: string,
  input: { tripId: string; day: number; note: string; only?: boolean },
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (input.day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await changeDayInfo(trip.id, database, (dayInfo) => describeDays(dayInfo, input.day, input.note, input.only))
}

/** Shows a day's description on every day to `last`, or on fewer days when that is sooner (Travel features 9, parts 104 and 105). */
export async function shareDescription(userId: string, input: { tripId: string; day: number; last: number }, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (Math.max(input.day, input.last) > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await changeDayInfo(trip.id, database, (dayInfo) => stretchDescription(dayInfo, input.day, input.last, uuid()))
}

/**
 * Gives a day hours of its own, or every day of a stretch the same ones
 * (Travel features 9, parts 74 and 76). A day given the hours it would have
 * anyway has none of its own, so it follows the trip's again.
 */
export async function setDayHours(userId: string, input: DayHoursInput, database: CustomShellDb = db) {
  const { id, days } = await requireTrip(userId, input.tripId, database)
  if (input.first > input.last || input.last > days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await changeDayInfo(id, database, (dayInfo, trip) => {
    const { usual } = hoursOfTrip(trip)
    return dayInfo.map((info, index) => {
      const day = index + 1
      if (day < input.first || day > input.last) return info
      const { hours: was, ...rest } = info
      if (!input.hours) return rest
      const hours = { ...(was ?? usual(day)), ...input.hours }
      checkHours(hours)
      return sameHours(hours, usual(day)) ? rest : { ...rest, hours }
    })
  })
}

/** Changes the days' descriptions and hours, one save at a time, so two quick ones don't undo each other. */
async function changeDayInfo(tripId: string, database: CustomShellDb, change: (dayInfo: DayInfo[], trip: TripRow) => DayInfo[]) {
  await database.transaction(async (tx) => {
    const [trip] = await tx.select().from(travelTrips).where(eq(travelTrips.id, tripId)).for("update")
    await tx.update(travelTrips).set({ dayInfo: change(readDayInfo(trip), trip), updatedAt: now() }).where(eq(travelTrips.id, tripId))
  })
}

/**
 * Delete puts a trip in the bin with everything on it (Tyler, 3 Nov 2026: "A
 * Bin tab"). Nothing on it changes, and Put back returns it to the tab it
 * came from. While it is in the bin it answers like a trip that doesn't
 * exist, its phone calendar stops, and it is off the map of places visited.
 */
export async function binTrip(userId: string, tripId: string, database: CustomShellDb = db) {
  await requireTrip(userId, tripId, database)
  await database.update(travelTrips).set({ deletedAt: now() }).where(eq(travelTrips.id, tripId))
}

/** Puts a trip back from the bin, as it was. */
export async function restoreTrip(userId: string, tripId: string, database: CustomShellDb = db) {
  await requireTrip(userId, tripId, database, { inBin: true })
  await database.update(travelTrips).set({ deletedAt: null }).where(eq(travelTrips.id, tripId))
}

/** Delete for good, from the bin: the trip and everything on it go at once. */
export async function purgeTrip(userId: string, tripId: string, database: CustomShellDb = db) {
  await requireTrip(userId, tripId, database, { inBin: true })
  await removeTripRows([tripId], database)
}

/** Trips in the bin more than 30 days go for good, the next time the Trips table loads. */
export async function emptyTripBin(userId: string, database: CustomShellDb = db, at: Date = new Date()) {
  const cutoff = new Date(at.getTime() - TRIP_BIN_DAYS * 24 * 60 * 60 * 1000)
  const old = await database
    .select({ id: travelTrips.id })
    .from(travelTrips)
    .where(and(eq(travelTrips.ownerUserId, userId), isNotNull(travelTrips.deletedAt), lt(travelTrips.deletedAt, cutoff)))
  await removeTripRows(
    old.map((trip) => trip.id),
    database
  )
}

async function removeTripRows(tripIds: string[], database: CustomShellDb) {
  if (tripIds.length === 0) return
  await database.delete(travelTrips).where(inArray(travelTrips.id, tripIds))
  // The shell's views table can't cascade from a trip, so its views go here.
  await deleteSavedViewsFor({ screens: tripIds.map(tripViewScreen) }, database)
}

/** The cards in one column, in their saved order, with what the board sorts by. Null is the Ideas column. */
async function columnCards(tripId: string, day: number | null, database: Pick<CustomShellDb, "select">) {
  return database
    .select({
      id: travelActivities.id,
      day: travelActivities.day,
      position: travelActivities.position,
      startTime: travelActivities.startTime,
      durationMinutes: travelActivities.durationMinutes,
      dayPart: travelActivities.dayPart,
    })
    .from(travelActivities)
    .where(
      and(
        eq(travelActivities.tripId, tripId),
        day === null ? isNull(travelActivities.day) : eq(travelActivities.day, day),
        isNull(travelActivities.deletedAt)
      )
    )
    .orderBy(asc(travelActivities.position), asc(travelActivities.createdAt))
}

/** The ids of one column's cards, in their saved order. */
export async function columnIds(tripId: string, day: number | null, database: Pick<CustomShellDb, "select">) {
  return (await columnCards(tripId, day, database)).map((card) => card.id)
}

async function countActivities(tripId: string, database: Pick<CustomShellDb, "select">) {
  const [row] = await database
    .select({ value: count() })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
  return row?.value ?? 0
}

/** One more card doesn't fit once the trip holds 500. */
export async function refuseFullTrip(tripId: string, database: Pick<CustomShellDb, "select">) {
  if ((await countActivities(tripId, database)) >= MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
}

export async function createActivity(userId: string, input: CreateActivityInput, database: CustomShellDb = db) {
  const trip = await requireTrip(userId, input.tripId, database)
  if (input.day !== null && input.day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await checkTypeId(userId, input.typeId, database)
  await refuseFullTrip(trip.id, database)
  const at = now()
  const id = uuid()
  const position = (await columnIds(trip.id, input.day, database)).length
  await database.insert(travelActivities).values({
    ...blankActivity(trip.id, at),
    id,
    day: input.day,
    position,
    title: input.title,
    typeId: input.typeId ?? null,
    startTime: input.startTime ?? null,
    durationMinutes: input.durationMinutes ?? null,
    costCents: input.costCents ?? null,
    mustDo: input.mustDo ?? false,
    nights: nightsOn(trip, input.day, input.nights),
  })
  await touchTrip(trip.id, database)
  return { id }
}

/**
 * The nights a stay added to a day keeps (Travel features 11, part 10): cut short at the trip's last night, and at least
 * one. Ideas have no nights.
 */
export function nightsOn(trip: { days: number }, day: number | null, nights: number | null | undefined) {
  return day === null || !nights ? null : Math.max(1, Math.min(nights, trip.days - day))
}

/** Every field an activity starts with, before what the person typed. */
export function blankActivity(tripId: string, at: Date): Omit<ActivityRow, "id" | "title" | "day" | "position"> {
  return {
    tripId,
    typeId: null,
    startTime: null,
    dayPart: null,
    durationMinutes: null,
    nights: null,
    place: null,
    ...NO_CITY,
    openingHours: null,
    website: null,
    menuUrl: null,
    phone: null,
    notes: "",
    costCents: null,
    done: false,
    rating: null,
    goAgain: false,
    mustDo: false,
    locked: false,
    overlapOk: null,
    photoUrl: null,
    photoCredit: null,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  }
}

/**
 * Refuses a place already on the trip, outside the bin, saying where it is
 * (More Travel features part 3; Tyler: "Skip it, say where"). `exceptId` is
 * the card being filled, which never counts against itself.
 */
export async function refuseSamePlace(
  tripId: string,
  card: PlaceLike,
  exceptId: string | null,
  database: Pick<CustomShellDb, "select"> = db
) {
  const rows = await database
    .select({ id: travelActivities.id, title: travelActivities.title, place: travelActivities.place, ...activityCity, day: travelActivities.day })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
  const same = findSamePlace(
    card,
    rows.filter((row) => row.id !== exceptId)
  )
  if (same) throw new Error(alreadyOnTripMessage(card.place?.name || card.title, same.day))
}

/**
 * Changes an activity: only what `input` holds. Answers with the same place in
 * Places when a detail kept there too was changed, for the panel to ask about
 * it (Travel features 11, part 29).
 */
export async function updateActivity(userId: string, input: UpdateActivityInput, database: TravelDb = db): Promise<{ inPlaces: SavedCopy | null }> {
  const { activity } = await requireActivity(userId, input.activityId, database)
  await checkTypeId(userId, input.typeId, database)
  // A place picked from Google's search that is already on the trip is skipped (More Travel features part 3).
  // A typed address is the person's own words, and never refused.
  if (input.place?.placeId && input.place.placeId !== activity.place?.placeId) {
    await refuseSamePlace(activity.tripId, { title: activity.title, place: input.place, ...cityFields(input.place, input.foundCity) }, activity.id, database)
  }
  if (input.photoUrl !== undefined) await checkPicture(userId, input.photoUrl, input.photoCredit, database)
  const { activityId, foundCity, ...patch } = input
  const values: Partial<ActivityRow> = {
    ...patch,
    // A card has no City line to put right, so a new place always brings its own city (Travel features 11, part 2).
    ...(patch.place !== undefined ? cityFields(patch.place, foundCity) : {}),
    updatedAt: now(),
  }
  if (patch.notes !== undefined) values.notes = await ownNotes(userId, patch.notes, database)
  if (patch.photoUrl === null) values.photoCredit = null
  // A part of the day is for a card with no start time: a time, new or kept, clears it (Travel features part 2).
  if ((patch.startTime !== undefined ? patch.startTime : activity.startTime) !== null) values.dayPart = null
  // Looked for from the activity as it was, since a new name or address is another place.
  const inPlaces = await savedCopyOf(userId, activity, { ...activity, ...values }, database)
  await database.update(travelActivities).set(values).where(eq(travelActivities.id, activityId))
  await touchTrip(activity.tripId, database)
  return { inPlaces }
}

/**
 * Moves a card to a column and writes every position in the columns it left
 * and joined, in the order dropped. Ids in `order` that aren't in that column
 * are ignored, and cards missing from it, such as ones a filter hides, keep
 * their place in the day (`droppedOrder`), so a stale screen can never move
 * someone else's card or lose one. `group` is every ticked card dragged
 * together (Travel features 6, part 6); ids in it that aren't live cards on
 * the same trip are ignored. `times` are the start times they were dropped
 * on, in the same save (Travel features 9, part 49).
 */
export async function moveActivity(
  userId: string,
  input: { activityId: string; day: number | null; order: string[]; group?: string[]; times?: CardTimes },
  database: CustomShellDb = db
) {
  const { activity, trip } = await requireActivity(userId, input.activityId, database)
  if (input.day !== null && input.day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  await database.transaction(async (tx) => {
    // Laid out as the board shows it, so a hidden card keeps the place it would be seen in.
    const column = sortColumn(await columnCards(trip.id, input.day, tx)).map((card) => card.id)
    const asked = input.group?.includes(activity.id) ? [...new Set(input.group)] : [activity.id]
    const moving = await tx
      .select({ id: travelActivities.id, day: travelActivities.day })
      .from(travelActivities)
      .where(
        and(inArray(travelActivities.id, asked), eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt))
      )
    const group = asked.filter((id) => moving.some((card) => card.id === id))
    const target = droppedOrder(column, input.order, activity.id, group)
    await tx
      .update(travelActivities)
      .set({ day: input.day, updatedAt: now() })
      .where(inArray(travelActivities.id, group))
    await writeTimes(trip.id, (input.times ?? []).filter((each) => group.includes(each.activityId)), tx)
    await writePositions(target, tx)
    for (const day of new Set(moving.map((card) => card.day))) {
      if (day !== input.day) await writePositions(await columnIds(trip.id, day, tx), tx)
    }
  })
  await touchTrip(trip.id, database)
}

/**
 * Gives every card its place in a column, the first one 0, in one query
 * however many there are. An id given twice keeps its last place.
 */
export async function writePositions(ids: string[], database: Pick<CustomShellDb, "update">) {
  const places = [...new Map(ids.map((id, position) => [id, position]))]
  if (places.length === 0) return
  const rows = sql.join(
    places.map(([id, position]) => sql`(${id}::varchar, ${position}::integer)`),
    sql`, `
  )
  await database
    .update(travelActivities)
    .set({ position: sql`placed.position` })
    .from(sql`(values ${rows}) as placed(id, position)`)
    .where(sql`${travelActivities.id} = placed.id`)
}

/** Gives cards of one trip the start times picked for them. A locked card keeps its own, and a card with a time has no part of the day. */
export async function writeTimes(tripId: string, times: CardTimes, database: Pick<CustomShellDb, "update">) {
  // A card given two times keeps the last one. All of them go in one query.
  const asked = [...new Map(times.map(({ activityId, startTime }) => [activityId, startTime]))]
  if (asked.length === 0) return
  const rows = sql.join(
    asked.map(([id, startTime]) => sql`(${id}::varchar, ${startTime}::varchar)`),
    sql`, `
  )
  await database
    .update(travelActivities)
    .set({
      startTime: sql`timed.start_time`,
      dayPart: sql`case when timed.start_time is null then ${travelActivities.dayPart} end`,
      updatedAt: now(),
    })
    .from(sql`(values ${rows}) as timed(id, start_time)`)
    .where(
      and(
        sql`${travelActivities.id} = timed.id`,
        eq(travelActivities.tripId, tripId),
        eq(travelActivities.locked, false),
        isNull(travelActivities.deletedAt)
      )
    )
}

/** Into the trip's bin; it can be put back for 30 days. */
export async function binActivities(userId: string, activityIds: string[], database: CustomShellDb = db) {
  const asked = [...new Set(activityIds)]
  const owned = await ownCards(userId, asked, database)
  // One that isn't the person's, or is in a bin already, stops all of them before any is moved.
  if (owned.length < asked.length) throw new Error(TRAVEL_ERRORS.activityNotFound)
  if (asked.length) {
    const at = now()
    await database.update(travelActivities).set({ deletedAt: at, updatedAt: at }).where(inArray(travelActivities.id, asked))
  }
  for (const tripId of new Set(owned.map((row) => row.tripId))) await touchTrip(tripId, database)
  return { done: asked }
}

/** Which of these cards are on one of the person's trips and in no bin, in one read. */
async function ownCards(userId: string, activityIds: string[], database: Pick<CustomShellDb, "select">) {
  if (activityIds.length === 0) return []
  return database
    .select({ id: travelActivities.id, tripId: travelActivities.tripId })
    .from(travelActivities)
    .innerJoin(travelTrips, eq(travelTrips.id, travelActivities.tripId))
    .where(
      and(
        inArray(travelActivities.id, activityIds),
        eq(travelTrips.ownerUserId, userId),
        isNull(travelTrips.deletedAt),
        isNull(travelActivities.deletedAt)
      )
    )
}

/**
 * Mass select's Mark done (More Travel features part 12), Must do and Change
 * type (Travel trips 4, parts 19 and 20): every ticked card in one request.
 * Cards that aren't the person's, or are in the bin, are skipped and not
 * counted.
 */
export async function changeActivities(
  userId: string,
  { activityIds, ...change }: { activityIds: string[]; done?: boolean; mustDo?: boolean; typeId?: string | null },
  database: CustomShellDb = db
) {
  await checkTypeId(userId, change.typeId, database)
  const asked = [...new Set(activityIds)]
  // One read for every ticked card, kept only when it is on one of the person's trips and in no bin.
  const owned = await ownCards(userId, asked, database)
  const changed = owned.map((row) => row.id)
  if (changed.length) {
    await database
      .update(travelActivities)
      .set({ ...change, updatedAt: now() })
      .where(inArray(travelActivities.id, changed))
  }
  for (const tripId of new Set(owned.map((row) => row.tripId))) await touchTrip(tripId, database)
  return { changed: changed.length, skipped: asked.length - changed.length }
}

export async function touchTrip(tripId: string, database: Pick<CustomShellDb, "update">) {
  await database.update(travelTrips).set({ updatedAt: now() }).where(eq(travelTrips.id, tripId))
}
