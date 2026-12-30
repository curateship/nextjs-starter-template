import { and, eq, isNull } from "drizzle-orm"
import { z } from "zod"

import type { BuiltinType } from "@/lib/travel/activity-types"
import { formatTime } from "@/lib/travel/board"
import { staysForDay } from "@/lib/travel/best-order"
import { cityFields, NO_CITY } from "@/lib/travel/city"
import { dateOfDay, formatDayDate } from "@/lib/travel/dates"
import { daysToFill, DRAFT_DAYS_MAX, fitDayPlan, fitIntoWindows, windowText } from "@/lib/travel/fill-day"
import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { TIME_PATTERN } from "@/lib/travel/rules"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip, type TripRow } from "@/server/travel/access"
import { meteredAi, type AskAi } from "@/server/travel/ai"
import { autocompletePlaces, googleEnabled, placeDetails, type PlaceDetails } from "@/server/travel/google"
import { spendGoogleLookup } from "@/server/travel/google-usage"
import { placesForPlan } from "@/server/travel/plan-places"
import { planTripRepeats } from "@/server/travel/repeat-plan"
import { copiedCard, listSavedPlaces, type SavedPlace } from "@/server/travel/saved-places"
import { activityCity, travelActivities, travelRepeats } from "@/server/travel/schema"
import { blankActivity, MAX_ACTIVITIES } from "@/server/travel/trips"
import { savedGooglePhoto } from "@/server/travel/place-photo"
import { builtinTypeId, checkTypeId } from "@/server/travel/types"

/**
 * Draft a trip with AI (Travel features part 7; Tyler, 3 Nov 2026: "Sights
 * and food, timed"). The AI writes 3 to 5 sights and meals for each empty day,
 * with start times and lengths, for the trip's destination. Nothing is saved
 * when the plan is drafted: it goes back to the window to be checked, changed
 * or unticked, and only what is left ticked is made.
 *
 * A day that already has a card is left alone, so a draft never adds to or
 * removes anything already planned. At most 14 days are drafted at once, the
 * ones ticked in the window.
 *
 * Every plan is told his saved places in its days' cities and uses them before
 * naming others (Travel features 11, part 37; `plan-places.ts`).
 */

/** The most activities a drafted day keeps. */
const PER_DAY_MAX = 5
/** About 45 words a card, 70 cards, with room to spare. */
const MAX_ANSWER_TOKENS = 6_000
/** Places looked up on Google at once while making the plan. */
const AT_ONCE = 4

/** Work isn't here: a plan the AI makes never adds any (Travel features 9, part 9). */
export const KINDS = ["flight", "hotel", "food", "cafe", "sight", "transport", "other"] as const satisfies readonly BuiltinType[]

export type DraftItem = {
  day: number
  title: string
  /** The person's own type for what the AI said it is. Null when they removed it. */
  typeId: string | null
  startTime: string | null
  durationMinutes: number | null
  /** The saved place it is, which is then copied whole (Travel features 11, part 37). */
  savedPlaceId?: string | null
}

/** An activity to make from AI: on a day, or in Ideas when `day` is null (Travel features 3, part 9). */
export type PlannedItem = Omit<DraftItem, "day"> & { day: number | null }

export type TripDraft = {
  items: DraftItem[]
  /** The days planned. */
  days: number[]
}

/** The shell's metered AI, set for drafting a plan. */
export function draftAi(userId: string): AskAi {
  return meteredAi(userId, { feature: "travel-trip-draft", maxTokens: MAX_ANSWER_TOKENS, failed: TRAVEL_ERRORS.draftFailed })
}

/** Any field the AI gets wrong becomes empty, and a card with no name is dropped, rather than failing the plan. */
const activitySchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(KINDS).catch("other"),
  startTime: z.string().regex(TIME_PATTERN).nullable().catch(null),
  minutes: z.number().int().min(15).max(600).nullable().catch(null),
})
const answerSchema = z.object({
  days: z.array(
    z.object({
      day: z.number().int(),
      activities: z.array(z.unknown()).catch([]),
    })
  ),
})

