import { and, count, desc, eq, inArray, isNotNull, isNull, lt } from "drizzle-orm"

import type { Place } from "@/lib/travel/rules"

import { cityFields, cityRecordOf, cityTyped, type City, type CityRecord } from "@/lib/travel/city"
import { alreadySavedMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { TRIP_BIN_DAYS } from "@/lib/travel/trip-bin"
import { copiedNotes, savedPlaceNotes } from "@/lib/travel/notes"
import type { TripCopies } from "@/lib/travel/place-copies"
import { findSamePlace, samePlace, type PlaceLike } from "@/lib/travel/same-place"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { checkPicture, requireActivity, requireTrip, type ActivityRow, type TravelDb } from "@/server/travel/access"
import { heldPlaces } from "@/server/travel/held-places"
import { tripCopiesOf } from "@/server/travel/place-copies"
import { requireRepeat } from "@/server/travel/repeats"
import { activityCity, travelActivities, travelRepeatDays, travelSavedPlaces, travelTrips } from "@/server/travel/schema"
import { blankActivity, MAX_ACTIVITIES, nightsOn, refuseSamePlace, touchTrip } from "@/server/travel/trips"
import { checkTypeId } from "@/server/travel/types"

/**
 * Saved places (task part 41): a person's favourite restaurants, hotels and
 * sights, kept apart from any trip. Saving copies an activity's address,
 * type, links, notes and picture. Adding one to a trip copies it again into
 * the trip's Ideas column, so the two are separate records from then on and
 * editing one never changes the other.
 */

export const MAX_SAVED_PLACES = 500

export type SavedPlace = Omit<typeof travelSavedPlaces.$inferSelect, "ownerUserId" | "createdAt" | "deletedAt"> & {
  createdAt: string
  /** When it went into Places' bin, or null. */
  deletedAt: string | null
}

export function toSavedPlace({ ownerUserId: _owner, createdAt, deletedAt, ...rest }: typeof travelSavedPlaces.$inferSelect): SavedPlace {
  return { ...rest, createdAt: createdAt.toISOString(), deletedAt: deletedAt?.toISOString() ?? null }
}

/** The person's saved places, newest first: the ones in use, or with `inBin` the ones in Places' bin. */
export async function listSavedPlaces(
  userId: string,
  database: Pick<CustomShellDb, "select"> = db,
  { inBin = false }: { inBin?: boolean } = {}
): Promise<SavedPlace[]> {
  const rows = await database
    .select()
    .from(travelSavedPlaces)
    .where(
      and(
        eq(travelSavedPlaces.ownerUserId, userId),
        inBin ? isNotNull(travelSavedPlaces.deletedAt) : isNull(travelSavedPlaces.deletedAt)
      )
    )
    .orderBy(desc(inBin ? travelSavedPlaces.deletedAt : travelSavedPlaces.createdAt))
  return rows.map(toSavedPlace)
}

/** The ids of these saved places that are the person's, in the bin or out of it as asked. */
async function ownSavedPlaceIds(userId: string, ids: string[], inBin: boolean, database: Pick<CustomShellDb, "select">) {
  const rows = await database
    .select({ id: travelSavedPlaces.id })
    .from(travelSavedPlaces)
    .where(
      and(
        eq(travelSavedPlaces.ownerUserId, userId),
        inArray(travelSavedPlaces.id, ids),
        inBin ? isNotNull(travelSavedPlaces.deletedAt) : isNull(travelSavedPlaces.deletedAt)
      )
    )
  return rows.map((row) => row.id)
}

/**
 * Mass select's changes and a row's bin, in one request each: into Places'
 * bin, back out of it, or gone for good from it. Answers with the ids changed
 * and the ids skipped (not the person's, or not where the change needs them).
 */
export async function changeSavedPlaces(
  userId: string,
  input: { ids: string[]; change: "bin" | "restore" | "purge" },
  database: CustomShellDb = db
) {
  const done = await ownSavedPlaceIds(userId, input.ids, input.change !== "bin", database)
  if (done.length) {
    if (input.change === "purge") await database.delete(travelSavedPlaces).where(inArray(travelSavedPlaces.id, done))
    else
      await database
        .update(travelSavedPlaces)
        .set({ deletedAt: input.change === "bin" ? now() : null })
        .where(inArray(travelSavedPlaces.id, done))
  }
  return { done, skipped: input.ids.filter((id) => !done.includes(id)) }
}

/** Gives many saved places one type, from Mass select on Places (Travel features 11, part 4). Ones that aren't the person's are left out. */
export async function setSavedPlacesType(userId: string, input: { ids: string[]; typeId: string | null }, database: CustomShellDb = db) {
  await checkTypeId(userId, input.typeId, database)
  const done = await ownSavedPlaceIds(userId, input.ids, false, database)
  if (done.length) await database.update(travelSavedPlaces).set({ typeId: input.typeId }).where(inArray(travelSavedPlaces.id, done))
  return { done, skipped: input.ids.filter((id) => !done.includes(id)) }
}

/** Saved places in the bin more than 30 days go for good, the next time Places loads. */
export async function emptySavedPlacesBin(userId: string, database: CustomShellDb = db, at: Date = new Date()) {
  const cutoff = new Date(at.getTime() - TRIP_BIN_DAYS * 24 * 60 * 60 * 1000)
  await database
    .delete(travelSavedPlaces)
    .where(
      and(
        eq(travelSavedPlaces.ownerUserId, userId),
        isNotNull(travelSavedPlaces.deletedAt),
        lt(travelSavedPlaces.deletedAt, cutoff)
      )
    )
}

/** One of the person's saved places, out of the bin. */
export async function requireSavedPlace(userId: string, savedPlaceId: string, database: Pick<CustomShellDb, "select">) {
  const [saved] = await database
    .select()
    .from(travelSavedPlaces)
    .where(
      and(
        eq(travelSavedPlaces.id, savedPlaceId),
        eq(travelSavedPlaces.ownerUserId, userId),
        isNull(travelSavedPlaces.deletedAt)
      )
    )
    .limit(1)
  if (!saved) throw new Error(TRAVEL_ERRORS.savedPlaceNotFound)
  return saved
}

export async function getSavedPlace(userId: string, savedPlaceId: string, database: Pick<CustomShellDb, "select"> = db) {
  return toSavedPlace(await requireSavedPlace(userId, savedPlaceId, database))
}

/**
 * Refuses a place already in Places, naming it (Travel features 7,
 * parts 1 and 3). `exceptId` is the saved place being changed, which never
 * counts against itself.
 */
export async function refuseAlreadySaved(
  userId: string,
  card: PlaceLike,
  exceptId: string | null,
  database: Pick<CustomShellDb, "select">
) {
  const held = await heldPlaces(userId, database)
  const same = findSamePlace(card, held.filter((place) => place.id !== exceptId))
  if (same) throw new Error(alreadySavedMessage(card.place?.name || card.title))
}

/** Refuses one more saved place past the most a person can keep. */
export async function checkRoomToSave(userId: string, database: Pick<CustomShellDb, "select">) {
  const [held] = await database
    .select({ value: count() })
    .from(travelSavedPlaces)
    .where(and(eq(travelSavedPlaces.ownerUserId, userId), isNull(travelSavedPlaces.deletedAt)))
  if ((held?.value ?? 0) >= MAX_SAVED_PLACES) throw new Error(TRAVEL_ERRORS.tooManySavedPlaces)
}

/** What a saved place takes from an activity: everything but its day, its time and how it went. */
function placeOf(activity: ActivityRow) {
  return {
    title: activity.title,
    typeId: activity.typeId,
    place: activity.place,
    ...cityRecordOf(activity),
    website: activity.website,
    menuUrl: activity.menuUrl,
    phone: activity.phone,
    notes: savedPlaceNotes(activity.notes),
    photoUrl: activity.photoUrl,
    photoCredit: activity.photoCredit,
  }
}

/**
 * Saves many activities as places in one request, from Mass select or a
 * card's right-click (Travel features 6, part 8). A place already in Saved
 * places, or twice among the ones picked, is added once. Activities that
 * aren't the person's, or are in the bin, are skipped. Past the limit nothing
 * is saved, rather than some of them.
 */
export async function saveActivitiesAsPlaces(
  userId: string,
  activityIds: string[],
  database: CustomShellDb = db,
  /** The city of the day each is on, for the ones with no address. */
  cities: Readonly<Record<string, City>> = {}
) {
  const rows = await database
    .select({ activity: travelActivities })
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
  const held: PlaceLike[] = await heldPlaces(userId, database)
  const fresh: ActivityRow[] = []
  for (const { activity: card } of rows) {
    const activity = inCityOfDay(card, cities[card.id])
    if (findSamePlace(activity, held)) continue
    held.push(activity)
    fresh.push(activity)
  }
  if (held.length > MAX_SAVED_PLACES && fresh.length) throw new Error(TRAVEL_ERRORS.tooManySavedPlaces)
  if (fresh.length) {
    const at = now()
    await database
      .insert(travelSavedPlaces)
      .values(fresh.map((activity) => ({ ...placeOf(activity), id: uuid(), ownerUserId: userId, createdAt: at })))
  }
  return { added: fresh.length }
}

/** One with no address is in the city of the day it is on (Travel features 11, shared rule 4). */
const inCityOfDay = (card: ActivityRow, city: City | null | undefined): ActivityRow =>
  city && !card.place?.address && !card.city ? { ...card, ...cityFields(null, city) } : card

/** Saves an activity as a place. One already in Places isn't added again: it answers with the one held. */
export async function saveActivityAsPlace(
  userId: string,
  activityId: string,
  database: TravelDb = db,
  city: City | null = null
) {
  const { activity: card } = await requireActivity(userId, activityId, database)
  const activity = inCityOfDay(card, city)
  const held = await heldPlaces(userId, database)
  const same = findSamePlace(activity, held)
  if (same) return { id: same.id }
  if (held.length >= MAX_SAVED_PLACES) throw new Error(TRAVEL_ERRORS.tooManySavedPlaces)
  const id = uuid()
  await database.insert(travelSavedPlaces).values({
    ...placeOf(activity),
    id,
    ownerUserId: userId,
    createdAt: now(),
  })
  return { id }
}

/**
 * An activity's place out of Places, from Rate the trip's tick (Travel features
 * 11, part 34). Every saved one that is the same place goes to Places' Bin, or
 * the tick would stay on.
 */
export async function unsaveActivity(userId: string, activityId: string, database: CustomShellDb = db) {
  const { activity } = await requireActivity(userId, activityId, database)
  const same = (await heldPlaces(userId, database)).filter((place) => samePlace(activity, place))
  if (same.length) await changeSavedPlaces(userId, { ids: same.map((place) => place.id), change: "bin" }, database)
}

/**
 * Take it off the trip (Travel features 11, part 14): the place is saved first
 * when it isn't in Places yet, then its card goes to the trip's bin. Both or
 * neither, so a full Places leaves the card where it is.
 */
export async function takeOffTrip(userId: string, input: { activityId: string; city?: City | null }, database: CustomShellDb = db) {
  const { trip } = await requireActivity(userId, input.activityId, database)
  await database.transaction(async (tx) => {
    await saveActivityAsPlace(userId, input.activityId, tx, input.city)
    await tx.update(travelActivities).set({ deletedAt: now(), updatedAt: now() }).where(eq(travelActivities.id, input.activityId))
  })
  await touchTrip(trip.id, database)
}

/**
 * A new saved place from the Trips dashboard's New place (12 Nov 2026): its
 * name, type, and the place picked from Google with its website and phone
 * when Google had them. One made from a Maps link has its picture too
 * (`saved-place-link.ts`).
 */
export async function createSavedPlace(
  userId: string,
  input: {
    title: string
    typeId: string | null
    place: Place | null
    /** Its city, when a Maps link has already said; else it is read from the place, or is Google's own `foundCity`. */
    city?: CityRecord
    foundCity?: City | null
    website: string | null
    phone: string | null
    photoUrl?: string | null
  },
  database: CustomShellDb = db
) {
  await checkRoomToSave(userId, database)
  await checkTypeId(userId, input.typeId, database)
  const id = uuid()
  await database.insert(travelSavedPlaces).values({
    id,
    ownerUserId: userId,
    title: input.title,
    typeId: input.typeId,
    place: input.place,
    ...(input.city ?? cityFields(input.place, input.foundCity)),
    website: input.website,
    menuUrl: null,
    phone: input.phone,
    notes: "",
    photoUrl: input.photoUrl ?? null,
    photoCredit: null,
    createdAt: now(),
  })
  return { id }
}

export type SavedPlacePatch = {
  savedPlaceId: string
  title?: string
  typeId?: string | null
  place?: Place | null
  /** Google's own city for a place just picked. */
  foundCity?: City | null
  /** A city typed by hand, or emptied to read it from the address again (Travel features 11, part 2). */
  city?: string | null
  website?: string | null
  menuUrl?: string | null
  phone?: string | null
  /** Been here: visited before Travel (Travel features 7, part 4). */
  been?: boolean
  /** The editor's own document as JSON text; the server cleans it. */
  notes?: string
  photoUrl?: string | null
  photoCredit?: SavedPlace["photoCredit"]
}

/**
 * Changes a saved place's name, type, notes or picture (Travel features 4,
 * part 11; Tyler, 6 Nov 2026: "Opens in the window"), its place, links and
 * phone (Travel features 7, part 3), or whether it was visited before Travel
 * (part 4). Changing the place to one already in Places is refused.
 * Copies already added to a trip are their own and don't change. A saved
 * place belongs to no trip, so its notes keep no Place, Map or Budget block.
 * Its city follows its address until one is typed by hand (Travel features 11,
 * part 2). Answers with the city as saved, and with the same place on trips
 * that aren't over when a detail kept there too was changed (part 29).
 */
export async function updateSavedPlace(
  userId: string,
  input: SavedPlacePatch,
  database: CustomShellDb = db
): Promise<CityRecord & { onTrips: TripCopies | null }> {
  const saved = await requireSavedPlace(userId, input.savedPlaceId, database)
  if (input.place) {
    // Only a change of place is checked, so an address can be put right on a place that already has a twin.
    const next = { title: saved.title, place: input.place, ...(saved.cityByHand ? cityRecordOf(saved) : cityFields(input.place, input.foundCity)) }
    if (!samePlace(saved, next)) await refuseAlreadySaved(userId, next, saved.id, database)
  }
  if (input.typeId !== undefined) await checkTypeId(userId, input.typeId, database)
  if (input.photoUrl !== undefined) await checkPicture(userId, input.photoUrl, input.photoCredit, database)
  const { savedPlaceId, foundCity, city, ...patch } = input
  const place = patch.place === undefined ? saved.place : patch.place
  const values: Partial<typeof travelSavedPlaces.$inferInsert> = {
    ...patch,
    ...(city !== undefined ? cityTyped(city, place) : patch.place !== undefined && !saved.cityByHand ? cityFields(place, foundCity) : {}),
  }
  if (patch.notes !== undefined) values.notes = savedPlaceNotes(patch.notes)
  if (patch.photoUrl !== undefined) values.photoCredit = patch.photoUrl ? (patch.photoCredit ?? null) : null
  const next = { ...saved, ...values }
  const onTrips = await tripCopiesOf(userId, saved, next, database)
  if (Object.keys(values).length > 0) await database.update(travelSavedPlaces).set(values).where(eq(travelSavedPlaces.id, savedPlaceId))
  return { ...cityRecordOf(next), onTrips }
}

/** What a copy into a trip takes from a saved place or a Go again place. */
type CopiedPlace = Pick<
  typeof travelSavedPlaces.$inferSelect,
  "title" | "typeId" | "place" | "website" | "menuUrl" | "phone" | "notes" | "photoUrl" | "photoCredit" | keyof CityRecord
>

/**
 * A copy of a place at the end of one of the trip's days, or of its Ideas
 * column when `day` is null (the Trips dashboard's Add to a trip; Tyler,
 * 12 Nov 2026). A place already on the trip makes no copy (More Travel
 * features part 3). The copy is the trip's own from then on. A start time
 * (Travel features 9, part 44) is dropped in Ideas, which has none.
 */
async function copyIntoTrip(
  trip: Awaited<ReturnType<typeof requireTrip>>,
  on: LandsOn,
  source: CopiedPlace,
  database: CustomShellDb
) {
  const day = checkedDay(trip, on.day)
  await checkTypeId(trip.ownerUserId, on.typeId, database)
  await refuseSamePlace(trip.id, source, null, database)
  const live = await database
    .select({ day: travelActivities.day })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt)))
  if (live.length >= MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const card = copiedCard(trip, on, live.filter((row) => row.day === day).length, source)
  await database.insert(travelActivities).values(card)
  return { id: card.id }
}

