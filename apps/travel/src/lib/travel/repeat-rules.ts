import { z } from "zod"

import { CARD_TIME_PATTERN, MAX_TRIP_DAYS } from "@/lib/travel/rules"

/**
 * What a repeat's rule may hold: which days it is on and at what times (Travel
 * features 9, stage 2). It is one checked JSON value on `travel_repeats`, so
 * the task's later kinds of repeat need no migration of their own.
 */

/** The most repeats one trip holds. */
export const MAX_REPEATS = 50
/** The most times a day one repeat has (part 113). */
export const MAX_REPEAT_TIMES = 4
/** "Skip days with 70% rain or more" (part 131). */
export const REPEAT_RAIN_FROM = 70
/** The furthest apart "Every 2 days" goes (part 111). */
export const MAX_REPEAT_GAP = 30

/**
 * Every day, the picked weekdays, every so many days, so many times a week on days picked by hand, or on just the days
 * picked, which is what cards joined into one repeat are on (part 109).
 */
const REPEAT_KINDS = ["daily", "weekdays", "every", "weekly", "days"] as const

const clock = z.string().regex(CARD_TIME_PATTERN, "Pick a time.").nullable()
const minutes = z.number().int().min(5).max(24 * 60).nullable()
const dayNumber = z.number().int().min(1).max(MAX_TRIP_DAYS)
const weekdayNumber = z.number().int().min(0).max(6)

/** A start and a length. No start time puts it at the top of the day with a tick box (part 118). */
export const ownTimeSchema = z.object({ startTime: clock, durationMinutes: minutes })
export type OwnTime = z.infer<typeof ownTimeSchema>

/**
 * One of a repeat's times. The slot is its fixed number, never the clock time,
 * so 1:00 PM moved to 2:00 PM keeps every day's Done tick.
 */
const repeatTimeSchema = ownTimeSchema.extend({ slot: z.number().int().min(0).max(99) })
export type RepeatTime = z.infer<typeof repeatTimeSchema>

export const repeatRuleSchema = z.object({
  kind: z.enum(REPEAT_KINDS),
  /** For the picked weekdays, 0 = Sunday … 6 = Saturday. */
  weekdays: z.array(weekdayNumber).max(7),
  /** The picked weekdays of every second week, counted from the week of its first day (part 112). */
  everyOther: z.boolean(),
  /** "Every 2 days" (part 111). */
  every: z.number().int().min(2).max(MAX_REPEAT_GAP),
  /** "3 times a week" (part 117). */
  perWeek: z.number().int().min(1).max(21),
  /** Its first and last day by number, or null for the trip's. */
  from: dayNumber.nullable(),
  to: dayNumber.nullable(),
  /**
   * The days this half covers, once "From this day on" has cut the repeat in two (part 14). `from` and `to` above
   * stay the whole repeat's, so "Every 2 days" keeps its count and a new last day leaves no hole between halves.
   */
  part: z.object({ from: dayNumber.nullable(), to: dayNumber.nullable() }),
  /** It ends once it has been on this many days (part 115). */
  after: z.number().int().min(1).max(MAX_TRIP_DAYS).nullable(),
  times: z.array(repeatTimeSchema).min(1).max(MAX_REPEAT_TIMES),
  /** Other times on some of the picked weekdays (part 114). */
  byWeekday: z.array(ownTimeSchema.extend({ weekday: weekdayNumber })).max(7),
})
export type RepeatRule = z.infer<typeof repeatRuleSchema>

/** A daily repeat over the whole trip at one time: what a new one starts as, before what was picked. */
export function newRule(time: OwnTime, picked: Partial<RepeatRule> = {}): RepeatRule {
  return {
    kind: "daily",
    weekdays: [],
    everyOther: false,
    every: 2,
    perWeek: 3,
    from: null,
    to: null,
    part: { from: null, to: null },
    after: null,
    times: [{ slot: 0, ...time }],
    byWeekday: [],
    ...picked,
  }
}

/** Its days are the ones put there by hand, and nothing is skipped. */
export const picksDays = ({ kind }: Pick<RepeatRule, "kind">) => kind === "weekly" || kind === "days"

/** Monday to Friday. */
export const WORKDAYS: readonly number[] = [1, 2, 3, 4, 5]

/** Days a repeat was switched off, by number. No end is off since then (part 119). */
export type OffDays = { from: number; to: number | null }[]

/** The one place a repeat is for (part 130). */
export const onlyCitySchema = z.object({
  name: z.string().trim().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})
export type OnlyCity = z.infer<typeof onlyCitySchema>

/** Why one day has none of a repeat, on that day's own row: by hand, for rain, or made a card of its own. */
export type DaySkip = "hand" | "rain" | "card"

/** An overlap said to be fine: the other card, and both times as they were (part 61). */
export const overlapOkSchema = z.object({ with: z.string().min(1).max(60), mine: ownTimeSchema, theirs: ownTimeSchema })
export type OverlapOk = z.infer<typeof overlapOkSchema>
