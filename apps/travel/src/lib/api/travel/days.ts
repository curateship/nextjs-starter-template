import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { dropHeldNotes } from "@/lib/travel/held-notes"
import { MAX_TRIP_DAYS, id } from "@/lib/travel/rules"
import { cardTimesSchema, copyToDaysSchema, duplicateActivitySchema, isoDate, splitActivitySchema, type CardTimes, type SplitActivityInput } from "@/lib/travel/schemas"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { userPost } from "@/server/guards"
import { bestOrderForDay } from "@/server/travel/best-order"
import {
  addDays,
  clearDayTimes,
  copyDays,
  copyToDays,
  duplicateActivity,
  lockDayTimes,
  moveActivities,
  moveDay,
  moveDays,
  removeDays,
  setCardTimes,
  setTripEnd,
  splitActivity,
  swapDays,
} from "@/server/travel/days"


export type { BestOrderResult } from "@/server/travel/best-order"

const day = z.number().int().min(1).max(MAX_TRIP_DAYS)

const days = z.array(day).min(1).max(MAX_TRIP_DAYS)
/** The day something goes after, 0 for the start. */
const after = z.number().int().min(0).max(MAX_TRIP_DAYS)

const addDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, after, count: day }))
  .handler(async ({ data, context }) => addDays(context.user.id, data))

const removeDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, days, activities: z.enum(["bin", "ideas"]) }))
  .handler(async ({ data, context }) => removeDays(context.user.id, data))

const setEndFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, endDate: isoDate, activities: z.enum(["bin", "ideas"]) }))
  .handler(async ({ data, context }) => setTripEnd(context.user.id, data))

const moveDayFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, from: day, to: day }))
  .handler(async ({ data, context }) => moveDay(context.user.id, data))

const moveDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, days, after }))
  .handler(async ({ data, context }) => moveDays(context.user.id, data))

const swapDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, from: day, to: day }))
  .handler(async ({ data, context }) => swapDays(context.user.id, data))

const copyDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, copies: z.array(z.object({ from: day, to: day })).min(1).max(MAX_TRIP_DAYS) }))
  .handler(async ({ data, context }) => copyDays(context.user.id, data))

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(duplicateActivitySchema)
  .handler(async ({ data, context }) => duplicateActivity(context.user.id, data))

const splitFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(splitActivitySchema)
  .handler(async ({ data, context }) => splitActivity(context.user.id, data))

const copyToDaysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(copyToDaysSchema)
  .handler(async ({ data, context }) => copyToDays(context.user.id, data))

const cardTimesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, times: cardTimesSchema }))
  .handler(async ({ data, context }) => setCardTimes(context.user.id, data))

const lockDayFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, day, locked: z.boolean() }))
  .handler(async ({ data, context }) => lockDayTimes(context.user.id, data))

const clearDayTimesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, day }))
  .handler(async ({ data, context }) => clearDayTimes(context.user.id, data))

const moveManyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityIds: z.array(id).min(1).max(500), day: day.nullable() }))
  .handler(async ({ data, context }) => moveActivities(context.user.id, data))

const bestOrderFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, day }))
  .handler(async ({ data, context }) => {
    // A day can be up to 36 new pairs for Google, each billed, so one person can only order so many.
    try {
      await enforceRateLimit(`travel-best-order:${context.user.id}`, { maxAttempts: 30, windowSeconds: 10 * 60 })
    } catch (error) {
      if (error instanceof Error && error.message.includes("RATE_LIMITED")) throw new Error(TRAVEL_ERRORS.tooManySearches)
      throw error
    }
    return bestOrderForDay(context.user.id, data)
  })

/** Puts a day's untimed cards in the quickest order to get round (Travel features part 5). */
export function orderTripDay(tripId: string, dayNumber: number) {
  return bestOrderFn({ data: { tripId, day: dayNumber } })
}
export function addTripDays(tripId: string, after: number, count: number) {
  return addDaysFn({ data: { tripId, after, count } })
}
export async function removeTripDays(tripId: string, days: number[], activities: "bin" | "ideas") {
  dropHeldNotes(await removeDaysFn({ data: { tripId, days, activities } }))
}
/** End date (Travel features 6, part 13); `activities` is where cards on the days that go end up. */
export async function saveTripEnd(tripId: string, endDate: string, activities: "bin" | "ideas") {
  dropHeldNotes(await setEndFn({ data: { tripId, endDate, activities } }))
}
export function moveTripDay(tripId: string, from: number, to: number) {
  return moveDayFn({ data: { tripId, from, to } })
}
/** Moves days after another one, 0 for the start, in their own order (Travel features 9, part 149). */
export function moveTripDays(tripId: string, days: number[], after: number) {
  return moveDaysFn({ data: { tripId, days, after } })
}
/** Trades two days' cards and descriptions, hotels and flights left where they are (Travel features 8, part 7). */
export function swapTripDays(tripId: string, from: number, to: number) {
  return swapDaysFn({ data: { tripId, from, to } })
}
/** Copies each day's cards onto another, all in one save (Travel features 9, parts 148 and 149). */
export function copyTripDays(tripId: string, copies: { from: number; to: number }[]) {
  return copyDaysFn({ data: { tripId, copies } })
}
/** `startTime` is when the copy is, for a card with a time (Travel features 9, part 67). */
export function duplicateTripActivity(activityId: string, startTime?: string) {
  return duplicateFn({ data: { activityId, startTime } })
}
export function splitTripActivity(input: SplitActivityInput) {
  return splitFn({ data: input })
}
export function copyActivityToDays(activityId: string, days: number[]) {
  return copyToDaysFn({ data: { activityId, days } })
}
export function saveCardTimes(tripId: string, times: CardTimes) {
  return cardTimesFn({ data: { tripId, times } })
}
export function lockTripDayTimes(tripId: string, dayNumber: number, locked: boolean) {
  return lockDayFn({ data: { tripId, day: dayNumber, locked } })
}
export function clearTripDayTimes(tripId: string, dayNumber: number) {
  return clearDayTimesFn({ data: { tripId, day: dayNumber } })
}
export function moveManyActivities(activityIds: string[], dayNumber: number | null) {
  return moveManyFn({ data: { activityIds, day: dayNumber } })
}