/**
 * Where a copy lands: a day, or Ideas when it is null or left out, and the time
 * it starts there. `nights` is a hotel's (Travel features 11, part 10), and
 * `city` is that day's, which a saved place with no city then keeps.
 */
type LandsOn = { day?: number | null; startTime?: string | null; nights?: number | null; mustDo?: boolean; city?: City | null } & CopyAs

/** What New activity's form says of a place picked in it, over what the place has (Travel features 11, part 6). */
type CopyAs = { title?: string; typeId?: string | null; durationMinutes?: number | null }

/** The day to add to, once it is on the trip. Null is Ideas. */
function checkedDay(trip: { days: number }, day: number | null | undefined) {
  if (day != null && (day < 1 || day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  return day ?? null
}

/**
 * Gives saved places with no address and no city the city of the day they were
 * just added to (Travel features 11, shared rule 4), so they are listed there next time.
 */
async function learnCity(saved: readonly (CityRecord & { id: string; place: Place | null })[], on: LandsOn, database: CustomShellDb) {
  const ids = on.day == null || !on.city ? [] : saved.filter((place) => !place.place?.address && !place.city).map((place) => place.id)
  if (ids.length) await database.update(travelSavedPlaces).set(cityFields(null, on.city)).where(inArray(travelSavedPlaces.id, ids))
}

/** The new card a copy makes, at a position in its column. */
export function copiedCard(
  trip: { id: string; days: number },
  { day = null, startTime, nights, mustDo = false, title, typeId, durationMinutes = null }: LandsOn,
  position: number,
  source: CopiedPlace
) {
  return {
    ...blankActivity(trip.id, now()),
    id: uuid(),
    day,
    startTime: day === null ? null : (startTime ?? null),
    nights: nightsOn(trip, day, nights),
    mustDo,
    durationMinutes,
    position,
    title: title || source.title,
    typeId: typeId === undefined ? source.typeId : typeId,
    place: source.place,
    ...cityRecordOf(source),
    website: source.website,
    menuUrl: source.menuUrl,
    phone: source.phone,
    notes: copiedNotes(source.notes),
    photoUrl: source.photoUrl,
    photoCredit: source.photoCredit,
  }
}

/** A copy of a saved place on a trip: at the end of `day`, or of Ideas when it is null or left out. */
export async function addSavedPlaceToTrip(
  userId: string,
  input: { tripId: string; savedPlaceId: string } & LandsOn,
  database: CustomShellDb = db
) {
  // The trip is checked first, so someone else's trip says so whatever is being added.
  const trip = await requireTrip(userId, input.tripId, database)
  const saved = await requireSavedPlace(userId, input.savedPlaceId, database)
  const made = await copyIntoTrip(trip, input, saved, database)
  await learnCity([saved], input, database)
  return made
}

/** One of several places added together: a saved one, or a card of another trip, with the time or the nights it gets. */
export type PlaceToAdd = { id: string; from: "saved" | "trip"; startTime?: string | null; nights?: number | null }

/** Each place asked for, in that order, with what a copy of it takes. The ones that aren't his to add are left out. */
async function sourcesOf(userId: string, places: readonly PlaceToAdd[], database: CustomShellDb) {
  const rows = await database
    .select()
    .from(travelSavedPlaces)
    .where(
      and(
        inArray(travelSavedPlaces.id, places.flatMap((place) => (place.from === "saved" ? place.id : []))),
        eq(travelSavedPlaces.ownerUserId, userId),
        isNull(travelSavedPlaces.deletedAt)
      )
    )
  const saved = new Map(rows.map((row) => [row.id, row]))
  const visited = await Promise.all(
    places.map(async ({ id, from }) => (from === "trip" ? [id, await requireVisited(userId, id, database).catch(() => null)] as const : null))
  )
  const byId = new Map<string, CopiedPlace | null>([...saved, ...visited.filter((each) => each !== null)])
  return { saved, picked: places.flatMap((place) => { const source = byId.get(place.id); return source ? [{ place, source }] : [] }) }
}

/**
 * Copies of many places on a trip, in one request and in the order
 * given (Travel features 7, part 2). A place already on the trip, or twice
 * among the ones picked, is skipped and counted, where the single Add to a
 * trip refuses and says where the first one is. Past the trip's limit nothing
 * is added, rather than some of them. Ids that aren't the person's, or are in
 * the bin, count as gone. Each has a time or nights of its own, worked out in
 * the browser, which knows the trip's repeats (Travel features 11, shared rule 5).
 */
export async function addPlacesToTrip(
  userId: string,
  input: { tripId: string; places: PlaceToAdd[] } & Pick<LandsOn, "day" | "mustDo" | "city">,
  database: CustomShellDb = db
): Promise<{ firstId: string | null; added: number; already: number; gone: number }> {
  const trip = await requireTrip(userId, input.tripId, database)
  const day = checkedDay(trip, input.day)
  const asked = [...new Map(input.places.map((place) => [place.id, place])).values()]
  const { saved, picked } = await sourcesOf(userId, asked, database)
  const live = await database
    .select({ title: travelActivities.title, place: travelActivities.place, ...activityCity, day: travelActivities.day })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt)))
  const onTrip: PlaceLike[] = [...live]
  const fresh: typeof picked = []
  for (const each of picked) {
    if (findSamePlace(each.source, onTrip)) continue
    onTrip.push(each.source)
    fresh.push(each)
  }
  if (fresh.length && onTrip.length > MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)
  const start = live.filter((row) => row.day === day).length
  const cards = fresh.map(({ place, source }, index) =>
    copiedCard(trip, { day, mustDo: input.mustDo, startTime: place.startTime, nights: place.nights }, start + index, source)
  )
  if (cards.length) await database.insert(travelActivities).values(cards)
  await learnCity(fresh.flatMap(({ place }) => saved.get(place.id) ?? []), input, database)
  return {
    firstId: cards[0]?.id ?? null,
    added: cards.length,
    already: picked.length - cards.length,
    gone: asked.length - picked.length,
  }
}

