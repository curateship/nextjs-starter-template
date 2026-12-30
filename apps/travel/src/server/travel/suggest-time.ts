import { z } from "zod"

import { staysForDay } from "@/lib/travel/best-order"
import { formatTime, minutesOf } from "@/lib/travel/board"
import { NO_CITY } from "@/lib/travel/city"
import { timeOfMinutes } from "@/lib/travel/day-hours"
import { takenOn, type Taken } from "@/lib/travel/day-plan"
import { hoursOfTrip, roomFrom } from "@/lib/travel/day-times"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { windowText } from "@/lib/travel/fill-day"
import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import { db, type CustomShellDb } from "@/server/db"
import type { AskAi } from "@/server/travel/ai"
import { alreadyOnTrip, dayName, draftAi, KINDS, readAnswer, repeatPlaces, shortName, tripToPlan, type DraftItem } from "@/server/travel/trip-draft"
import { builtinTypeId } from "@/server/travel/types"

/** How many ideas show. The AI is asked for a few more, for the ones already on the trip. */
const SHOWN = 3
const ASKED = 6

/** An activity to add at a time, with why it's worth going. */
export type TimeIdea = DraftItem & { reason: string }

const ideaSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: z.enum(KINDS).catch("other"),
  minutes: z.number().int().min(15).max(600).catch(60),
  reason: z.string().trim().max(200).catch(""),
})
const answerSchema = z.object({ ideas: z.array(z.unknown()) })

const SYSTEM_PROMPT = [
  "You suggest what to do at one time of a trip, as a well-travelled local friend would.",
  "Answer with one JSON object and nothing else. No code fence, no words before or after.",
  'The shape is {"ideas":[{"title":"...","kind":"sight","minutes":60,"reason":"..."}]}.',
  '"title" is the place\'s own name as Google Maps knows it, such as "Fushimi Inari Taisha" or "Nishiki Market".',
  '"kind" is one of "sight", "food" (somewhere for a meal), "cafe" (a cafe or a coffee shop), "transport", "other", and "minutes" how long to spend there.',
  '"reason" is one short sentence on why it suits that time, under 20 words.',
  "Only name places that exist, are open to visitors, and are open at that time.",
].join(" ")

/**
 * Suggest something (Travel features 9, part 152), from a time's right-click
 * on the Board: three ideas that fit what is free from that time on, near what
 * is on either side of it. `wish` is what to look for, such as "coffee"
 * (part 153). Nothing is saved here; the one picked is made as a drafted
 * activity is. A place already on the trip is left out by the code, whatever
 * the AI was told, and an idea too long for the free time is cut to it.
 */
export async function suggestForTime(
  userId: string,
  input: { tripId: string; day: number; startTime: string; wish: string },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<{ items: TimeIdea[] }> {
  const { trip, destination, live, repeats } = await tripToPlan(userId, input.tripId, database)
  const { day } = input
  if (day > trip.days) throw new Error(TRAVEL_ERRORS.dayOutOfRange)
  const taken = takenOn(day, live, repeats)
  const room = roomFrom(minutesOf(input.startTime), taken, hoursOfTrip(trip).on(day))
  if (!room) throw new Error(TRAVEL_ERRORS.timeTaken)

  const places = new Map([...live, ...repeats.on(day)].map((card) => [card.id, card.place]))
  const named = (beside: Taken) => {
    const place = places.get(beside.id)
    return `${shortName(beside.title)}${place?.address ? ` (${shortName(place.address)})` : ""}`
  }
  const before = taken.filter((other) => other.end <= room.start).at(-1)
  const after = taken.find((other) => other.start >= room.end)
  const night = staysForDay(live.filter((card) => card.nights !== null), day)
  const stay = night.start ?? night.end
  const wish = input.wish.replace(/\s+/g, " ").trim()
  const prompt = [
    `The trip is ${trip.days} days in ${destination}.`,
    `Suggest ${ASKED} things for ${dayName(trip, day)}, starting at ${formatTime(timeOfMinutes(room.start))}. The free time is ${windowText(room)}, ${room.end - room.start} minutes, so none may take longer.`,
    before ? `Just before it is ${named(before)}.` : "",
    after ? `Next is ${named(after)} at ${formatTime(timeOfMinutes(after.start))}.` : "",
    before || after ? "Stay close to them, with time to get between." : stay ? `They stay at ${shortName(stay.title)}, so stay close to it.` : "",
    wish ? `What they feel like: "${wish}". Every idea must suit that.` : "",
    await alreadyOnTrip(trip.id, database),
  ]
    .filter(Boolean)
    .join(" ")
  const answer = readAnswer(await ask(SYSTEM_PROMPT, prompt), answerSchema, TRAVEL_ERRORS.ideasFailed)
  const ideas = answer.ideas.map((idea) => ideaSchema.safeParse(idea)).flatMap((each) => (each.success ? [each.data] : []))
  if (!ideas.length) throw new Error(TRAVEL_ERRORS.ideasFailed)

  const known: PlaceLike[] = [...live, ...(await repeatPlaces(trip.id, database))]
  const items: TimeIdea[] = []
  for (const { title, kind, minutes, reason } of ideas) {
    const place = { title, place: null, ...NO_CITY }
    if (findSamePlace(place, known)) continue
    known.push(place)
    items.push({
      day,
      title,
      typeId: await builtinTypeId(userId, kind, database),
      startTime: timeOfMinutes(room.start),
      durationMinutes: Math.min(minutes, room.end - room.start),
      reason,
    })
    if (items.length === SHOWN) break
  }
  if (!items.length) throw new Error(TRAVEL_ERRORS.ideasNoneNew)
  return { items }
}
