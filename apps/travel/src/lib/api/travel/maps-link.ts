import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { createRepeatSchema, type CreateRepeatInput } from "@/lib/travel/repeat-schemas"
import { CARD_TIME_PATTERN, id, MAX_TRIP_DAYS } from "@/lib/travel/rules"
import { createActivitySchema } from "@/lib/travel/schemas"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { userPost } from "@/server/guards"
import { addActivityFromMapsLink, fillFromMapsLink } from "@/server/travel/maps-link"
import { createRepeatFromLink, fillRepeatFromLink } from "@/server/travel/repeat-link"
import { createSavedPlaceFromLink, fillSavedPlaceFromLink } from "@/server/travel/saved-place-link"

const link = z.string().trim().min(1).max(2000)

/** Each link costs a few Google calls or a hidden browser's minute, so one person can only fill so many. */
async function limitFills(userId: string) {
  try {
    await enforceRateLimit(`travel-maps-link:${userId}`, { maxAttempts: 60, windowSeconds: 10 * 60 })
  } catch (error) {
    if (error instanceof Error && error.message.includes("RATE_LIMITED")) throw new Error(TRAVEL_ERRORS.tooManySearches)
    throw error
  }
}

const fillFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ activityId: id, link }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return fillFromMapsLink(context.user.id, data)
  })

// The same allowance as filling one activity: a paste of 20 links is 20 fills.
const addFromLinkFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, link, save: z.boolean() }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return addActivityFromMapsLink(context.user.id, { tripId: data.tripId, link: data.link }, undefined, { save: data.save })
  })

// New activity with a link: the card is made on its day, and kept to fill by hand when the link can't be read.
const makeFromLinkFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      tripId: id,
      link,
      day: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable(),
      title: z.string().trim().max(200),
      typeId: id.nullable(),
      startTime: z.string().regex(CARD_TIME_PATTERN).nullable(),
      durationMinutes: createActivitySchema.shape.durationMinutes,
      mustDo: createActivitySchema.shape.mustDo,
      nights: createActivitySchema.shape.nights,
    })
  )
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return addActivityFromMapsLink(context.user.id, data, undefined, { keepOnFailure: true })
  })

// New place with a link, once per link: up to 20 pasted together are 20 fills (Travel features 7, part 1).
const makeSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ link, title: z.string().trim().max(200), typeId: id.nullable() }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return createSavedPlaceFromLink(context.user.id, data)
  })

const fillSavedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ savedPlaceId: id, link }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return fillSavedPlaceFromLink(context.user.id, data)
  })

const fillRepeatFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ repeatId: id, fromDay: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable(), link }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return fillRepeatFromLink(context.user.id, data)
  })

// New activity with a link and Repeat set. A name may be left to the link.
const makeRepeatFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(createRepeatSchema.extend({ title: z.string().trim().max(200), link }))
  .handler(async ({ data, context }) => {
    await limitFills(context.user.id)
    return createRepeatFromLink(context.user.id, data)
  })

/** Fills a repeat's name, type, place, hours, website and phone from a Google Maps link, for every day or from a day on. */
export function fillRepeatFromMapsLink(repeatId: string, fromDay: number | null, link: string) {
  return fillRepeatFn({ data: { repeatId, fromDay, link } })
}

export function makeRepeatFromLink(data: CreateRepeatInput & { link: string }) {
  return makeRepeatFn({ data })
}

/** Fills an activity's name, type, place, hours, website, phone and picture from a Google Maps link. */
export function fillActivityFromMapsLink(activityId: string, link: string) {
  return fillFn({ data: { activityId, link } })
}

/**
 * One link of a Paste Maps links paste: a new card in Ideas, filled from it. A
 * link that can't be read makes none. With `save` it goes in Places too, and
 * `notSaved` says why when it can't.
 */
export function addActivityFromLink(tripId: string, link: string, save = false) {
  return addFromLinkFn({ data: { tripId, link, save } })
}

/**
 * New activity with a Google Maps link: a card on the day picked, filled from
 * the link; a name typed and a type picked stay. One whose link can't be read
 * is still made, with the name typed,
 * and `failed` says why. A place already on the trip makes none.
 */
export function makeActivityFromLink(input: {
  tripId: string
  link: string
  day: number | null
  title: string
  typeId: string | null
  startTime: string | null
  durationMinutes: number | null
  mustDo?: boolean
  nights?: number | null
}) {
  return makeFromLinkFn({ data: input })
}

/** A new saved place from one Maps link; a name typed and a type picked win. One already saved, or a link that can't be read, makes none. */
export function makeSavedPlaceFromLink(input: { link: string; title: string; typeId: string | null }) {
  return makeSavedFn({ data: input })
}

/** Fills a saved place from a Maps link, its picture only when it has none, and answers with it as saved. */
export function fillSavedPlace(savedPlaceId: string, link: string) {
  return fillSavedFn({ data: { savedPlaceId, link } })
}
