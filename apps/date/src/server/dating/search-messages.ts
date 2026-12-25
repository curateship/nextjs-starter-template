import { and, desc, eq, or, sql } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateMatches, dateMessages } from "@/server/tinder/schema"

import { memberIsOwner, type DatingMember } from "./members"

/**
 * Search in every message (part 55 of "features/12"): the newest message of
 * each lead that holds the words, in its own language or in English. The list
 * finds names and last lines by itself; this finds what was said before.
 */

/** One lead found by what was said: the message, and the line of it to show with the words in it. */
export type FoundMessage = { matchId: string; chatId: string | null; messageId: string; line: string }

/** Fewer letters than this find half of everything. */
const SEARCH_FROM_LETTERS = 2

/** How much of a long message is shown on each side of the words. */
const AROUND = 40

/** The part of a message the words are in, short enough for a row. */
function lineWith(text: string, words: string): string {
  const plain = text.replace(/\s+/g, " ").trim()
  const at = plain.toLowerCase().indexOf(words.toLowerCase())
  if (at < 0) return plain.slice(0, AROUND * 2)
  const from = Math.max(0, at - AROUND)
  const to = Math.min(plain.length, at + words.length + AROUND)
  return `${from > 0 ? "…" : ""}${plain.slice(from, to)}${to < plain.length ? "…" : ""}`
}

export async function searchMessages(member: DatingMember, typed: string, db: CustomShellDb = defaultDb): Promise<FoundMessage[]> {
  const words = typed.trim().replace(/\s+/g, " ").slice(0, 100)
  if (words.length < SEARCH_FROM_LETTERS) return []
  const like = `%${words.replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`
  const rows = await db
    .selectDistinctOn([dateMessages.matchId], { matchId: dateMessages.matchId, chatId: dateMessages.chatId, messageId: dateMessages.id, text: dateMessages.text, english: dateMessages.english })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .where(and(memberIsOwner(dateMatches, member), or(sql`${dateMessages.text} ilike ${like}`, sql`${dateMessages.english} ilike ${like}`)))
    .orderBy(dateMessages.matchId, desc(sql`coalesce(${dateMessages.sentAt}, ${dateMessages.createdAt})`))
  return rows.map(({ text, english, ...at }) => ({ ...at, line: lineWith(text.toLowerCase().includes(words.toLowerCase()) ? text : english, words) }))
}
