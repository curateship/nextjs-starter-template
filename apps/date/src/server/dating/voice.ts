import { and, desc, eq, isNotNull, ne, sql } from "drizzle-orm"

import type { AnyApp } from "@/lib/dating/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches, dateMessages } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"
import { ownMatch } from "./owned"
import { dateAccounts } from "./schema"

/**
 * What the AI learns the member's voice from, on every app, since the voice
 * is one person's (Tyler, 23 Dec 2026): the last ten messages that were their
 * own words, and the last five drafts they changed before sending. Both follow
 * the one switch under You, and both leave out samples, one-word messages,
 * anything with a phone number, and a message the member dropped.
 */

/** The member's own words learned from: their last sends in other chats that they wrote or changed. */
const LEARNED_SENDS = 10

/** The member's changed drafts shown to the AI each time it writes (24 Dec 2026). */
const CHANGED_DRAFTS = 5

/** A phone number in a message, which is never kept as an example of the member's voice. */
const PHONE_NUMBER = /\+?\d[\d\s().-]{6,}\d/

function fitToLearn(text: string): boolean {
  return text.trim().split(/\s+/).length > 1 && !PHONE_NUMBER.test(text)
}

/** Messages the member sent themselves on any app, samples and dropped ones left out. */
function sentByMember(member: DatingMember) {
  return and(
    memberIsOwner(dateMatches, member),
    eq(dateMessages.direction, "out"),
    eq(dateMessages.sentBy, "member"),
    eq(dateMessages.status, "sent"),
    eq(dateMessages.voiceDropped, false),
    eq(dateMatches.sample, false)
  )
}

export type LearnedMessage = { id: string; matchId: string; theirName: string; app: AnyApp; text: string }

/**
 * The member's last messages that were their own words: typed on the
 * dashboard with no draft, or a draft they changed before sending. A chat can
 * be left out, because its own messages are in the conversation already.
 */
export async function learnedMessages(member: DatingMember, exceptMatchId: string | null = null, db: CustomShellDb = defaultDb): Promise<LearnedMessage[]> {
  const rows = await db
    .select({ id: dateMessages.id, text: dateMessages.text, matchId: dateMessages.matchId, theirName: dateMatches.theirName, app: dateAccounts.app })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .leftJoin(dateChats, eq(dateChats.id, dateMessages.chatId))
    // Where it was sent: the chat app of its own chat, or the dating app.
    .innerJoin(dateAccounts, sql`${dateAccounts.id} = coalesce(${dateChats.accountId}, ${dateMatches.accountId})`)
    .where(
      and(
        sentByMember(member),
        exceptMatchId ? ne(dateMessages.matchId, exceptMatchId) : undefined,
        sql`(${dateMessages.draftText} is null or trim(${dateMessages.draftText}) <> trim(${dateMessages.text}))`
      )
    )
    .orderBy(desc(dateMessages.sentAt))
    .limit(LEARNED_SENDS * 4)
  return rows.filter((row) => fitToLearn(row.text)).slice(0, LEARNED_SENDS)
}

/** Those messages' words alone, for the AI. */
export async function learnedSends(member: DatingMember, exceptMatchId: string | null, db: CustomShellDb): Promise<string[]> {
  return (await learnedMessages(member, exceptMatchId, db)).map((message) => message.text.trim())
}

/** The last five drafts the member changed before sending, each with what went, newest first. */
export async function changedDrafts(member: DatingMember, db: CustomShellDb): Promise<Array<{ draft: string; sent: string }>> {
  const rows = await db
    .select({ text: dateMessages.text, draftText: dateMessages.draftText })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .where(and(sentByMember(member), isNotNull(dateMessages.draftText), sql`trim(${dateMessages.draftText}) <> trim(${dateMessages.text})`))
    .orderBy(desc(dateMessages.sentAt))
    .limit(CHANGED_DRAFTS * 4)
  return rows
    .map((row) => ({ draft: (row.draftText ?? "").trim(), sent: row.text.trim() }))
    .filter((pair) => fitToLearn(pair.sent) && !PHONE_NUMBER.test(pair.draft))
    .slice(0, CHANGED_DRAFTS)
}

/** The × on a learned message: the AI stops learning from it, and the next one takes its place. Undo puts it back. */
export async function dropLearnedMessage(member: DatingMember, messageId: string, dropped: boolean, db: CustomShellDb = defaultDb): Promise<void> {
  const [message] = await db.select({ matchId: dateMessages.matchId }).from(dateMessages).where(eq(dateMessages.id, messageId)).limit(1)
  if (!message) throw new Error("That message is gone.")
  await ownMatch(member, message.matchId, db)
  await db.update(dateMessages).set({ voiceDropped: dropped }).where(eq(dateMessages.id, messageId))
}
