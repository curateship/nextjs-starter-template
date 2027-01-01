import { z } from "zod"

import { MAX_COVER_IMAGES } from "@/lib/notes/page-cover"
import { MAX_TYPES } from "@/lib/travel/activity-types"
import { citySchema } from "@/lib/travel/city"
import { MAX_REPEATS, overlapOkSchema } from "@/lib/travel/repeat-rules"
import {
  CARD_TIME_PATTERN,
  CURRENCIES,
  DAY_PARTS,
  dayInfoSchema,
  hoursSpanSchema,
  id,
  MAX_TAG_LENGTH,
  MAX_TRIP_DAYS,
  openingHoursSchema,
  photoCreditSchema,
  placeSchema,
  TRAVEL_MODES,
  ACTIVITY_NAME_MAX,
  TRIP_NAME_MAX,
  TRIP_STATUSES,
  tripHoursSchema,
} from "@/lib/travel/rules"

/**
 * The shapes each Travel endpoint accepts. Every sentence here is shown to the
 * person when their input is refused, so each one says what to change.
 */

/** Only web addresses, never `javascript:` or a file on the server. */
export const webAddress = z
  .string()
  .trim()
  .max(500)
  .url("Type a full web address, starting with https://.")
  .refine((value) => /^https?:\/\//i.test(value), "Type a full web address, starting with https://.")

export const phoneNumber = z
  .string()
  .trim()
  .max(40)
  .regex(/^[0-9+()\-.\s]*$/, "A phone number has only digits, spaces and + ( ) -.")

const name = z
  .string()
  .trim()
  .min(1, "Give the trip a name.")
  .max(TRIP_NAME_MAX, `A trip's name can be at most ${TRIP_NAME_MAX} characters.`)

const days = z
  .number()
  .int()
  .min(1, "A trip needs at least one day.")
  .max(MAX_TRIP_DAYS, `A trip can have at most ${MAX_TRIP_DAYS} days.`)

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.")

const money = z.number().int().min(0).max(10_000_000_000)

export const createTripSchema = z.object({
  name,
  days,
  currency: z.enum(CURRENCIES),
  startDate: isoDate.nullable(),
  destination: z.string().trim().max(120).nullable().optional(),
  /** The last trip's repeats to bring along (Travel features 9, part 135). */
  repeatIds: z.array(id).max(MAX_REPEATS).optional(),
  /** Saved places for its Ideas, in the order they are listed there (Travel features 11, part 33). */
  placeIds: z.array(id).max(500).optional(),
})
export type CreateTripInput = z.infer<typeof createTripSchema>

export const tagSchema = z.string().trim().min(1).max(MAX_TAG_LENGTH, `A tag can be at most ${MAX_TAG_LENGTH} characters.`)

export const updateTripSchema = z.object({
  tripId: id,
  name: name.optional(),
  destination: z.string().trim().max(120).nullable().optional(),
  startDate: isoDate.nullable().optional(),
  currency: z.enum(CURRENCIES).optional(),
  timeZone: z.string().max(64).nullable().optional(),
  budgetCents: money.nullable().optional(),
  status: z.enum(TRIP_STATUSES).optional(),
  coverUrl: z.string().max(1000).nullable().optional(),
  coverCredit: photoCreditSchema.nullable().optional(),
  /** The trip's cover pictures, by address. The server keeps each one's credit itself. */
  coverImages: z.array(z.string().min(1).max(1000)).max(MAX_COVER_IMAGES).optional(),
  /** The editor's own document as JSON text; the server cleans it. */
  description: z.string().max(100_000, "The description is too long to save.").optional(),
  /** Lock blocks: the description reads only while this is on. */
  descriptionLocked: z.boolean().optional(),
  travelMode: z.enum(TRAVEL_MODES).optional(),
  /** Only the part of the hours that changed, so two quick picks don't undo each other. */
  hours: tripHoursSchema.partial().optional(),
  /** Whether the trip's repeats go to the phone calendar (Travel features 9, part 25). */
  repeatsOnPhone: z.boolean().optional(),
  /** The types the phone calendar leaves out, "none" for no type (Travel features 9, part 145). */
  phoneTypesOff: z.array(z.string().min(1).max(36)).max(MAX_TYPES + 1).optional(),
  tags: z
    .array(tagSchema)
    .max(10, "A trip can have at most 10 tags.")
    .optional(),
})
export type UpdateTripInput = z.infer<typeof updateTripSchema>

/** A day's description. `only` leaves the other days it is shared with as they are. */
export const dayInfoInputSchema = dayInfoSchema.pick({ note: true }).extend({ tripId: id, day: days, only: z.boolean().optional() })
/** The last day a description shows on (Travel features 9, part 104). */
export const shareDayInfoSchema = z.object({ tripId: id, day: days, last: days })

/** The hours of every day from `first` to `last`, or null to have them as the trip does (Travel features 9, parts 74 and 76). */
export const dayHoursInputSchema = z.object({
  tripId: id,
  first: days,
  last: days,
  /** Only From or To, from a pick of one, leaves the other as it is. */
  hours: hoursSpanSchema.partial().nullable(),
})
export type DayHoursInput = z.infer<typeof dayHoursInputSchema>

const title = z
  .string()
  .trim()
  .min(1, "Give the activity a name.")
  .max(ACTIVITY_NAME_MAX, `An activity's name can be at most ${ACTIVITY_NAME_MAX} characters.`)

const startTime = z.string().regex(CARD_TIME_PATTERN, "Pick a time.").nullable()

/** Up to a full day, in minutes. A hotel's stay is its nights, not its length. */
const duration = z
  .number()
  .int()
  .min(5, "An activity lasts at least 5 minutes.")
  .max(24 * 60, "An activity can last at most 24 hours. Use nights for a stay.")
  .nullable()

export const createActivitySchema = z.object({
  tripId: id,
  /** Null is the Ideas column. */
  day: days.nullable(),
  title,
  typeId: id.nullable().optional(),
  startTime: startTime.optional(),
  durationMinutes: duration.optional(),
  costCents: money.nullable().optional(),
  mustDo: z.boolean().optional(),
  nights: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable().optional(),
})
export type CreateActivityInput = z.infer<typeof createActivitySchema>

export const updateActivitySchema = z.object({
  activityId: id,
  title: title.optional(),
  typeId: id.nullable().optional(),
  startTime: startTime.optional(),
  /** Only kept while there is no start time; a start time clears it. */
  dayPart: z.enum(DAY_PARTS).nullable().optional(),
  durationMinutes: duration.optional(),
  nights: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable().optional(),
  place: placeSchema.nullable().optional(),
  /** Google's own city for a place just picked, kept beside it (Travel features 11, part 2). */
  foundCity: citySchema.nullable().optional(),
  openingHours: openingHoursSchema.nullable().optional(),
  website: webAddress.nullable().optional(),
  menuUrl: webAddress.nullable().optional(),
  phone: phoneNumber.nullable().optional(),
  /** The editor's own document, as JSON text; the server cleans it (`src/lib/travel/notes.ts`). */
  notes: z.string().max(100_000, "Notes are too long to save.").optional(),
  costCents: money.nullable().optional(),
  done: z.boolean().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  goAgain: z.boolean().optional(),
  mustDo: z.boolean().optional(),
  locked: z.boolean().optional(),
  overlapOk: overlapOkSchema.nullable().optional(),
  photoUrl: z.string().max(1000).nullable().optional(),
  photoCredit: photoCreditSchema.nullable().optional(),
})
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>

/** Cards and the start times they get, saved together. A locked card keeps its own whatever this says. */
export const cardTimesSchema = z.array(z.object({ activityId: id, startTime })).max(500)
export type CardTimes = z.infer<typeof cardTimesSchema>

export const moveActivitySchema = z.object({
  activityId: id,
  /** Null is the Ideas column. */
  day: days.nullable(),
  /**
   * The column's cards in the order they were dropped, the moved card
   * included. Cards with a start time are shown by time whatever this says.
   */
  order: z.array(id).max(500),
  /** Every ticked card dragged together, the moved card included, in the order they land. */
  group: z.array(id).max(500).optional(),
  /** The times it was dropped on, in the same save (Travel features 9, parts 49 and 52). */
  times: cardTimesSchema.optional(),
})

/** Two cards made from one: how long the first stays, and when the second is (Travel features 9, part 66). */
export const splitActivitySchema = z.object({
  activityId: id,
  firstMinutes: duration.unwrap(),
  second: z.object({ startTime: startTime.unwrap(), durationMinutes: duration.unwrap() }),
})
export type SplitActivityInput = z.infer<typeof splitActivitySchema>

export const duplicateActivitySchema = z.object({
  activityId: id,
  /** When the copy is; left out, it is when its card is. */
  startTime: startTime.optional(),
})

export const copyToDaysSchema = z.object({ activityId: id, days: z.array(days).min(1).max(MAX_TRIP_DAYS) })
