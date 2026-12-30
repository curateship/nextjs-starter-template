import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { citySchema, type City } from "@/lib/travel/city"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { DRAFT_DAYS_MAX, FILL_COUNTS, SUGGESTED_MAX } from "@/lib/travel/fill-day"
import { CARD_TIME_PATTERN, MAX_TRIP_DAYS, id } from "@/lib/travel/rules"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { userPost } from "@/server/guards"
import {
  createDraftActivities,
  draftTripPlan,
  fillTripDay,
  fillTripGaps,
  IDEAS_MAX,
  suggestTripIdeas,
} from "@/server/travel/trip-draft"
import { saveSuggestedPlaces, suggestPlaces } from "@/server/travel/suggest-places"
import { suggestForTime } from "@/server/travel/suggest-time"

import type { DraftItem } from "@/server/travel/trip-draft"

export type { DraftItem, IdeaItem, MadePlan, TripDraft } from "@/server/travel/trip-draft"
export type { SuggestedPlace } from "@/server/travel/suggest-places"
export type { TimeIdea } from "@/server/travel/suggest-time"

const day = z.number().int().min(1).max(MAX_TRIP_DAYS)
/** The days ticked. The server says why when there are more than one draft plans. */
const days = z.array(day).max(MAX_TRIP_DAYS)
/** How many to add on each day, or null for the AI to decide. */
const count = z.number().int().min(FILL_COUNTS[0]).max(FILL_COUNTS[FILL_COUNTS.length - 1]).nullable()

/** Each plan made can look up 70 places on Google, so one person can only make so many. */
async function limitPlans(userId: string) {
  try {
    await enforceRateLimit(`travel-trip-draft:${userId}`, { maxAttempts: 20, windowSeconds: 10 * 60 })
  } catch (error) {
    if (error instanceof Error && error.message.includes("RATE_LIMITED")) throw new Error(TRAVEL_ERRORS.tooManySearches)
    throw error
  }
}

// A POST because it spends AI allowance, even though nothing is saved.
const draftFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, days }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return draftTripPlan(context.user.id, data)
  })

// Fill this day (More Travel features part 6): the same allowance as drafting, and nothing saved either.
const fillDayFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, day, count }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return fillTripDay(context.user.id, data)
  })

// Fill every gap (Travel features 4, part 10): the same allowance, and nothing saved either.
const fillGapsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, days, count }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return fillTripGaps(context.user.id, data)
  })

// Suggest something for a time (Travel features 9, part 152): the same allowance, and nothing saved either.
const timeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, day, startTime: z.string().regex(CARD_TIME_PATTERN), wish: z.string().max(200) }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return suggestForTime(context.user.id, data)
  })

const createFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      tripId: id,
      items: z
        .array(
          z.object({
            day,
            title: z.string().trim().min(1, "Give every activity a name, or untick it.").max(200),
            typeId: id.nullable(),
            startTime: z.string().regex(CARD_TIME_PATTERN, "Pick a time.").nullable(),
            durationMinutes: z.number().int().min(5).max(24 * 60).nullable(),
            savedPlaceId: id.nullable().optional(),
          })
        )
        .min(1, "Tick at least one activity to add.")
        .max(DRAFT_DAYS_MAX * 5),
    })
  )
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return createDraftActivities(context.user.id, data)
  })

// Suggest Ideas (Travel features 3, part 9): the same allowance, and nothing saved either.
const ideasFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return suggestTripIdeas(context.user.id, data)
  })

const createIdeasFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      tripId: id,
      items: z
        .array(
          z.object({
            title: z.string().trim().min(1, "Give every place a name, or untick it.").max(200),
            typeId: id.nullable(),
          })
        )
        .min(1, "Tick at least one place to add.")
        .max(IDEAS_MAX),
    })
  )
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return createDraftActivities(context.user.id, {
      tripId: data.tripId,
      items: data.items.map((item) => ({ ...item, day: null, startTime: null, durationMinutes: null })),
    })
  })

// Suggest more with AI (Travel features 11, part 38): the same allowance, and nothing saved either.
const placesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ tripId: id, typeId: id, city: citySchema.nullable() }))
  .handler(async ({ data, context }) => {
    await limitPlans(context.user.id)
    return suggestPlaces(context.user.id, data)
  })

const savePlacesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      typeId: id,
      city: citySchema.nullable(),
      titles: z.array(z.string().trim().min(1, "Give every place a name, or untick it.").max(200)).min(1, "Tick at least one place to save.").max(SUGGESTED_MAX),
    })
  )
  .handler(async ({ data, context }) => saveSuggestedPlaces(context.user.id, data))

/** Asks the AI for up to five places of one type in a city. Nothing is saved. */
export function suggestInCity(tripId: string, typeId: string, city: City | null) {
  return placesFn({ data: { tripId, typeId, city } })
}

/** Saves the ticked ones to Places. */
export function saveSuggested(input: { typeId: string; city: City | null; titles: string[] }) {
  return savePlacesFn({ data: input })
}

/** Asks the AI for 10 places for the trip's Ideas (Travel features 3, part 9). Nothing is saved. */
export function suggestIdeas(tripId: string) {
  return ideasFn({ data: { tripId } })
}

/** Puts the ticked suggested places into Ideas, never onto a day. */
export function createIdeas(tripId: string, items: { title: string; typeId: string | null }[]) {
  return createIdeasFn({ data: { tripId, items } })
}

/** Asks the AI for a first plan for some of the trip's empty days (Travel features part 7). Nothing is saved. */
export function draftPlan(tripId: string, days: number[]) {
  return draftFn({ data: { tripId, days } })
}

/** Asks the AI for timed sights and meals in one day's free time (More Travel features part 6). Nothing is saved. */
export function fillDay(tripId: string, day: number, count: number | null) {
  return fillDayFn({ data: { tripId, day, count } })
}
/** AI ideas for the free time on some of the days that already have plans (Travel features 4, part 10). */
export function fillGaps(tripId: string, days: number[], count: number | null) {
  return fillGapsFn({ data: { tripId, days, count } })
}
/** Asks the AI for three ideas for a time of a day (Travel features 9, part 152). Nothing is saved. */
export function suggestAtTime(tripId: string, day: number, startTime: string, wish: string) {
  return timeFn({ data: { tripId, day, startTime, wish } })
}

/** Makes the ticked activities of a drafted plan. */
export function createPlan(tripId: string, items: DraftItem[]) {
  return createFn({ data: { tripId, items } })
}
