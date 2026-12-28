import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  binRepeatSchema,
  createRepeatSchema,
  repeatCardSchema,
  repeatDaySchema,
  repeatDaysSchema,
  repeatPhotosSchema,
  skipDaySchema,
  switchRepeatSchema,
  updateRepeatSchema,
  type CreateRepeatInput,
  type RepeatCardInput,
  type RepeatDaysInput,
  type UpdateRepeatInput,
} from "@/lib/travel/repeat-schemas"
import { id } from "@/lib/travel/rules"
import { userGet, userPost } from "@/server/guards"
import type { CardPhoto } from "@/server/travel/activity-photos"
import { cardFromRepeat, repeatFromCard, repeatFromCopies } from "@/server/travel/repeat-swap"
import { lastTripRepeats } from "@/server/travel/repeats-from-last-trip"
import {
  binRepeat,
  createRepeat,
  purgeRepeat,
  restoreRepeat,
  setRepeatDays,
  setRepeatPhotos,
  skipRepeatsOn,
  switchRepeat,
  updateRepeat,
} from "@/server/travel/repeats"

export type { LastTripRepeat } from "@/server/travel/repeats-from-last-trip"
export type { RepeatBinEntry } from "@/server/travel/repeats"

const createFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(createRepeatSchema)
  .handler(async ({ data, context }) => createRepeat(context.user.id, data))

const updateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(updateRepeatSchema)
  .handler(async ({ data, context }) => updateRepeat(context.user.id, data))

const daysFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(repeatDaysSchema)
  .handler(async ({ data, context }) => setRepeatDays(context.user.id, data))

const skipDayFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(skipDaySchema)
  .handler(async ({ data, context }) => skipRepeatsOn(context.user.id, data))

const photosFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(repeatPhotosSchema)
  .handler(async ({ data, context }) => setRepeatPhotos(context.user.id, data))

const binFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(binRepeatSchema)
  .handler(async ({ data, context }) => binRepeat(context.user.id, data))

const restoreFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ repeatId: id }))
  .handler(async ({ data, context }) => restoreRepeat(context.user.id, data.repeatId))

const purgeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ repeatId: id }))
  .handler(async ({ data, context }) => purgeRepeat(context.user.id, data.repeatId))

const switchFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(switchRepeatSchema)
  .handler(async ({ data, context }) => switchRepeat(context.user.id, data))

const fromCardFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(repeatCardSchema)
  .handler(async ({ data, context }) => repeatFromCard(context.user.id, data))

const fromCopiesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityIds: z.array(id).min(2).max(500) }))
  .handler(async ({ data, context }) => repeatFromCopies(context.user.id, data.activityIds))

const toCardFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(repeatDaySchema)
  .handler(async ({ data, context }) => cardFromRepeat(context.user.id, data))

const lastTripFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }) => lastTripRepeats(context.user.id))

/** The repeats of the trip made last, for New trip to bring along (part 135). */
export function loadLastTripRepeats() {
  return lastTripFn()
}
export function makeRepeat(data: CreateRepeatInput) {
  return createFn({ data })
}
/** Saves what changed: for every day, or from a day on. */
export function saveRepeat(data: UpdateRepeatInput) {
  return updateFn({ data })
}
/** Saves one change to one day of a repeat, or the same to several. */
export function saveRepeatDays(data: RepeatDaysInput) {
  return daysFn({ data })
}
/** No repeats on this day, or back on it (Travel features 9, part 15). */
export function skipRepeats(tripId: string, day: number, skip: boolean) {
  return skipDayFn({ data: { tripId, day, skip } })
}
/** Off from today on, or on again (part 119). */
export function setRepeatOn(repeatId: string, on: boolean) {
  return switchFn({ data: { repeatId, on } })
}
/** Turns a card into a repeat, with everything it has (part 108). */
export function turnIntoRepeat(data: RepeatCardInput) {
  return fromCardFn({ data })
}
/** Joins copies of one activity into one repeat on their days (part 109). */
export function joinIntoRepeat(activityIds: string[]) {
  return fromCopiesFn({ data: { activityIds } })
}
/** Makes one day of a repeat a card of its own (part 110). */
export function makeDayItsOwnCard(data: { repeatId: string; day: number; slot: number }) {
  return toCardFn({ data })
}
export function saveRepeatPhotos(repeatId: string, photos: CardPhoto[]) {
  return photosFn({ data: { repeatId, photos } })
}
/** To the trip's Bin: off every day, or from a day on. */
export function deleteRepeat(repeatId: string, fromDay: number | null) {
  return binFn({ data: { repeatId, fromDay } })
}
export function putRepeatBack(repeatId: string) {
  return restoreFn({ data: { repeatId } })
}
export function deleteRepeatForGood(repeatId: string) {
  return purgeFn({ data: { repeatId } })
}
