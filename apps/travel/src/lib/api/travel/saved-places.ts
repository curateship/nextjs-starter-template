import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { CARD_TIME_PATTERN, id, MAX_TRIP_DAYS, photoCreditSchema, placeSchema } from "@/lib/travel/rules"
import { phoneNumber, webAddress } from "@/lib/travel/schemas"
import { dropHeldNotes } from "@/lib/travel/held-notes"
import { userGet, userPost } from "@/server/guards"
import {
  addGoAgainToTrip,
  addSavedPlacesToTrip,
  addSavedPlaceToTrip,
  changeSavedPlaces,
  createSavedPlace,
  emptySavedPlacesBin,
  listGoAgain,
  listSavedPlaces,
  saveActivitiesAsPlaces,
  saveActivityAsPlace,
  updateSavedPlace,
  type SavedPlacePatch,
} from "@/server/travel/saved-places"

export type { GoAgainPlace, SavedPlace } from "@/server/travel/saved-places"

const listFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ inBin: z.boolean() }))
  .handler(async ({ data, context }) => {
    // A place in the bin more than 30 days goes for good, as a trip does.
    if (data.inBin) await emptySavedPlacesBin(context.user.id)
    return listSavedPlaces(context.user.id, undefined, { inBin: data.inBin })
  })

const createFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      title: z.string().trim().min(1, "Give the place a name.").max(200, "A place's name can be at most 200 characters."),
      typeId: id.nullable(),
      place: placeSchema.nullable(),
      website: webAddress.nullable(),
      phone: z.string().trim().max(40).nullable(),
    })
  )
  .handler(async ({ data, context }) => createSavedPlace(context.user.id, data))

const saveFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id }))
  .handler(async ({ data, context }) => saveActivityAsPlace(context.user.id, data.activityId))

const saveManyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityIds: z.array(id).min(1).max(500) }))
  .handler(async ({ data, context }) => saveActivitiesAsPlaces(context.user.id, data.activityIds))

const updateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      savedPlaceId: id,
      title: z.string().trim().min(1, "Give the place a name.").max(200, "A place's name can be at most 200 characters.").optional(),
      typeId: id.nullable().optional(),
      place: placeSchema.nullable().optional(),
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

/** Where a copy lands: a day of the trip, or null for its Ideas column, and the time it starts that day. */
const landsOn = {
  day: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable().optional(),
  startTime: z.string().regex(CARD_TIME_PATTERN, "Pick a start time.").nullable().optional(),
}
export type LandsOn = { day?: number | null; startTime?: string | null }

const addFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, savedPlaceId: id, ...landsOn }))
  .handler(async ({ data, context }) => addSavedPlaceToTrip(context.user.id, data))

const addManyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, savedPlaceIds: z.array(id).min(1).max(500), ...landsOn }))
  .handler(async ({ data, context }) => addSavedPlacesToTrip(context.user.id, { ...data, day: data.day ?? null }))

const listGoAgainFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => listGoAgain(context.user.id))

const addGoAgainFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, activityId: id, ...landsOn }))
  .handler(async ({ data, context }) => addGoAgainToTrip(context.user.id, data))

/** Every place ticked "Would go again", on any trip (More Travel features part 14). */
export function loadGoAgain() {
  return listGoAgainFn()
}
/** A copy of a Go again place on a trip: at the end of a day, or in its Ideas when left out. */
export function addGoAgain(tripId: string, activityId: string, on: LandsOn = {}) {
  return addGoAgainFn({ data: { tripId, activityId, ...on } })
}
/** The saved places in use, or with `inBin` the ones in Places' bin. */
export function loadSavedPlaces({ inBin = false }: { inBin?: boolean } = {}) {
  return listFn({ data: { inBin } })
}
/** A new saved place, from the Places section's New place. */
export function makeSavedPlace(data: {
  title: string
  typeId: string | null
  place: z.input<typeof placeSchema> | null
  website: string | null
  phone: string | null
}) {
  return createFn({ data })
}
export function saveAsPlace(activityId: string) {
  return saveFn({ data: { activityId } })
}
/** Saves every activity given that isn't in Saved places yet, in one request (Travel features 6, part 8). */
export function saveManyAsPlaces(activityIds: string[]) {
  return saveManyFn({ data: { activityIds } })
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
/** A copy of a saved place on a trip: at the end of a day, or in its Ideas when left out. */
export function addSavedPlace(tripId: string, savedPlaceId: string, on: LandsOn = {}) {
  return addFn({ data: { tripId, savedPlaceId, ...on } })
}
/**
 * Copies of many saved places on a trip, in the order given, in one request
 * (Travel features 7, part 2). Answers with the first copy and how many were
 * added, already on the trip, and gone.
 */
export function addManySavedPlaces(tripId: string, savedPlaceIds: string[], on: LandsOn) {
  return addManyFn({ data: { tripId, savedPlaceIds, ...on } })
}
