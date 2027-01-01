import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm"

import { DATING_APPS } from "@/lib/dating/options"
import { isZone } from "@/lib/dating/their-zone"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueWalk } from "@/server/tinder/jobs"
import { dateMatches, dateMessages, type MatchFact } from "@/server/tinder/schema"
import { draftBack, draftToBringBack, NO_DRAFT } from "@/server/tinder/store"

import { newestMessages } from "./dashboard"
import { deleteUnusedPictures } from "./forget-photos"
import { memberIsOwner, type DatingMember } from "./members"
import { ownMatch } from "./owned"
import { dateAccounts } from "./schema"

/**
 * What the member does to one chat from the dashboard, outside sending:
 * the facts and jokes they keep, the note to the AI, taking the chat over, "Not
 * over", their time zone, the date's time and place, and clearing dead matches.
 * Moving it to a chat app is `moves.ts`.
 * Every function proves the chat is the member's on this site before it does
 * anything (`owned.ts`); the server functions in `src/lib/api/dating/chats.ts`
 * add the sign-in.
 */

const SAMPLE_WORDS = "This is a sample, so nothing was sent to a phone."

/** A match is dead after this long with no message from either side. Tyler's choice, 18 Oct 2026. */
export const DEAD_AFTER_MS = 30 * 86_400_000