const SYSTEM_PROMPT = [
  "You plan days of a trip, as a well-travelled local friend would.",
  "Answer with one JSON object and nothing else. No code fence, no words before or after.",
  'The shape is {"days":[{"day":1,"activities":[{"title":"...","kind":"sight","startTime":"09:00","minutes":90}]}]}.',
  'Give every day asked for 3 to 5 activities in the order they happen: sights, plus lunch and dinner at real places.',
  '"title" is the place\'s own name as Google Maps knows it, such as "Fushimi Inari Taisha" or "Nishiki Market".',
  '"kind" is one of "sight", "food", "cafe", "transport", "other"; "food" is somewhere for a meal, and "cafe" a cafe or a coffee shop.',
  '"startTime" is 24-hour HH:MM in local time, and "minutes" how long to spend there.',
  "Leave time to get between places, keep each day in one part of town, and never repeat a place on another day.",
  "Only name places that exist and are open to visitors.",
].join(" ")

/**
 * The JSON object in an answer, with any code fence or stray words around it
 * taken off, read with `schema`. Throws `failed` when there's none to read.
 */
export function readAnswer<T>(text: string, schema: z.ZodType<T>, failed: string): T {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start === -1 || end <= start) throw new Error(failed)
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error(failed)
  }
  const answer = schema.safeParse(parsed)
  if (!answer.success) throw new Error(failed)
  return answer.data
}

/**
 * The places already on the trip, Must do ones first, so the AI plans around
 * them and never plans one again (More Travel features part 4: "AI plans
 * around it"), its repeats included. Empty when the trip has none.
 */
export async function alreadyOnTrip(tripId: string, database: CustomShellDb) {
  const rows = await database
    .select({ title: travelActivities.title, mustDo: travelActivities.mustDo })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
  const repeats = await repeatPlaces(tripId, database)
  if (rows.length + repeats.length === 0) return ""
  const names = [...rows.filter((row) => row.mustDo), ...repeats, ...rows.filter((row) => !row.mustDo)]
    .map((row) => row.title.replace(/\s+/g, " ").slice(0, 80))
    .slice(0, 60)
  return `Already on the trip, so never plan these again: ${names.join("; ")}.`
}

/** Each repeat's name and place, which are on the trip as much as a card's (Travel features 9, stage 2). */
export async function repeatPlaces(tripId: string, database: CustomShellDb): Promise<PlaceLike[]> {
  const rows = await database
    .selectDistinctOn([travelRepeats.seriesId], { title: travelRepeats.title, place: travelRepeats.place })
    .from(travelRepeats)
    .where(and(eq(travelRepeats.tripId, tripId), isNull(travelRepeats.deletedAt)))
  return rows.map((row) => ({ ...row, ...NO_CITY }))
}

/** The saved places a plan for these days can use, once what is on the trip is left out. */
async function savedForPlan(userId: string, trip: TripRow, live: Awaited<ReturnType<typeof liveCards>>, days: number[], database: CustomShellDb) {
  return placesForPlan(userId, { trip, live, taken: [...live, ...(await repeatPlaces(trip.id, database))], days }, database)
}

/** The trip as every draft starts from it: checked, with its destination, its cards and what is free on each of its days. */
export async function tripToPlan(userId: string, tripId: string, database: CustomShellDb) {
  const trip = await requireTrip(userId, tripId, database)
  const destination = trip.destination?.trim()
  if (!destination) throw new Error(TRAVEL_ERRORS.draftNeedsDestination)
  const [live, repeats] = await Promise.all([liveCards(trip.id, database), planTripRepeats(trip, database)])
  return { trip, destination, live, repeats, days: daysToFill(trip, live, repeats) }
}

/** The days ticked in the window that can still be filled, 14 at most (Travel features 9, part 155). */
function pickedDays<T extends { day: number; windows: unknown[] }>(open: readonly T[], picked: readonly number[], none: string) {
  if (new Set(picked).size > DRAFT_DAYS_MAX) throw new Error(TRAVEL_ERRORS.fillTooManyDays)
  const days = open.filter((day) => picked.includes(day.day) && day.windows.length > 0)
  if (!days.length) throw new Error(none)
  return days
}

/**
 * Asks the AI for a plan for the empty days picked. The answer is checked
 * after the AI call has been written down, so a muddled answer still counts
 * as the call it was. Only the days asked for are kept, each with at most 5,
 * inside its own hours and off its repeats (Travel features 9, part 151).
 */
