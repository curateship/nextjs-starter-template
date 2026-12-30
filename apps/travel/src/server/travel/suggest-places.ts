import { cityFields, type City } from "@/lib/travel/city"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { SUGGESTED_MAX } from "@/lib/travel/fill-day"
import { findSamePlace, type PlaceLike } from "@/lib/travel/same-place"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requireTrip } from "@/server/travel/access"
import type { AskAi } from "@/server/travel/ai"
import { heldPlaces } from "@/server/travel/held-places"
import { MAX_SAVED_PLACES } from "@/server/travel/saved-places"
import { travelSavedPlaces } from "@/server/travel/schema"
import { draftAi, liveCards, readIdeasAnswer, repeatPlaces, shortName } from "@/server/travel/trip-draft"
import { checkTypeId, listTypes } from "@/server/travel/types"
import { loadYourPlaces } from "@/server/travel/your-places"

/** The most names the AI is told to leave out. The code leaves out the rest. */
const TOLD_MAX = 100

export type SuggestedPlace = { title: string; reason: string }

const PROMPT = [
  "You suggest places for a trip, as a well-travelled local friend would.",
  "Answer with one JSON object and nothing else. No code fence, no words before or after.",
  'The shape is {"ideas":[{"title":"...","reason":"..."}]}.',
  '"title" is the place\'s own name as Google Maps knows it, such as "Fushimi Inari Taisha" or "Nishiki Market".',
  '"reason" is one short sentence on why it is worth going, under 20 words.',
  "Only name places that exist, are open to visitors, and are of the kind and in the city asked for.",
].join(" ")

/**
 * Suggest more with AI, from a list's ⋮ on the trip page (Travel features 11,
 * part 38): up to five places of one type in one city. One he already has,
 * saved, on this trip or visited on another, is never offered, whatever the AI
 * was told. Nothing is saved here. With no city the trip's destination is asked about.
 */
export async function suggestPlaces(
  userId: string,
  input: { tripId: string; typeId: string; city: City | null },
  { database = db, ask = draftAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
): Promise<{ items: SuggestedPlace[] }> {
  const trip = await requireTrip(userId, input.tripId, database)
  await checkTypeId(userId, input.typeId, database)
  const where = input.city?.name ?? trip.destination?.trim()
  if (!where) throw new Error(TRAVEL_ERRORS.draftNeedsDestination)
  const [types, live, repeats, yours] = await Promise.all([
    listTypes(userId, database),
    liveCards(trip.id, database),
    repeatPlaces(trip.id, database),
    loadYourPlaces(userId, trip.id, database),
  ])
  const type = types.find((each) => each.id === input.typeId)!
  const here = (title: string): PlaceLike => ({ title, place: null, ...cityFields(null, input.city) })
  const taken: PlaceLike[] = [...live, ...repeats, ...yours.saved, ...yours.past]
  const inList = [...live, ...yours.saved, ...yours.past].filter((card) => card.typeId === type.id)
  const names = [...new Set(inList.map((card) => shortName(card.place?.name || card.title)))].slice(0, TOLD_MAX)
  const kind = type.builtin === "other" ? "places worth going to that are no sight, restaurant, cafe or hotel" : `places of the kind "${shortName(type.name)}"`
  const prompt = [
    `Suggest ${SUGGESTED_MAX} ${kind} in ${where}${input.city?.country ? ` (country ${input.city.country})` : ""}.`,
    names.length ? `They already have these, so never name one of them: ${names.join("; ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ")
  const items: SuggestedPlace[] = []
  for (const { title, reason } of readIdeasAnswer(await ask(PROMPT, prompt))) {
    const card = here(title)
    if (findSamePlace(card, taken)) continue
    taken.push(card)
    items.push({ title, reason })
    if (items.length === SUGGESTED_MAX) break
  }
  if (!items.length) throw new Error(TRAVEL_ERRORS.suggestedNoneNew)
  return { items }
}

/** Saves the ticked ones to Places with the list's type and the city, all of them or none. One saved since is left as it is. */
export async function saveSuggestedPlaces(
  userId: string,
  input: { typeId: string; city: City | null; titles: string[] },
  database: CustomShellDb = db
) {
  await checkTypeId(userId, input.typeId, database)
  const held: PlaceLike[] = await heldPlaces(userId, database)
  const city = cityFields(null, input.city)
  const fresh = input.titles.filter((title) => {
    const card = { title, place: null, ...city }
    if (findSamePlace(card, held)) return false
    held.push(card)
    return true
  })
  if (fresh.length && held.length > MAX_SAVED_PLACES) throw new Error(TRAVEL_ERRORS.tooManySavedPlaces)
  const at = now()
  const rows = fresh.map((title) => ({
    id: uuid(), ownerUserId: userId, title, typeId: input.typeId, place: null, ...city, website: null, menuUrl: null, phone: null,
    notes: "", photoUrl: null, photoCredit: null, createdAt: at,
  }))
  if (rows.length) await database.insert(travelSavedPlaces).values(rows)
  return { ids: rows.map((row) => row.id) }
}
