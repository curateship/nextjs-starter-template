import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { citySchema, type City } from "@/lib/travel/city"
import { COPIED_FIELDS, type SavedCopy, type TripCopies } from "@/lib/travel/place-copies"
import { CARD_TIME_PATTERN, id, MAX_TRIP_DAYS, photoCreditSchema, placeSchema } from "@/lib/travel/rules"
import { createActivitySchema, phoneNumber, webAddress } from "@/lib/travel/schemas"
import { dropHeldNotes } from "@/lib/travel/held-notes"
import { userGet, userPost } from "@/server/guards"
import { changeSavedCopy, changeTripCopies } from "@/server/travel/change-copies"
import {
  addGoAgainToTrip,
  addPlacesToTrip,
  addSavedPlaceToTrip,
  changeSavedPlaces,
  copyActivityToTrip,
  createSavedPlace,
  emptySavedPlacesBin,
  getSavedPlace,
  listSavedPlaces,
  saveActivitiesAsPlaces,
  saveActivityAsPlace,
  setSavedPlacesType,
  takeOffTrip as takeOffTripOnServer,
  unsaveActivity,
  updateSavedPlace,
  type PlaceToAdd,
  type SavedPlacePatch,
} from "@/server/travel/saved-places"
import { loadYourPlaces as readYourPlaces } from "@/server/travel/your-places"

export type { PlaceToAdd, SavedPlace } from "@/server/travel/saved-places"

const listFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ inBin: z.boolean() }))
  .handler(async ({ data, context }) => {
    // A place in the bin more than 30 days goes for good, as a trip does.
    if (data.inBin) await emptySavedPlacesBin(context.user.id)
    return listSavedPlaces(context.user.id, undefined, { inBin: data.inBin })
  })

const oneFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ savedPlaceId: id }))
  .handler(async ({ data, context }) => getSavedPlace(context.user.id, data.savedPlaceId))

const unsaveFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id }))
  .handler(async ({ data, context }) => unsaveActivity(context.user.id, data.activityId))

const copiedFields = z.array(z.enum(COPIED_FIELDS)).min(1)

const changeSavedCopyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id, savedPlaceId: id, fields: copiedFields }))
  .handler(async ({ data, context }) => changeSavedCopy(context.user.id, data))

const changeTripCopiesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ savedPlaceId: id, activityIds: z.array(id).min(1).max(500), fields: copiedFields }))
  .handler(async ({ data, context }) => changeTripCopies(context.user.id, data))

const createFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      title: z.string().trim().min(1, "Give the place a name.").max(200, "A place's name can be at most 200 characters."),
      typeId: id.nullable(),
      place: placeSchema.nullable(),
      foundCity: citySchema.nullable().optional(),
      website: webAddress.nullable(),
      phone: z.string().trim().max(40).nullable(),
    })
  )
  .handler(async ({ data, context }) => createSavedPlace(context.user.id, data))

const saveFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id, city: citySchema.nullable().optional() }))
  .handler(async ({ data, context }) => saveActivityAsPlace(context.user.id, data.activityId, undefined, data.city))

const takeOffFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id, city: citySchema.nullable().optional() }))
  .handler(async ({ data, context }) => takeOffTripOnServer(context.user.id, data))

const saveManyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityIds: z.array(id).min(1).max(500), cities: z.record(id, citySchema).optional() }))
  .handler(async ({ data, context }) => saveActivitiesAsPlaces(context.user.id, data.activityIds, undefined, data.cities))

const updateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      savedPlaceId: id,
      title: z.string().trim().min(1, "Give the place a name.").max(200, "A place's name can be at most 200 characters.").optional(),
      typeId: id.nullable().optional(),
      place: placeSchema.nullable().optional(),
      foundCity: citySchema.nullable().optional(),
      city: z.string().trim().max(120, "A city's name can be at most 120 characters.").nullable().optional(),
      website: webAddress.nullable().optional(),
      menuUrl: webAddress.nullable().optional(),
      phone: phoneNumber.nullable().optional(),
      been: z.boolean().optional(),
      notes: z.string().max(100_000, "Notes are too long to save.").optional(),
      photoUrl: z.string().max(1000).nullable().optional(),
      photoCredit: photoCreditSchema.nullable().optional(),
    })
  )
  .handler(async ({ data, context }) => updateSavedPlace(context.user.id, data))

const changeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ ids: z.array(id).min(1).max(500), change: z.enum(["bin", "restore", "purge"]) }))
  .handler(async ({ data, context }) => changeSavedPlaces(context.user.id, data))

const typeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ ids: z.array(id).min(1).max(500), typeId: id.nullable() }))
  .handler(async ({ data, context }) => setSavedPlacesType(context.user.id, data))

/** Where a copy lands: a day of the trip, or null for its Ideas column, and the time it starts that day. */
const when = {
  startTime: z.string().regex(CARD_TIME_PATTERN, "Pick a start time.").nullable().optional(),
  /** A hotel's, in place of a time (Travel features 11, part 10). */
  nights: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable().optional(),
}
const where = {
  day: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable().optional(),
  mustDo: z.boolean().optional(),
  /** The city of that day, for a saved place that has none. */
  city: citySchema.nullable().optional(),
}
/** What New activity's form says of a place picked in it, in place of what the place has. */
const copyAs = {
  title: z.string().trim().max(200).optional(),
  typeId: id.nullable().optional(),
  durationMinutes: createActivitySchema.shape.durationMinutes,
}
const landsOn = { ...where, ...when, ...copyAs }
export type LandsOn = z.input<z.ZodObject<typeof landsOn>>

const addFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, savedPlaceId: id, ...landsOn }))
  .handler(async ({ data, context }) => addSavedPlaceToTrip(context.user.id, data))

const addManyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, places: z.array(z.object({ id, from: z.enum(["saved", "trip"]), ...when })).min(1).max(500), ...where }))
  .handler(async ({ data, context }) => addPlacesToTrip(context.user.id, data))

const yourPlacesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => readYourPlaces(context.user.id, data.tripId))

const addGoAgainFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, activityId: id, ...landsOn }))
  .handler(async ({ data, context }) => addGoAgainToTrip(context.user.id, data))

const copyActivityFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, activityId: id, ...landsOn }))
  .handler(async ({ data, context }) => copyActivityToTrip(context.user.id, data))

/** A copy of a Go again place on a trip: at the end of a day, or in its Ideas when left out. */
export function addGoAgain(tripId: string, activityId: string, on: LandsOn = {}) {
  return addGoAgainFn({ data: { tripId, activityId, ...on } })
}
/** A copy of any activity or repeat on another trip (Travel features 11, part 31). */
export function copyToTrip(tripId: string, activityId: string, on: LandsOn = {}) {
  return copyActivityFn({ data: { tripId, activityId, ...on } })
}
/** The saved places in use, or with `inBin` the ones in Places' bin. */
export function loadSavedPlaces({ inBin = false }: { inBin?: boolean } = {}) {
  return listFn({ data: { inBin } })
}
/** One saved place with all of its notes, which a trip's lists keep the first line of. */
export function loadSavedPlace(savedPlaceId: string) {
  return oneFn({ data: { savedPlaceId } })
}
/** Gives the saved place what was just changed on the trip's activity (Travel features 11, part 29). */
export function changeInPlaces(activityId: string, copy: SavedCopy) {
  return changeSavedCopyFn({ data: { activityId, ...copy } })
}
/** Gives the trips' activities what was just changed in Places. */
export function changeOnTrips(savedPlaceId: string, { copies, fields }: TripCopies) {
  return changeTripCopiesFn({ data: { savedPlaceId, activityIds: copies.map((copy) => copy.activityId), fields } })
}
/** A new saved place, from the Places section's New place. */
export function makeSavedPlace(data: {
  title: string
  typeId: string | null
  place: z.input<typeof placeSchema> | null
  foundCity?: City | null
  website: string | null
  phone: string | null
}) {
  return createFn({ data })
}
/** `city` is the one of the day it is on, kept when it has no address. */
export function saveAsPlace(activityId: string, city?: City | null) {
  return saveFn({ data: { activityId, city } })
}
/** Takes a place off its trip and keeps it in Places (Travel features 11, part 14). `city` as in `saveAsPlace`. */
export async function takeOffTrip(activityId: string, city?: City | null) {
  await takeOffFn({ data: { activityId, city } })
  dropHeldNotes([activityId])
}
/** Takes an activity's place out of Places, into its Bin (Travel features 11, part 34). */
export function unsaveAsPlace(activityId: string) {
  return unsaveFn({ data: { activityId } })
}
/** Saves every activity given that isn't in Places yet, in one request (Travel features 6, part 8). */
export function saveManyAsPlaces(activityIds: string[], cities?: Record<string, City>) {
  return saveManyFn({ data: { activityIds, cities } })
}
/** Changes anything a saved place keeps: only what `patch` holds. */
export function editSavedPlace(patch: SavedPlacePatch) {
  return updateFn({ data: patch })
}
/**
 * Into Places' bin, back out of it, or gone for good from it, in one request
 * however many are ticked. Answers with the ids changed and the ids skipped.
 */
export async function changeSavedPlaceList(ids: string[], change: "bin" | "restore" | "purge") {
  const answer = await changeFn({ data: { ids, change } })
  if (change !== "restore") dropHeldNotes(ids)
  return answer
}
/** One type for many saved places. Answers with the ids changed and the ids skipped. */
export function changeSavedPlacesType(ids: string[], typeId: string | null) {
  return typeFn({ data: { ids, typeId } })
}
/** A copy of a saved place on a trip: at the end of a day, or in its Ideas when left out. */
export function addSavedPlace(tripId: string, savedPlaceId: string, on: LandsOn = {}) {
  return addFn({ data: { tripId, savedPlaceId, ...on } })
}
/** What a trip's place lists need beside the trip (Travel features 11, part 5). */
export function loadYourPlaces(tripId: string) {
  return yourPlacesFn({ data: { tripId } })
}
/**
 * Copies of many places on a trip, in the order given, in one request
 * (Travel features 7, part 2). Answers with the first copy and how many were
 * added, already on the trip, and gone.
 */
export function addManyPlaces(tripId: string, places: PlaceToAdd[], on: z.input<z.ZodObject<typeof where>>) {
  return addManyFn({ data: { tripId, places, ...on } })
}