export async function draftTripPlan(
  userId: string,
  input: { tripId: string; days: number[] },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<TripDraft> {
  const { trip, destination, live, days: all } = await tripToPlan(userId, input.tripId, database)
  const days = pickedDays(all.filter((day) => !day.planned), input.days, TRAVEL_ERRORS.draftNoEmptyDays)
  const dayLines = days.map(({ day, windows }) => {
    const date = dateOfDay(trip.startDate, day)
    return `Day ${day}${date ? ` is ${formatDayDate(date)}` : ""}, free ${windows.map(windowText).join(" and ")}.`
  })
  const saved = await savedForPlan(userId, trip, live, days.map(({ day }) => day), database)
  const prompt = [
    `The trip is ${trip.days} days in ${destination}.`,
    trip.startDate ? `Day 1 is ${trip.startDate}, so mind what is shut on which weekday.` : "It has no dates yet.",
    `Plan these days, and only these, with nothing outside a day's free time: ${dayLines.join(" ")}`,
    saved.line,
    await alreadyOnTrip(trip.id, database),
  ]
    .filter(Boolean)
    .join(" ")
  const answer = readAnswer(await ask(SYSTEM_PROMPT, prompt), answerSchema, TRAVEL_ERRORS.draftFailed)
  const items: DraftItem[] = []
  for (const { day, windows } of days) {
    const ideas = saved.use(readIdeas(answer.days.find((each) => each.day === day)?.activities ?? []), day)
    items.push(...(await asItems(userId, day, fitDayPlan(ideas, windows).slice(0, PER_DAY_MAX), database)))
  }
  if (items.length === 0) throw new Error(TRAVEL_ERRORS.draftFailed)
  return { items: items.sort((a, b) => a.day - b.day), days: days.map(({ day }) => day) }
}

/** What the AI is told of how many to add, and how many are kept whatever it sends (Travel features 9, part 154). */
const howMany = (count: number | null) => ({
  line: count
    ? `Add exactly ${count} ${count === 1 ? "activity" : "activities"} a day, fewer only when the free time is too short for ${count === 1 ? "it" : "them"}.`
    : "Add 1 to 4 activities a day, fewer when the free time is short, with a meal at lunch or dinner time when that time is free.",
  most: count ?? PER_DAY_MAX,
})

/**
 * Fill this day (More Travel features part 6; Tyler: "Timed, in the gaps").
 * The AI is told what the day already holds, its free time in the day's own
 * hours, its Must do cards and where the night is spent, and answers
 * with timed sights and meals for the gaps only. Each idea is checked: one
 * outside a gap is dropped, one running past its gap is cut to fit, and none
 * overlap. Nothing is saved here; the same window as Draft a plan shows them.
 */
export async function fillTripDay(
  userId: string,
  input: { tripId: string; day: number; count: number | null },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<TripDraft> {
  const { trip, destination, live, days } = await tripToPlan(userId, input.tripId, database)
  const day = days[input.day - 1]
  if (!day) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  if (day.windows.length === 0) throw new Error(TRAVEL_ERRORS.fillNoFreeTime)
  const { line, most } = howMany(input.count)
  const saved = await savedForPlan(userId, trip, live, [input.day], database)
  const prompt = [
    `The trip is ${trip.days} days in ${destination}.`,
    `Plan ${dayName(trip, day.day)} only, and answer with that one day.`,
    ...describeDay(live, day),
    "Every activity needs a startTime and minutes that end inside one of those free times.",
    line,
    saved.line,
    await alreadyOnTrip(trip.id, database),
  ]
    .filter(Boolean)
    .join(" ")
  const answer = readAnswer(await ask(SYSTEM_PROMPT, prompt), answerSchema, TRAVEL_ERRORS.draftFailed)
  // One day was asked for, so a single day sent back is that day, whatever number the AI put on it.
  const asked = answer.days.find((planned) => planned.day === input.day) ?? (answer.days.length === 1 ? answer.days[0] : undefined)
  const items = await asItems(userId, input.day, fitIntoWindows(saved.use(readIdeas(asked?.activities ?? []), input.day), day.windows).slice(0, most), database)
  if (items.length === 0) throw new Error(TRAVEL_ERRORS.fillNothingFits)
  return { items, days: [input.day] }
}

/**
 * Fill every gap (Travel features 4, part 10; Tyler, 6 Nov 2026: "+ Add,
 * part-planned days"): Fill this day's rules for the days picked that already
 * have an activity, in one AI call. Empty days are left to Draft a plan. Each
 * day's ideas are checked against that day's own free time, the same as Fill
 * this day.
 */
export async function fillTripGaps(
  userId: string,
  input: { tripId: string; days: number[]; count: number | null },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<TripDraft> {
  const { trip, destination, live, days } = await tripToPlan(userId, input.tripId, database)
  const asked = pickedDays(days.filter((day) => day.planned), input.days, TRAVEL_ERRORS.fillNoGaps)
  const { line, most } = howMany(input.count)
  const saved = await savedForPlan(userId, trip, live, asked.map(({ day }) => day), database)
  const prompt = [
    `The trip is ${trip.days} days in ${destination}.`,
    `Plan these days only, and answer with each of them: ${asked.map((day) => day.day).join(", ")}.`,
    ...asked.map((day) => [`${dayName(trip, day.day)}:`, ...describeDay(live, day)].filter(Boolean).join(" ")),
    "Every activity needs a startTime and minutes that end inside its own day's free times.",
    line,
    "Never plan the same place on two days.",
    saved.line,
    await alreadyOnTrip(trip.id, database),
  ]
    .filter(Boolean)
    .join(" ")
  const answer = readAnswer(await ask(SYSTEM_PROMPT, prompt), answerSchema, TRAVEL_ERRORS.draftFailed)
  const items: DraftItem[] = []
  for (const { day, windows } of asked) {
    const ideas = saved.use(readIdeas(answer.days.find((each) => each.day === day)?.activities ?? []), day)
    items.push(...(await asItems(userId, day, fitIntoWindows(ideas, windows).slice(0, most), database)))
  }
  if (items.length === 0) throw new Error(TRAVEL_ERRORS.fillNothingFitsAnywhere)
  return { items, days: asked.map(({ day }) => day) }
}

export async function liveCards(tripId: string, database: CustomShellDb) {
  return database
    .select()
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, tripId), isNull(travelActivities.deletedAt)))
}

