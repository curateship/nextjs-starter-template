import { eq, inArray } from "drizzle-orm"

import { isRepeat } from "@/lib/dating/options"
import { dayAfter, phoneDay, phoneMoment } from "@/lib/dating/phone-clock"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"

import { judgedByAi } from "./ai"
import type { DatingMember } from "./members"
import { ownCard, ownMatch } from "./owned"
import { memberZone } from "./zone"

/**
 * What the member marks on a lead (task "features/10", Parts 19, 24 and 25).
 * A lead is a card, a chat or both, on one app or two, so a mark is written on every record of it that
 * the browser named, each proved to be the member's.
 */

/** One half of a lead: its card, its chat, or both. */
export type LeadRecord = { cardId: string | null; matchId: string | null }

/** Later lasts until this hour the next morning, on the phone's clock (Tyler, 24 Dec 2026: "Until tomorrow morning"). */
const LATER_UNTIL_HOUR = 7

async function ownRecords(member: DatingMember, records: LeadRecord[], db: CustomShellDb) {
  const cards = []
  const chats = []
  for (const record of records) {
    if (record.cardId) cards.push(await ownCard(member, record.cardId, db))
    if (record.matchId) chats.push(await ownMatch(member, record.matchId, db))
  }
  if (!cards.length && !chats.length) throw new Error("That lead is gone.")
  return { cards, chats }
}

/** What is kept the same on a card and on a chat. */
type Mark = Partial<{ laterUntil: Date | null; starredAt: Date | null; ownName: string; ownScore: number | null }>

async function writeMark({ cards, chats }: Awaited<ReturnType<typeof ownRecords>>, mark: Mark, db: CustomShellDb, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    for (const card of cards) await tx.update(dateProfiles).set({ ...mark, updatedAt: now }).where(eq(dateProfiles.id, card.id))
    for (const chat of chats) await tx.update(dateMatches).set({ ...mark, updatedAt: now }).where(eq(dateMatches.id, chat.id))
  })
}

async function markEvery(member: DatingMember, records: LeadRecord[], mark: Mark, db: CustomShellDb, now: Date): Promise<void> {
  await writeMark(await ownRecords(member, records, db), mark, db, now)
}

/**
 * Later: the lead waits on nobody until 7:00 the next morning, or until they
 * write. Taking it back brings it straight back. A chat flagged as a scam is
 * never put off.
 */
export async function putLeadOff(member: DatingMember, records: LeadRecord[], off: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const { cards, chats } = await ownRecords(member, records, db)
  const scam = chats.find((chat) => chat.flaggedReason === "scam")
  if (off && scam) throw new Error(`${scam.theirName}'s chat is flagged as a scam, so it can't be put off. Report it, or let the AI draft there again.`)
  const timeZone = await memberZone(member, db)
  await writeMark({ cards, chats }, { laterUntil: off ? phoneMoment(timeZone, dayAfter(phoneDay(timeZone, now)), LATER_UNTIL_HOUR) : null }, db, now)
}

/** The star on a lead. A person joined across two apps has one, kept on every record of theirs. */
export async function starLead(member: DatingMember, records: LeadRecord[], on: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await markEvery(member, records, { starredAt: on ? now : null }, db, now)
}

/**
 * The member's own name for a lead (part 61 of "Polish/01"), or empty for the
 * app's again. Only the dashboard shows it: the phone finds a chat by the
 * app's name, so that one is never written.
 */
export async function nameLead(member: DatingMember, records: LeadRecord[], name: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const ownName = name.trim().replace(/\s+/g, " ")
  if (ownName.length > 120) throw new Error("Keep the name under 120 characters.")
  await markEvery(member, records, { ownName }, db, now)
}

/** The member's own score for a lead, or null for the AI's again. It shows, sorts and filters. What the AI learns and decides goes by its own. */
export async function scoreLead(member: DatingMember, records: LeadRecord[], score: number | null, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (score !== null && !(Number.isInteger(score) && score >= 0 && score <= 100)) throw new Error("A score is a whole number from 0 to 100.")
  await markEvery(member, records, { ownScore: score }, db, now)
}

/** A card the AI liked or passed by its own score, or swiped as it was before, which the member can say was wrong. */
export function canBeWrongCall(card: Pick<typeof dateProfiles.$inferSelect, "swipe" | "swipedBy" | "aiScore" | "aiFlags">): boolean {
  return card.swipe !== "none" && card.swipedBy === "ai" && (judgedByAi(card) || isRepeat(card))
}

/**
 * Wrong call on a card the AI swiped, and Right after all to take it back.
 * The swipe on the app stays; the score learns the opposite from it
 * (`overruledCards`). On a card swiped as it was before it ends the
 * repeating, so the AI reads them as new the next time. The first card is
 * marked with it when the AI's score decided that one, and is the only one
 * of the two the AI learns from.
 */
export async function markWrongCall(member: DatingMember, cardId: string, wrong: boolean, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const card = await ownCard(member, cardId, db)
  if (card.sample || !canBeWrongCall(card)) throw new Error(`The AI's score did not decide ${card.name}'s card, so there is nothing to learn from it.`)
  const [first] = isRepeat(card) && card.swipedBeforeId ? await db.select().from(dateProfiles).where(eq(dateProfiles.id, card.swipedBeforeId)).limit(1) : []
  const marked = [card.id, ...(first && canBeWrongCall(first) ? [first.id] : [])]
  await db.update(dateProfiles).set({ wrongCallAt: wrong ? now : null, updatedAt: now }).where(inArray(dateProfiles.id, marked))
}
