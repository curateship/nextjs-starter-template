import { z } from "zod"

import { TYPE_COLORS } from "@/lib/travel/activity-types"
import { MAX_REPEAT_TIMES, onlyCitySchema, overlapOkSchema, ownTimeSchema, repeatRuleSchema } from "@/lib/travel/repeat-rules"
import { id, MAX_TRIP_DAYS, photoCreditSchema } from "@/lib/travel/rules"
import { updateActivitySchema } from "@/lib/travel/schemas"

/** The shapes the repeat endpoints accept (Travel features 9, stage 2). What an activity has too is checked the same way. */

const dayNumber = z.number().int().min(1).max(MAX_TRIP_DAYS)
const slot = z.number().int().min(0).max(99)
/** Every day of the longest trip, at the most times a day. */
const MAX_DAY_ROWS = MAX_TRIP_DAYS * MAX_REPEAT_TIMES

/** What a day of a repeat can be given of its own. Null puts the repeat's own time back. */
const dayPatchSchema = z.object({
  ownTime: ownTimeSchema.nullable().optional(),
  done: z.boolean().optional(),
  /** Off that day by hand, for the rain of the day, or neither. The server alone says a day was booked over or made a card. */
  skip: z.enum(["hand", "rain"]).nullable().optional(),
  rain: z.number().int().min(0).max(100).nullable().optional(),
  /** Shown although a skip leaves the day out. */
  shown: z.boolean().optional(),
  /** Put there by hand, for so many times a week. */
  added: z.boolean().optional(),
  notes: z.string().max(100_000, "Notes are too long to save.").optional(),
  ticks: z.array(z.string().min(1).max(64)).max(500).nullable().optional(),
  overlapOk: overlapOkSchema.nullable().optional(),
})
export type RepeatDayPatch = z.infer<typeof dayPatchSchema>

/** The days a clash question changed, sent with the repeat they belong to. */
const clashDaysSchema = z
  .array(z.object({ day: dayNumber, slot, ownTime: ownTimeSchema.nullable().optional(), skip: z.literal("hand").optional() }))
  .max(MAX_DAY_ROWS)
export type ClashDays = z.infer<typeof clashDaysSchema>

const fields = updateActivitySchema.pick({
  title: true, typeId: true, place: true, openingHours: true, website: true, menuUrl: true, phone: true, notes: true,
  costCents: true, rating: true, goAgain: true,
})

const repeatPatchSchema = fields.extend({
  /** Only the parts of the rule that changed. */
  rule: repeatRuleSchema.omit({ part: true }).partial().optional(),
  costOnce: z.boolean().optional(),
  color: z.enum(TYPE_COLORS).nullable().optional(),
  skipHolidays: z.boolean().optional(),
  skipFlights: z.boolean().optional(),
  skipClosed: z.boolean().optional(),
  skipRain: z.boolean().optional(),
  onlyCity: onlyCitySchema.nullable().optional(),
  onPhone: z.boolean().optional(),
  inBar: z.boolean().optional(),
  bookOver: z.boolean().optional(),
  locked: z.boolean().optional(),
})
export type RepeatPatch = z.infer<typeof repeatPatchSchema>

export const createRepeatSchema = z.object({
  tripId: id,
  title: fields.shape.title.unwrap(),
  typeId: id.nullable().optional(),
  rule: repeatRuleSchema.omit({ part: true }),
  days: clashDaysSchema.optional(),
})
export type CreateRepeatInput = z.infer<typeof createRepeatSchema>

export const updateRepeatSchema = z.object({
  repeatId: id,
  /** Null for every day. A day is "From this day on", which leaves the days before it as they were. */
  fromDay: dayNumber.nullable(),
  patch: repeatPatchSchema,
  days: clashDaysSchema.optional(),
})
export type UpdateRepeatInput = z.infer<typeof updateRepeatSchema>

export const repeatDaysSchema = z.object({
  repeatId: id,
  days: z.array(z.object({ day: dayNumber, slot })).min(1).max(MAX_DAY_ROWS),
  patch: dayPatchSchema,
})
export type RepeatDaysInput = z.infer<typeof repeatDaysSchema>

/** A card made a repeat (part 108). Its time stays the card's, so only the days are picked. */
export const repeatCardSchema = z.object({
  activityId: id,
  rule: repeatRuleSchema.omit({ part: true, times: true, byWeekday: true }),
  /** The card's own day isn't one the picked days would show it on, and it stays there all the same. */
  shown: z.boolean(),
  days: clashDaysSchema.optional(),
})
export type RepeatCardInput = z.infer<typeof repeatCardSchema>

/** One day of a repeat (part 110). */
export const repeatDaySchema = z.object({ repeatId: id, day: dayNumber, slot })

/** The switch of part 119. */
export const switchRepeatSchema = z.object({ repeatId: id, on: z.boolean() })

/** Every repeat of a day, off or back (part 15). */
export const skipDaySchema = z.object({ tripId: id, day: dayNumber, skip: z.boolean() })

export const binRepeatSchema = z.object({ repeatId: id, fromDay: dayNumber.nullable() })

export const repeatPhotosSchema = z.object({
  repeatId: id,
  photos: z.array(z.object({ url: z.string().min(1).max(1000), credit: photoCreditSchema.nullable() })).max(100),
})