/** "Day 3, Wed 4 Nov", as the AI is told it. */
export function dayName(trip: { startDate: string | null }, day: number) {
  const date = dateOfDay(trip.startDate, day)
  return `Day ${day}${date ? `, ${formatDayDate(date)}` : ""}`
}

/** A card's name on one line, short enough to tell the AI. */
export const shortName = (title: string) => title.replace(/\s+/g, " ").slice(0, 80)

/** What the AI is told about one day for filling it: what it holds, where the night is, and its free time. */
function describeDay(live: Awaited<ReturnType<typeof liveCards>>, { day, cards, windows }: ReturnType<typeof daysToFill<(typeof live)[number]>>[number]) {
  const planned = cards.map((card) => {
    const when = card.startTime
      ? `at ${formatTime(card.startTime)}${card.durationMinutes ? ` for ${card.durationMinutes} minutes` : ""}`
      : card.dayPart
        ? `some time in the ${card.dayPart}`
        : "at no set time"
    return `${shortName(card.title)} ${when}${card.mustDo ? " (a must do: keep it)" : ""}`
  })
  const night = staysForDay(live.filter((card) => card.nights !== null), day).end
  return [
    planned.length ? `Day ${day} already has: ${planned.join("; ")}. Keep all of it as it is.` : "",
    planned.some((line) => line.endsWith("at no set time") || line.includes("some time in")) ?
      "Its cards with no set time still take part of the day, so leave room for them." : "",
    night ? `The night is spent at ${night.title}.` : "",
    `Add sights and meals only in the free time: ${windows.map(windowText).join(", ")}.`,
  ]
}

type Idea = ReturnType<typeof readIdeas>[number]

/** The activities of an answer that can be read. */
const readIdeas = (activities: unknown[]) =>
  activities
    .map((activity) => activitySchema.safeParse(activity))
    .flatMap((parsed) => (parsed.success ? [{ ...parsed.data, durationMinutes: parsed.data.minutes }] : []))

/** The ideas kept for a day, each with the person's own type for its kind, or the saved place's own. */
async function asItems(userId: string, day: number, ideas: readonly (Idea & { saved: SavedPlace | null })[], database: CustomShellDb): Promise<DraftItem[]> {
  const items: DraftItem[] = []
  for (const { title, kind, startTime, durationMinutes, saved } of ideas) {
    const typeId = saved ? saved.typeId : await builtinTypeId(userId, kind, database)
    items.push({ day, title, typeId, startTime, durationMinutes, savedPlaceId: saved?.id ?? null })
  }
  return items
}

/** Finds a drafted place on Google, near the trip's destination. Swapped out in tests. */
export type FindPlace = (name: string, destination: string) => Promise<PlaceDetails | null>

/** Saves a found place's Google photo into the media library, returning its address. Swapped out in tests. */
export type FetchPhoto = (photoName: string, title: string) => Promise<string | null>