/** Adds a fact, or changes one. Either way it is the member's now, and the AI never overwrites it. */
export async function saveFact(
  member: DatingMember,
  matchId: string,
  factId: string | null,
  text: string,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const words = text.trim().replace(/\s+/g, " ")
  if (!words) throw new Error("Write the fact first, or delete it.")
  if (words.length > 200) throw new Error("Keep a fact under 200 characters.")
  const match = await ownMatch(member, matchId, db)
  let facts: MatchFact[]
  if (factId) {
    if (!match.facts.some((fact) => fact.id === factId && !fact.deleted)) throw new Error("That fact is gone.")
    facts = match.facts.map((fact) => (fact.id === factId ? { ...fact, text: words, edited: true } : fact))
  } else {
    if (match.facts.filter((fact) => !fact.deleted).length >= 40) throw new Error("A chat keeps 40 facts at most. Delete one first.")
    facts = [...match.facts, { id: uuid(), text: words, edited: true }]
  }
  await db.update(dateMatches).set({ facts, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Deletes a fact. It is kept hidden, so the AI does not read it back off the chat. */
export async function deleteFact(member: DatingMember, matchId: string, factId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.facts.some((fact) => fact.id === factId)) throw new Error("That fact is gone.")
  const facts = match.facts.map((fact) => (fact.id === factId ? { ...fact, deleted: true } : fact))
  await db.update(dateMatches).set({ facts, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Undo on a deleted fact: the same words come back, and the AI reads them again. */
export async function restoreFact(member: DatingMember, matchId: string, factId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.facts.some((fact) => fact.id === factId)) throw new Error("That fact is gone.")
  if (match.facts.filter((fact) => !fact.deleted && fact.id !== factId).length >= 40) throw new Error("A chat keeps 40 facts at most. Delete one first.")
  const facts = match.facts.map((fact) => (fact.id === factId ? { id: fact.id, text: fact.text, edited: fact.edited } : fact))
  await db.update(dateMatches).set({ facts, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Changes a joke the two share, or deletes it with empty words (part 36 of "features/12"). A deleted one is kept hidden, so the AI does not read it back off the chat. */
export async function saveJoke(member: DatingMember, matchId: string, jokeId: string, text: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const words = text.trim().replace(/\s+/g, " ")
  if (words.length > 200) throw new Error("Keep a joke under 200 characters.")
  const match = await ownMatch(member, matchId, db)
  if (!match.jokes.some((joke) => joke.id === jokeId && !joke.deleted)) throw new Error("That joke is gone.")
  const jokes = match.jokes.map((joke) => (joke.id === jokeId ? (words ? { ...joke, text: words } : { ...joke, deleted: true }) : joke))
  await db.update(dateMatches).set({ jokes, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Undo on a deleted joke: the same words come back, and the AI may bring it up again. */
export async function restoreJoke(member: DatingMember, matchId: string, jokeId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.jokes.some((joke) => joke.id === jokeId)) throw new Error("That joke is gone.")
  const jokes = match.jokes.map((joke) => (joke.id === jokeId ? { ...joke, deleted: false } : joke))
  await db.update(dateMatches).set({ jokes, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Their time zone, picked by the member over what the chat, the card and the number say (part 26). Empty goes back to those. */
export async function setTheirZone(member: DatingMember, matchId: string, zone: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (zone && !isZone(zone)) throw new Error("That is not a time zone.")
  const match = await ownMatch(member, matchId, db)
  await db.update(dateMatches).set({ zonePicked: zone, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/**
 * × on a photo of the chat (part 60): it is deleted for good, unless their
 * card shows the same one. The message stays, and the empty id says it was
 * deleted, so the phone does not open it again.
 */
export async function deleteChatPhoto(member: DatingMember, matchId: string, messageId: string, db: CustomShellDb = defaultDb): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  const mine = and(eq(dateMessages.id, messageId), eq(dateMessages.matchId, match.id))
  const [message] = await db.select({ photoId: dateMessages.photoId }).from(dateMessages).where(mine).limit(1)
  if (!message?.photoId) throw new Error("That photo is gone.")
  await db.update(dateMessages).set({ photoId: "" }).where(mine)
  await deleteUnusedPictures([message.photoId], db)
}

/** The member's note to the AI about this chat only. Empty clears it. */
export async function saveNote(member: DatingMember, matchId: string, note: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const words = note.trim()
  if (words.length > 1_000) throw new Error("Keep the note under 1,000 characters.")
  const match = await ownMatch(member, matchId, db)
  await db.update(dateMatches).set({ memberNote: words, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/**
 * "AI drafts here", on by default. Off, the AI writes nothing in this chat and
 * a waiting draft is cleared, with its send time, so automate cannot send it.
 */
export async function setAiDrafts(member: DatingMember, matchId: string, on: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  await db
    .update(dateMatches)
    .set({ aiOff: !on, ...(on ? {} : NO_DRAFT), updatedAt: now })
    .where(eq(dateMatches.id, match.id))
}

/**
 * Dismiss on the AI's draft: the draft and its two choices go, so automate
 * cannot send them, and the background pass writes no new one for the same
 * message. Draft on the dashboard still writes one at once, and a newer
 * message from them moves the chat on.
 */
export async function dismissDraft(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  const [newest] = await newestMessages([match.id], db)
  await db
    .update(dateMatches)
    .set({ ...NO_DRAFT, draftBefore: draftToBringBack(match, newest?.id ?? null), draftDismissedFor: newest?.id ?? "opener", updatedAt: now })
    .where(eq(dateMatches.id, match.id))
}

/**
 * Undo after Dismiss, Draft or a tone (part 22 of "features/11"): the last
 * draft comes back with its other choices, unless a newer message moved the
 * chat on. It never sends itself, even with automate on: it waits for the
 * member's Send (`draftWaits`).
 */
export async function restoreDraft(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  const [newest] = await newestMessages([match.id], db)
  const before = match.draftBefore
  if (!before || (match.unmatchedAt && !before.chatId) || before.newestId !== (newest?.id ?? null)) throw new Error("The chat has moved on, so that draft can't come back.")
  const draft = await draftBack(before, db, now)
  if (!draft) throw new Error("The chat that draft was for is gone, so it can't come back.")
  await db.update(dateMatches).set({ ...draft, draftBefore: null, draftDismissedFor: null, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/**
 * Over, picked as the lead's Status (part 61 of "Polish/01"): the member is
 * done here. Nothing reaches the app, the waiting draft goes and the AI
 * writes nothing more, until Not over.
 */
export async function markOver(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.endedAt) return
  // One being written just now goes too, as it does when the date's time moves.
  await db.update(dateMatches).set({ ...NO_DRAFT, aiStartedAt: null, endedAt: now, endedLine: "", endedBy: "member", updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** "Not over": the AI read the chat as over and the member disagrees, or they marked it so themselves. It drafts here again from the next pass. */
export async function setNotOver(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  await db.update(dateMatches).set({ endedAt: null, endedLine: "", endedBy: null, aiError: "", updatedAt: now }).where(eq(dateMatches.id, match.id))
}

export type DatePlan = { dateAt: Date | null; place: string; /** Left out, the link is made from the place. */ map?: string }

/** The place and the map link as they are kept, or an error that says what is wrong with the plan. */
export function checkedPlan(plan: DatePlan): { place: string; map: string } {
  const place = plan.place.trim()
  if (place.length > 300) throw new Error("Keep the place under 300 characters.")
  const map = plan.map?.trim() ?? ""
  if (map && !/^https:\/\/\S+$/.test(map)) throw new Error("A map link starts with https://.")
  if (map.length > 1_000) throw new Error("Keep the map link under 1,000 characters.")
  if (plan.dateAt && Number.isNaN(plan.dateAt.getTime())) throw new Error("That time is not a real date.")
  return { place, map }
}

/**
 * The date's time and place, typed by the member, and the place's map link.
 * The AI never sets these. Only a chat where they said yes can hold one. A
 * cleared time takes the place with it. A new time answers "Wants another
 * day" (part 46 of "features/12").
 */
export async function setDatePlan(
  member: DatingMember,
  matchId: string,
  plan: DatePlan,
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (!match.dateAcceptedAt || match.dateOutcome) throw new Error(`${match.theirName} has not said yes to a date yet, so there is nothing to put in the calendar.`)
  const { place, map } = checkedPlan(plan)
  // A confirming draft names the old time and place, so it goes and the AI writes it again for the new ones.
  const newTime = match.dateAt?.getTime() !== plan.dateAt?.getTime()
  const moved = newTime || match.datePlace !== (plan.dateAt ? place : "") || match.dateMap !== (plan.dateAt ? map : "")
  const rewrite = moved && (match.draftKind === "confirm" || match.draftKind === "warm") && match.draft !== ""
  await db
    .update(dateMatches)
    .set({
      dateAt: plan.dateAt,
      datePlace: plan.dateAt ? place : "",
      dateMap: plan.dateAt ? map : "",
      // The rounds stay counted: two belong to one yes, however often the time moves (part 3 of "features/14").
      ...(newTime ? { otherDayAt: null, otherDayLine: "", otherDayOfferedAt: null, warmDay: "" } : {}),
      datePick: null,
      ...(moved && match.draftBefore?.kind === "confirm" ? { draftBefore: null } : {}),
      // One being written just now is for the old time as well.
      ...(moved ? { aiStartedAt: null } : {}),
      ...(rewrite ? { ...NO_DRAFT, confirmDay: "" } : {}),
      updatedAt: now,
    })
    .where(eq(dateMatches.id, match.id))
}

/** `lastAt` is the newest message, or with `noMessages` the day they matched. */
export type DeadMatch = { id: string; theirName: string; lastAt: Date; noMessages: boolean }

/**
 * Matches with no message from either side in 30 days, oldest first: still
 * matched on a dating app, not marked over, not moved, no date behind it, not
 * a sample. A match nobody ever wrote to counts from when it matched.
 */
export async function deadMatches(member: DatingMember, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<DeadMatch[]> {
  const before = new Date(now.getTime() - DEAD_AFTER_MS)
  const rows = await db
    .select({ id: dateMatches.id, theirName: dateMatches.theirName, lastMessageAt: dateMatches.lastMessageAt, matchedAt: dateMatches.matchedAt })
    .from(dateMatches)
    // The unmatch is the dating app's own, so a lead with none is left out.
    .innerJoin(dateAccounts, and(eq(dateAccounts.id, dateMatches.accountId), inArray(dateAccounts.app, [...DATING_APPS])))
    .where(
      and(
        memberIsOwner(dateMatches, member),
        eq(dateMatches.sample, false),
        sql`not exists (select 1 from "date_chats" where "date_chats"."match_id" = ${dateMatches.id} and "date_chats"."left_at" is null)`,
        isNull(dateMatches.unmatchedAt),
        isNull(dateMatches.endedAt),
        isNull(dateMatches.movedToTextAt),
        or(isNull(dateMatches.dateOutcome), eq(dateMatches.dateOutcome, "missed")),
        isNotNull(dateMatches.phoneId),
        or(lt(dateMatches.lastMessageAt, before), and(isNull(dateMatches.lastMessageAt), lt(dateMatches.matchedAt, before)))
      )
    )
  return rows
    .map((row) => ({ id: row.id, theirName: row.theirName, lastAt: row.lastMessageAt ?? row.matchedAt, noMessages: row.lastMessageAt === null }))
    .sort((a, b) => a.lastAt.getTime() - b.lastAt.getTime())
}

/**
 * Clear dead matches: one unmatch on the phone for each one still dead, after
 * the dashboard's confirm listed them by name, whichever app each is on. A
 * phone runs them one at a time. A match that came back to life, or was
 * already being unmatched, is skipped and counted.
 */
export async function clearDeadMatches(
  member: DatingMember,
  matchIds: string[],
  db: CustomShellDb = defaultDb,
  now: Date = new Date()
): Promise<{ queued: string[]; skipped: string[] }> {
  if (!matchIds.length) return { queued: [], skipped: [] }
  const dead = new Map((await deadMatches(member, db, now)).map((match) => [match.id, match]))
  const rows = await db
    .select()
    .from(dateMatches)
    .where(and(memberIsOwner(dateMatches, member), inArray(dateMatches.id, matchIds)))
  if (rows.some((match) => match.sample)) throw new Error(SAMPLE_WORDS)
  const queued: string[] = []
  const skipped: string[] = []
  for (const id of matchIds) {
    const row = rows.find((match) => match.id === id)
    if (!row || !dead.has(id) || !row.phoneId) {
      skipped.push(id)
      continue
    }
    await queueWalk({ userId: member.userId, accountId: row.accountId, phoneId: row.phoneId, kind: "unmatch", input: { matchId: row.id }, askedBy: "member" }, db, now)
    queued.push(id)
  }
  return { queued, skipped }
}