/** A card or a repeat of any of his trips that was done, or that he would go back to. */
async function requireVisited(userId: string, id: string, database: CustomShellDb): Promise<CopiedPlace> {
  const { source, repeat, visited } = await ownCard(userId, id, database)
  if (visited) return source
  if (repeat) {
    const [done] = await database
      .select({ day: travelRepeatDays.day })
      .from(travelRepeatDays)
      .where(and(eq(travelRepeatDays.repeatId, id), eq(travelRepeatDays.done, true)))
      .limit(1)
    if (done) return source
  }
  throw new Error(TRAVEL_ERRORS.activityNotFound)
}

/** One of the person's activities or repeats, with what a copy of it takes. */
async function ownCard(userId: string, id: string, database: CustomShellDb): Promise<{ source: CopiedPlace; repeat: boolean; visited: boolean }> {
  const own = await requireRepeat(userId, id, database).catch(() => null)
  if (own) return { source: { ...own.repeat, ...cityFields(own.repeat.place) }, repeat: true, visited: own.repeat.goAgain }
  const { activity } = await requireActivity(userId, id, database)
  return { source: activity, repeat: false, visited: activity.goAgain || activity.done }
}

/** A copy of any activity on another of his trips (Travel features 11, part 31): no stars, cost or Done. */
export async function copyActivityToTrip(
  userId: string,
  input: { tripId: string; activityId: string } & LandsOn,
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  const { source } = await ownCard(userId, input.activityId, database)
  return copyIntoTrip(trip, input, source, database)
}

/**
 * A copy of a place from another trip, made the way a saved place is copied:
 * its name, type, place, links, notes and picture, and nothing of how it went.
 * It was done there, or ticked Would go again (Travel features 11, part 19).
 */
export async function addGoAgainToTrip(
  userId: string,
  input: { tripId: string; activityId: string } & LandsOn,
  database: CustomShellDb = db
) {
  const trip = await requireTrip(userId, input.tripId, database)
  return copyIntoTrip(trip, input, await requireVisited(userId, input.activityId, database), database)
}