/**
 * The first real place Google suggests for "name, destination", with its
 * details, one billed session each. A place found counts as one of the
 * person's Google lookups (Travel features 4, part 4); past the day's limit it
 * is made with its name alone, like one Google can't find.
 */
export function googlePlaceFor(spend: () => Promise<void>): FindPlace {
  return async (name, destination) => {
    const session = uuid()
    const [first] = await autocompletePlaces(`${name}, ${destination}`, session)
    return first ? placeDetails(first.placeId, session, spend) : null
  }
}

/** What a plan made: the new cards, how many Google found, and how many were left out as already on the trip. */
export type MadePlan = { created: string[]; placed: number; looked: boolean; repeated: number }

/**
 * Makes the ticked activities of a drafted plan, each after whatever its day
 * already holds, in the order given. With Google set up, each is looked up
 * near the destination and given its place, opening hours, website, phone and
 * its Google photo as the picture (More Travel features part 2); one Google
 * can't find is made with its name alone. One of his saved places is copied
 * whole instead, with no lookup.
 */
export async function createDraftActivities(
  userId: string,
  input: { tripId: string; items: PlannedItem[] },
  {
    database = db,
    findPlace = googleEnabled() ? googlePlaceFor(() => spendGoogleLookup(userId, database)) : null,
    fetchPhoto = googleEnabled() ? (photoName, title) => savedGooglePhoto(userId, photoName, title, database) : null,
  }: { database?: CustomShellDb; findPlace?: FindPlace | null; fetchPhoto?: FetchPhoto | null } = {}
): Promise<MadePlan> {
  const trip = await requireTrip(userId, input.tripId, database)
  for (const item of input.items) {
    if (item.day !== null && (item.day < 1 || item.day > trip.days)) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
    await checkTypeId(userId, item.typeId, database)
  }
  const live = await database
    .select({ day: travelActivities.day, title: travelActivities.title, place: travelActivities.place, ...activityCity })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt)))
  if (live.length + input.items.length > MAX_ACTIVITIES) throw new Error(TRAVEL_ERRORS.tooManyActivities)

  // His own only. One deleted since the plan was drafted is made like any other.
  const savedIds = input.items.flatMap((item) => item.savedPlaceId ?? [])
  const savedById = new Map((savedIds.length ? await listSavedPlaces(userId, database) : []).map((place) => [place.id, place]))
  const savedOf = (item: PlannedItem) => savedById.get(item.savedPlaceId ?? "") ?? null

  // Google first, so a slow answer never holds a transaction open.
  const destination = trip.destination?.trim() ?? ""
  const found: (PlaceDetails | null)[] = input.items.map(() => null)
  const photos: (string | null)[] = input.items.map(() => null)
  // A place already on the trip, or twice in the plan, is left out (More Travel features part 3: "Skip it, say
  // where"), checked before its photo is fetched. The AI is told what is on the trip; this catches what it missed.
  const taken: PlaceLike[] = [...live, ...(await repeatPlaces(trip.id, database))]
  const repeated = input.items.map(() => false)
  const claim = (index: number) => {
    const place = found[index]?.place ?? null
    const card = savedOf(input.items[index]) ?? { title: input.items[index].title, place, ...cityFields(place, found[index]?.city) }
    if (findSamePlace(card, taken)) repeated[index] = true
    else taken.push(card)
  }
  if (findPlace && destination) {
    const queue = input.items.map((item, index) => ({ item, index }))
    const work = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        // A place Google can't find, or a Google that doesn't answer, leaves the card with its name.
        const details = savedOf(next.item) ? null : await findPlace(next.item.title, destination).catch(() => null)
        found[next.index] = details
        claim(next.index)
        if (!repeated[next.index] && details?.photoName && fetchPhoto) {
          photos[next.index] = await fetchPhoto(details.photoName, next.item.title).catch(() => null)
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, work))
  }

  // With no Google lookups, names alone are compared.
  if (!(findPlace && destination)) input.items.forEach((_, index) => claim(index))

  // Ideas is the null day, so a suggested place goes after the ideas already there.
  const nextPosition = new Map<number | null, number>()
  for (const row of live) nextPosition.set(row.day, (nextPosition.get(row.day) ?? 0) + 1)
  const at = now()
  const rows = input.items.flatMap((item, index) => {
    if (repeated[index]) return []
    const position = nextPosition.get(item.day) ?? 0
    nextPosition.set(item.day, position + 1)
    const details = found[index]
    const saved = savedOf(item)
    if (saved) return copiedCard(trip, item, position, saved)
    return {
      ...blankActivity(trip.id, at),
      id: uuid(),
      day: item.day,
      position,
      title: item.title,
      typeId: item.typeId,
      startTime: item.startTime,
      durationMinutes: item.durationMinutes,
      ...(details
        ? {
            place: details.place,
            ...cityFields(details.place, details.city),
            openingHours: details.openingHours,
            website: details.website,
            phone: details.phone,
          }
        : {}),
      ...(photos[index] ? { photoUrl: photos[index] } : {}),
    }
  })
  if (rows.length) await database.insert(travelActivities).values(rows)
  return {
    created: rows.map((row) => row.id),
    placed: found.filter((details, index) => details && !repeated[index]).length,
    looked: Boolean(findPlace && destination),
    repeated: repeated.filter(Boolean).length,
  }
}

