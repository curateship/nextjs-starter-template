import { eq } from "drizzle-orm"
import { z } from "zod"

import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { cityOf } from "@/lib/travel/city"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { Place } from "@/lib/travel/rules"
import { readNotes, storedNotes } from "@/lib/travel/notes"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { requireActivity } from "@/server/travel/access"
import { meteredAi, type AskAi } from "@/server/travel/ai"
import { requireRepeat, updateRepeat } from "@/server/travel/repeats"
import { requireSavedPlace } from "@/server/travel/saved-places"
import { travelActivities, travelActivityTypes, travelSavedPlaces } from "@/server/travel/schema"

/**
 * Tips for a place, by AI (More Travel features part 5; Tyler: "Into the
 * card's notes"). Add tips under the notes, and on a card's right-click, asks for three to five short
 * tips, such as the best time to go or what to order, and adds them after
 * what the notes already hold, under a "Tips" heading, as a list the person
 * can change like any other note. Pressing it again adds a second list; it
 * never rewrites what is there.
 */

const MAX_ANSWER_TOKENS = 700
/** The longest notes an ordinary save takes (`updateActivitySchema` in `src/lib/travel/schemas.ts`). */
const NOTES_MAX = 100_000
const TIP_MAX = 240

/** The shell's metered AI, set for writing tips. */
export function tipsAi(userId: string): AskAi {
  return meteredAi(userId, { feature: "travel-place-tips", maxTokens: MAX_ANSWER_TOKENS, failed: TRAVEL_ERRORS.tipsFailed })
}

const SYSTEM_PROMPT = [
  "You give a traveller short, practical tips for one place, as a well-travelled local friend would.",
  "Answer with one JSON object and nothing else. No code fence, no words before or after.",
  'The shape is {"tips":["...","..."]}, with 3 to 5 tips, each one sentence of at most 30 words.',
  "Cover what helps on the day: the best time to go, what to see or order, tickets or queues, what to wear, and how long to allow.",
  "Only say what is true of this place. Never invent prices, opening hours or phone numbers.",
].join(" ")

const answerSchema = z.object({ tips: z.array(z.unknown()) })

/** The tips in an answer: 3 to 5 non-empty sentences, each cut to 240 characters. Too few is a failed answer. */
export function readTips(text: string) {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start === -1 || end <= start) throw new Error(TRAVEL_ERRORS.tipsFailed)
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    throw new Error(TRAVEL_ERRORS.tipsFailed)
  }
  const answer = answerSchema.safeParse(parsed)
  if (!answer.success) throw new Error(TRAVEL_ERRORS.tipsFailed)
  const tips = answer.data.tips
    .flatMap((tip) => (typeof tip === "string" && tip.trim() ? [tip.trim().replace(/\s+/g, " ").slice(0, TIP_MAX)] : []))
    .slice(0, 5)
  if (tips.length < 3) throw new Error(TRAVEL_ERRORS.tipsFailed)
  return tips
}

/** The notes with a "Tips" heading and the tips as a list after what they already hold. */
export function notesWithTips(stored: string, tips: string[]) {
  const doc = readNotes(stored)
  const paragraph = (text: string): WrittenPageNode => ({ type: "paragraph", content: [{ type: "text", text }] })
  const added: WrittenPageNode[] = [
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Tips" }] },
    { type: "bulletList", content: tips.map((tip) => ({ type: "listItem", content: [paragraph(tip)] })) },
  ]
  return storedNotes(JSON.stringify({ ...doc, content: [...(doc.content ?? []), ...added] }))
}

/** Asks for the tips, for an activity and a saved place alike. */
async function askForTips(ask: AskAi, about: { title: string; place: Place | null; typeId: string | null; where: string | null }, database: CustomShellDb) {
  const [type] = about.typeId
    ? await database.select({ name: travelActivityTypes.name }).from(travelActivityTypes).where(eq(travelActivityTypes.id, about.typeId)).limit(1)
    : []
  const prompt = [
    `The place is ${about.place?.name || about.title}.`,
    about.place?.address ? `Its address is ${about.place.address}.` : "",
    type ? `It is a ${type.name.toLowerCase()}.` : "",
    about.where ?? "",
  ]
    .filter(Boolean)
    .join(" ")
  return readTips(await ask(SYSTEM_PROMPT, prompt))
}

/** The notes with the tips after them, never past the length an ordinary save allows, or they could no longer be edited. */
function withRoom(stored: string, tips: string[]) {
  const notes = notesWithTips(stored, tips)
  if (notes.length > NOTES_MAX) throw new Error(TRAVEL_ERRORS.tipsNotesFull)
  return notes
}

/**
 * Tips on a saved place, before it is on any trip (Travel features 11, part
 * 39). They come along when it is added to one. Answers with the notes as saved.
 */
export async function addSavedPlaceTips(
  userId: string,
  input: { savedPlaceId: string },
  { database = db, ask = tipsAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
) {
  const saved = await requireSavedPlace(userId, input.savedPlaceId, database)
  const city = cityOf(saved)
  const tips = await askForTips(ask, { ...saved, where: city ? `It is in ${city.name}.` : null }, database)
  // Read again after the AI's wait, so words saved meanwhile are kept.
  const notes = withRoom((await requireSavedPlace(userId, saved.id, database)).notes, tips)
  await database.update(travelSavedPlaces).set({ notes }).where(eq(travelSavedPlaces.id, saved.id))
  return { notes }
}

export async function addPlaceTips(
  userId: string,
  input: { activityId: string },
  { database = db, ask = tipsAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
) {
  const { activity, trip } = await requireActivity(userId, input.activityId, database)
  const tips = await askForTips(ask, { ...activity, where: trip.destination ? `The trip is to ${trip.destination}.` : null }, database)
  // The notes as they are now, read again after the AI's wait, so words saved meanwhile are kept.
  const [latest] = await database
    .select({ notes: travelActivities.notes })
    .from(travelActivities)
    .where(eq(travelActivities.id, activity.id))
    .limit(1)
  const notes = withRoom(latest?.notes ?? activity.notes, tips)
  await database
    .update(travelActivities)
    .set({ notes, updatedAt: now() })
    .where(eq(travelActivities.id, activity.id))
  return { tips: tips.length }
}

/** Tips on a repeat, in the notes it has on every day (Travel trips 4, part 17). */
export async function addRepeatPlaceTips(
  userId: string,
  input: { repeatId: string },
  { database = db, ask = tipsAi(userId) }: { database?: CustomShellDb; ask?: AskAi } = {}
) {
  const { repeat, trip } = await requireRepeat(userId, input.repeatId, database)
  const tips = await askForTips(ask, { ...repeat, where: trip.destination ? `The trip is to ${trip.destination}.` : null }, database)
  // Read again after the AI's wait, so words saved meanwhile are kept.
  const notes = withRoom((await requireRepeat(userId, repeat.id, database)).repeat.notes, tips)
  await updateRepeat(userId, { repeatId: repeat.id, fromDay: null, patch: { notes } }, database)
}
