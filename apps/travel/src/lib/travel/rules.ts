import { z } from "zod"

/**
 * What a trip and an activity may hold, shared by the server's checks and the
 * screens. Nothing here reaches the database or the network.
 */

export const TRIP_STATUSES = ["planning", "booked", "done"] as const
export type TripStatus = (typeof TRIP_STATUSES)[number]
export const TRIP_STATUS_LABEL: Record<TripStatus, string> = {
  planning: "Planning",
  booked: "Booked",
  done: "Done",
}

/** The status's dot, as a row's dot reads elsewhere: blue planning, amber booked, green done. */
export const TRIP_STATUS_DOT: Record<TripStatus, string> = {
  planning: "bg-blue-500",
  booked: "bg-amber-500",
  done: "bg-green-600",
}

export const TRAVEL_MODES = ["walk", "transit", "drive"] as const
export type TravelMode = (typeof TRAVEL_MODES)[number]
export const TRAVEL_MODE_LABEL: Record<TravelMode, string> = {
  walk: "Walk",
  transit: "Transit",
  drive: "Drive",
}

/**
 * A rough time for a card with no start time (Travel features part 2; Tyler,
 * 3 Nov 2026: "Add Night too"). A day sorts by these, and a timed card counts
 * as the part its hour falls in.
 */
export const DAY_PARTS = ["morning", "afternoon", "evening", "night"] as const
export type DayPart = (typeof DAY_PARTS)[number]
export const DAY_PART_LABEL: Record<DayPart, string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
  night: "Night",
}

/** When each part of the day starts, in minutes after the day's midnight. */
export const PART_STARTS: Record<DayPart, number> = { morning: 0, afternoon: 12 * 60, evening: 17 * 60, night: 21 * 60 }

/** The part of the day a start time falls in: before 12:00 Morning, to 17:00 Afternoon, to 21:00 Evening, then Night. */
export function partOfTime(time: string): DayPart {
  const minutes = Number(time.slice(0, 2)) * 60
  return DAY_PARTS.filter((part) => PART_STARTS[part] <= minutes).at(-1)!
}

/** A year away fits, and a wrong year picked as the end date is still caught (Tyler, 19 Dec 2026; it was 60). The database holds the same number (migration 0138). */
export const MAX_TRIP_DAYS = 365
/** How long one of a trip's tags can be. */
export const MAX_TAG_LENGTH = 30
export const TRIP_NAME_MAX = 120
/** An activity's, a repeat's and a place's. */
export const ACTIVITY_NAME_MAX = 200

/** The currencies a trip can be in. A short list people actually travel with. */
export const CURRENCIES = [
  "USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "CNY", "HKD", "SGD",
  "KRW", "THB", "VND", "IDR", "MYR", "PHP", "INR", "AED", "MXN", "BRL", "ZAR",
  "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "TRY", "ISK",
] as const
export type Currency = (typeof CURRENCIES)[number]

/** The browser's list of currency names, made once and kept for every row. */
let currencyNames: Intl.DisplayNames | undefined

/**
 * A currency list's row: "ISK · Icelandic Króna", the name from the browser's own list, or the code alone
 * where it has none (Travel polish 4, part 18). The picked value still shows as the code.
 */
export function currencyLabel(code: string) {
  try {
    currencyNames ??= new Intl.DisplayNames(["en"], { type: "currency" })
    const name = currencyNames.of(code)
    return name && name !== code ? `${code} · ${name}` : code
  } catch {
    return code
  }
}

/**
 * A place as Google or a person typed it. `placeId` is Google's, when it came
 * from there. The last four come only from Google, and only on places picked
 * or pasted since 4 Nov 2026 (More Travel features part 1: "New fills only"):
 * its stars out of 5, how many reviews they're from, its price from 0 (free)
 * to 4, and Google's kinds of place, which say whether it is outdoors.
 */
export const placeSchema = z.object({
  name: z.string().trim().max(200),
  address: z.string().trim().max(400),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  placeId: z.string().max(300).nullable(),
  rating: z.number().min(0).max(5).nullable().optional(),
  ratingCount: z.number().int().min(0).max(100_000_000).nullable().optional(),
  priceLevel: z.number().int().min(0).max(4).nullable().optional(),
  kinds: z.array(z.string().max(60)).max(30).optional(),
})
export type Place = z.infer<typeof placeSchema>

/**
 * Opening hours per weekday, 0 = Sunday … 6 = Saturday. Each day is a list of
 * "HH:MM" to "HH:MM" spans; an empty list is closed, and null is a day nobody
 * set, which is never called closed (Travel polish 3, part 2). A closing time
 * before the opening time runs past midnight.
 */
const hhmm = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
/** The most times a place opens in one day. */
export const MAX_DAY_OPENINGS = 4
export const openingHoursSchema = z
  .array(z.array(z.object({ open: hhmm, close: hhmm })).max(MAX_DAY_OPENINGS).nullable())
  .length(7)