/** The most places one Suggest Ideas brings back. */
export const IDEAS_MAX = 10

/** A place the AI suggests for the trip's Ideas, with why it's worth a visit. */
export type IdeaItem = { title: string; typeId: string | null; reason: string }

const ideaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(KINDS).catch("other"),
  reason: z.string().trim().max(200).catch(""),
})
const ideasAnswerSchema = z.object({ ideas: z.array(z.unknown()) })

/** The places an answer suggests. Throws when there are none to read. */
export function readIdeasAnswer(text: string) {
  const ideas = readAnswer(text, ideasAnswerSchema, TRAVEL_ERRORS.ideasFailed)
    .ideas.map((idea) => ideaSchema.safeParse(idea))
    .flatMap((each) => (each.success ? [each.data] : []))
  if (!ideas.length) throw new Error(TRAVEL_ERRORS.ideasFailed)
  return ideas
}

const IDEAS_PROMPT = [
  "You suggest places for a trip, as a well-travelled local friend would.",
  "Answer with one JSON object and nothing else. No code fence, no words before or after.",
  'The shape is {"ideas":[{"title":"...","kind":"sight","reason":"..."}]}.',
  '"title" is the place\'s own name as Google Maps knows it, such as "Fushimi Inari Taisha" or "Nishiki Market".',
  '"kind" is one of "sight", "food", "cafe", "transport", "other"; "food" is somewhere for a meal, and "cafe" a cafe or a coffee shop.',
  '"reason" is one short sentence on why it is worth going, under 20 words.',
  "Mix sights and places to eat, spread across the destination, and only name places that exist and are open to visitors.",
].join(" ")

/**
 * Suggest Ideas (Travel features 3, part 9; Tyler, 5 Nov 2026: "+ Add,
 * checked first"): AI names 10 places in the trip's destination for its
 * Ideas column, never one already on the trip. Nothing is saved here; the
 * window shows them ticked to check, and only what stays ticked goes into
 * Ideas, never onto a day.
 */
export async function suggestTripIdeas(
  userId: string,
  input: { tripId: string },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<{ items: IdeaItem[] }> {
  const trip = await requireTrip(userId, input.tripId, database)
  const destination = trip.destination?.trim()
  if (!destination) throw new Error(TRAVEL_ERRORS.draftNeedsDestination)
  const live = await database
    .select({ title: travelActivities.title, place: travelActivities.place, ...activityCity })
    .from(travelActivities)
    .where(and(eq(travelActivities.tripId, trip.id), isNull(travelActivities.deletedAt)))
  const prompt = [
    `The trip is ${trip.days} days in ${destination}.`,
    `Suggest ${IDEAS_MAX} places to visit there.`,
    await alreadyOnTrip(trip.id, database),
  ]
    .filter(Boolean)
    .join(" ")
  const ideas = readIdeasAnswer(await ask(IDEAS_PROMPT, prompt))

  // The AI is told what's on the trip; this catches what it missed, and any it named twice.
  const taken: PlaceLike[] = [...live, ...(await repeatPlaces(trip.id, database))]
  const items: IdeaItem[] = []
  for (const idea of ideas) {
    const card = { title: idea.title, place: null, ...NO_CITY }
    if (findSamePlace(card, taken)) continue
    taken.push(card)
    items.push({ title: idea.title, typeId: await builtinTypeId(userId, idea.kind, database), reason: idea.reason })
    if (items.length === IDEAS_MAX) break
  }
  if (!items.length) throw new Error(TRAVEL_ERRORS.ideasNoneNew)
  return { items }
}
