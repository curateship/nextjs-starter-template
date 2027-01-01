import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { id } from "@/lib/travel/rules"
import {
  createActivitySchema,
  createTripSchema,
  dayHoursInputSchema,
  dayInfoInputSchema,
  moveActivitySchema,
  shareDayInfoSchema,
  updateActivitySchema,
  updateTripSchema,
} from "@/lib/travel/schemas"
import { dropHeldNotes } from "@/lib/travel/held-notes"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { userGet, userPost } from "@/server/guards"
import { createTripWithPlaces } from "@/server/travel/new-trip"
import { giveSampleTrip } from "@/server/travel/sample"
import { pickTripCover } from "@/server/travel/trip-cover"
import { fillPlaceCities } from "@/server/travel/place-cities"
import { fillTripCountries, readTripDestination } from "@/server/travel/trip-destination"
import { findTripOnToday } from "@/server/travel/trip-today"
import { markEndedTripsDone } from "@/server/travel/trip-admin"
import {
  binActivities,
  changeActivities,
  binTrip,
  createActivity,
  emptyTripBin,
  loadTripPage,
  loadTripsPage,
  moveActivity,
  purgeTrip,
  restoreTrip,
  setDayHours,
  shareDescription,
  setDayInfo,
  updateActivity,
  updateTrip,
} from "@/server/travel/trips"

export type {
  Activity,
  Trip,
  TripNote,
  TripListRow,
  TripPage,
  TripsPage,
} from "@/server/travel/trips"

const loadTripsPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => {
    // Three bits of tidying before the table is read, at once and not one after another, since none touches
    // what another does: the sample trip starts in 30 days, so it is never ended and never in the bin.
    await Promise.all([
      // A new person's first visit makes the Tokyo sample trip, once ever (task part 2).
      giveSampleTrip(context.user.id),
      // A trip past its last day turns Done by itself (task part 36).
      markEndedTripsDone(context.user.id),
      // A trip in the bin more than 30 days goes for good (Travel features part 8).
      emptyTripBin(context.user.id),
    ])
    return loadTripsPage(context.user.id)
  })

const loadTripPageFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => loadTripPage(context.user.id, data.tripId))

const createTripFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(createTripSchema)
  .handler(async ({ data, context }) => {
    const made = await createTripWithPlaces(context.user.id, data)
    // The top Unsplash photo of the destination, when there is one (Travel features part 9). Unsplash
    // allows few searches an hour, so past 30 new trips in 10 minutes the trip starts on the sky.
    const coverAllowed = await enforceRateLimit(`travel-trip-cover:${context.user.id}`, { maxAttempts: 30, windowSeconds: 10 * 60 })
      .then(() => true)
      .catch(() => false)
    await pickTripCover(made.id, data.destination, coverAllowed ? {} : { source: null })
    await readTripDestination(context.user.id, made.id)
    return made
  })

const updateTripFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(updateTripSchema)
  .handler(async ({ data, context }) => {
    await updateTrip(context.user.id, data)
    if (data.destination !== undefined) await readTripDestination(context.user.id, data.tripId)
  })

const fillTripCountriesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => fillTripCountries(context.user.id))

const fillPlaceCitiesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => fillPlaceCities(context.user.id))

const binTripFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => binTrip(context.user.id, data.tripId))

const restoreTripFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => restoreTrip(context.user.id, data.tripId))

const purgeTripFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => purgeTrip(context.user.id, data.tripId))

const setDayInfoFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(dayInfoInputSchema)
  .handler(async ({ data, context }) => setDayInfo(context.user.id, data))

const shareDayInfoFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(shareDayInfoSchema)
  .handler(async ({ data, context }) => shareDescription(context.user.id, data))

const setDayHoursFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(dayHoursInputSchema)
  .handler(async ({ data, context }) => setDayHours(context.user.id, data))

const createActivityFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(createActivitySchema)
  .handler(async ({ data, context }) => createActivity(context.user.id, data))

const updateActivityFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(updateActivitySchema)
  .handler(async ({ data, context }) => updateActivity(context.user.id, data))

const moveActivityFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(moveActivitySchema)
  .handler(async ({ data, context }) => moveActivity(context.user.id, data))

const binActivitiesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityIds: z.array(id).min(1).max(500) }))
  .handler(async ({ data, context }) => binActivities(context.user.id, data.activityIds))

const changeActivitiesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      activityIds: z.array(id).min(1).max(500),
      done: z.boolean().optional(),
      mustDo: z.boolean().optional(),
      typeId: updateActivitySchema.shape.typeId,
    })
  )
  .handler(async ({ data, context }) => changeActivities(context.user.id, data))

const tripOnTodayFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => findTripOnToday(context.user.id))

/** The id of the person's trip that's on today, or null (Travel features 4, part 8). */
export function loadTripOnToday() {
  return tripOnTodayFn()
}
/** Looks up the country of each trip that has none yet (Travel features 8, part 1). */
export function fillTripCountriesNow() {
  return fillTripCountriesFn()
}
/** Records the city of each place saved before cities were kept (Travel features 11, part 2). */
export function fillPlaceCitiesNow() {
  return fillPlaceCitiesFn()
}
export function loadTrips() {
  return loadTripsPageFn()
}
export function loadTrip(tripId: string) {
  return loadTripPageFn({ data: { tripId } })
}
export function makeTrip(data: z.input<typeof createTripSchema>) {
  return createTripFn({ data })
}
export function saveTrip(data: z.input<typeof updateTripSchema>) {
  return updateTripFn({ data })
}
/** Delete: the trip goes into the bin for 30 days (Travel features part 8). */
export async function binTripById(tripId: string) {
  const answer = await binTripFn({ data: { tripId } })
  dropHeldNotes([tripId])
  return answer
}
/** Put back, from the bin. */
export function restoreTripById(tripId: string) {
  return restoreTripFn({ data: { tripId } })
}
/** Delete for good, from the bin. */
export function purgeTripById(tripId: string) {
  return purgeTripFn({ data: { tripId } })
}
export function saveDayInfo(data: z.input<typeof dayInfoInputSchema>) {
  return setDayInfoFn({ data })
}
/** Shows a day's description on every day to `last` (Travel features 9, parts 104 and 105). */
export function shareDayInfo(data: z.input<typeof shareDayInfoSchema>) {
  return shareDayInfoFn({ data })
}
/** One day's hours, or the same for a stretch of days (Travel features 9, parts 74 and 76). */
export function saveDayHours(data: z.input<typeof dayHoursInputSchema>) {
  return setDayHoursFn({ data })
}
export function makeActivity(data: z.input<typeof createActivitySchema>) {
  return createActivityFn({ data })
}
export function saveActivity(data: z.input<typeof updateActivitySchema>) {
  return updateActivityFn({ data })
}
export function placeActivity(data: z.input<typeof moveActivitySchema>) {
  return moveActivityFn({ data })
}
/** Mass select's Mark done, Must do and Change type, in one request. */
export function changeActivityList(activityIds: string[], change: { done?: boolean; mustDo?: boolean; typeId?: string | null }) {
  return changeActivitiesFn({ data: { activityIds, ...change } })
}
export async function binActivityList(activityIds: string[]) {
  const answer = await binActivitiesFn({ data: { activityIds } })
  dropHeldNotes(activityIds)
  return answer
}