export type OpeningHours = z.infer<typeof openingHoursSchema>

/** Credit links only ever point at Unsplash itself, so a saved credit can't carry a `javascript:` link onto the page. */
const creditLink = z
  .string()
  .max(500)
  .refine((value) => value.startsWith("https://unsplash.com/"), "That credit link isn't an Unsplash address.")

/** Who took an Unsplash photo, shown under it as Unsplash's rules ask. */
export const photoCreditSchema = z.object({
  name: z.string().max(200),
  profileUrl: creditLink,
  photoPageUrl: creditLink,
})
export type PhotoCredit = z.infer<typeof photoCreditSchema>

export const hoursSpanSchema = z.object({ from: hhmm, to: hhmm })
/** The first and last time of a day. "00:00" as the end is midnight, and an end that isn't after the start is the next morning. */
export type HoursSpan = z.infer<typeof hoursSpanSchema>

/**
 * A day's own text, and its own hours when they aren't the trip's (Travel
 * features 9, part 74). Days had a city too until 3 Nov 2026; old rows may
 * still hold it and it is ignored.
 */
export const dayInfoSchema = z.object({
  note: z.string().trim().max(200),
  hours: hoursSpanSchema.optional(),
  /** The same on every day one description is shared over (Travel features 9, part 104). */
  shared: z.string().max(40).optional(),
})
export type DayInfo = z.infer<typeof dayInfoSchema>

export const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/
/**
 * When an activity starts, counted from its own day's midnight: "24:30" is
 * half past the next midnight, at the foot of its day (Travel features 9, part
 * 77). The database holds the same rule (migration 0146).
 */
export const CARD_TIME_PATTERN = /^[0-2][0-9]:[0-5][0-9]$/
/** The latest a day can run, 6:00 AM the next morning, in minutes after its own midnight. */
export const LATEST_END = 30 * 60

/** The minutes from one of the Board's times to the next (Travel features 9, part 78). */
export const TIME_STEPS = [15, 30, 60] as const
/** The minutes that can be kept free between two activities (Travel features 9, part 79). */
export const TIME_GAPS = [0, 15, 30] as const

/**
 * The hours of a day a trip plans in (Travel features 9, part 2). An end past
 * midnight is the next morning, as a place's opening hours already work.
 */
export const tripHoursSchema = hoursSpanSchema.extend({
  /** Saturday's and Sunday's own hours, or null to follow the other days (part 75). */
  weekend: hoursSpanSchema.nullable(),
  step: z.literal(TIME_STEPS),
  gap: z.literal(TIME_GAPS),
})
export type TripHours = z.infer<typeof tripHoursSchema>

/** What every trip starts with, and what a value that can't be read counts as. The database holds the same (migration 0142). */
export const DEFAULT_TRIP_HOURS: TripHours = { from: "08:00", to: "20:00", weekend: null, step: 30, gap: 0 }

/** A trip's hours. A copy of the trip kept in the browser from before 27 Dec 2026 has none. */
export function readTripHours(trip: { hours?: unknown }): TripHours {
  const read = tripHoursSchema.safeParse(trip.hours)
  return read.success ? read.data : DEFAULT_TRIP_HOURS
}

export const id = z.string().min(1).max(36)

/** The most photos one card holds, its own picture included. */
export const MAX_CARD_PHOTOS = 30

/** A currency's sign, with the letters some have before it ("CA$"), or its code ("JPY"). */
const CURRENCY_MARK = `(?:${CURRENCIES.join("|")}|[A-Z]{0,3}\\p{Sc})`
/** An amount with its spaces taken out: digits, with commas only between groups of them, and the currency before or after. */
const AMOUNT = new RegExp(`^${CURRENCY_MARK}?((?:\\d{1,3}(?:,\\d{2,3})*,\\d{3}|\\d+)(?:\\.\\d*)?|\\.\\d+)${CURRENCY_MARK}?$`, "iu")

/**
 * Money typed by a person, such as "1,240.50", "$12.50" or "1200 JPY", in
 * cents. Null when blank or anything else: a minus sign, a word, or a comma
 * where the decimal point goes is never dropped to leave another amount
 * (Travel polish 2, part 1).
 */
export function parseMoney(text: string): number | null {
  const amount = AMOUNT.exec(text.replace(/\s/g, ""))
  if (!amount) return null
  const value = Number(amount[1].replace(/,/g, ""))
  if (value > 100_000_000) return null
  return Math.round(value * 100)
}

/** Cents as the trip's money, such as "$1,240" or "¥8,000". */
export function formatMoney(cents: number, currency: string): string {
  const whole = cents % 100 === 0
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(cents / 100)
  } catch {
    return `${(cents / 100).toFixed(whole ? 0 : 2)} ${currency}`
  }
}
