import { and, eq, inArray, or, sql } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { dateChats, dateMatches, dateMessages } from "@/server/tinder/schema"

import { dateAccounts } from "./schema"

/**
 * Where a lead is answered (task "features/12", part 8; Tyler, 24 Dec 2026:
 * "Where they wrote last"): the chat with their newest message, on the
 * dating app or in a chat app. The one exception is a chat app the lead was
 * just moved to, for the first time or again: the next message goes there,
 * whatever was said last.
 */

export type DateChat = typeof dateChats.$inferSelect
type Match = typeof dateMatches.$inferSelect

/** The chat to answer in, or null for the dating app's own, and the app's account whose phone, Rules and stop count there. */
export type LeadPlace = { chat: DateChat | null; accountId: string }

/** Whether the lead's dating app chat can still be written in: not unmatched, and its app not deleted here. */
export function datingChatIsOpen(match: Pick<Match, "unmatchedAt" | "accountId">, chats: Array<Pick<DateChat, "accountId">>): boolean {
  // A lead with no dating app, or one that outlived it, belongs to its chat app's account.
  return !match.unmatchedAt && !chats.some((chat) => chat.accountId === match.accountId)
}

/** A lead somebody can still write to: matched, or with a chat in a chat app. For a query on `date_matches`. */
export const leadIsOpen = sql`(${dateMatches.unmatchedAt} is null or exists (select 1 from "date_chats" "open_chat" where "open_chat"."match_id" = ${dateMatches.id}))`

/** When they last wrote in a chat, and when Date last saw anything said there by either side. */
export type SaidIn = { theirs: Date | null; seen: Date | null }

/** Works out one lead's place from its chats and what was said in each. `null` is the dating app's own. */
export function placeOf(match: Pick<Match, "unmatchedAt" | "accountId">, chats: DateChat[], saidIn: (chatId: string | null) => SaidIn): LeadPlace {
  const at = (chatId: string | null) => saidIn(chatId).theirs?.getTime() ?? 0
  const dating: LeadPlace = { chat: null, accountId: match.accountId }
  // Back on Tinder leaves a chat; a message from them there after that opens it again.
  const open = chats.filter((chat) => !chat.leftAt || at(chat.id) > chat.leftAt.getTime()).sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
  // Nothing said since Move to opened it. A chat that was left, or whose number was corrected, may hold older messages.
  const justMoved = open.find((chat) => !chat.leftAt && (saidIn(chat.id).seen?.getTime() ?? 0) < chat.startedAt.getTime())
  if (justMoved) return { chat: justMoved, accountId: justMoved.accountId }
  let best = datingChatIsOpen(match, chats) ? { place: dating, at: at(null) } : null
  for (const chat of open) {
    if (!best || at(chat.id) > best.at) best = { place: { chat, accountId: chat.accountId }, at: at(chat.id) }
  }
  return best?.place ?? dating
}

/** Every chat outside the dating app of these leads. */
export async function chatsOf(matchIds: string[], db: CustomShellDb = defaultDb): Promise<Map<string, DateChat[]>> {
  const found = new Map<string, DateChat[]>()
  if (!matchIds.length) return found
  for (const chat of await db.select().from(dateChats).where(inArray(dateChats.matchId, matchIds))) found.set(chat.matchId, [...(found.get(chat.matchId) ?? []), chat])
  return found
}

/** Each lead's place now, by the match's id. A lead with no chat app is answered on its dating app, with no question asked. */
export async function replyPlaces(matches: Match[], db: CustomShellDb = defaultDb): Promise<Map<string, LeadPlace>> {
  const chats = await chatsOf(matches.map((match) => match.id), db)
  const said = chats.size
    ? await db
        .select({
          matchId: dateMessages.matchId,
          chatId: dateMessages.chatId,
          theirs: sql<string | null>`max(coalesce(${dateMessages.sentAt}, ${dateMessages.createdAt})) filter (where ${dateMessages.direction} = 'in')`,
          seen: sql<string>`max(${dateMessages.createdAt})`,
        })
        .from(dateMessages)
        .where(and(inArray(dateMessages.matchId, [...chats.keys()]), or(eq(dateMessages.direction, "in"), eq(dateMessages.status, "sent"))))
        .groupBy(dateMessages.matchId, dateMessages.chatId)
    : []
  return new Map(
    matches.map((match) => [
      match.id,
      placeOf(match, chats.get(match.id) ?? [], (chatId) => {
        const row = said.find((each) => each.matchId === match.id && each.chatId === chatId)
        return { theirs: row?.theirs ? new Date(row.theirs) : null, seen: row ? new Date(row.seen) : null }
      }),
    ])
  )
}

/**
 * The place the member picked to write in, proved to be this lead's and open:
 * a chat's id, `null` for the dating app's own chat, or left out for where
 * the lead wrote last.
 */
export async function placeFor(match: Match, chatId: string | null | undefined, db: CustomShellDb = defaultDb): Promise<LeadPlace> {
  if (chatId === undefined) return replyPlace(match, db)
  const chats = (await chatsOf([match.id], db)).get(match.id) ?? []
  if (chatId === null) {
    if (!datingChatIsOpen(match, chats)) throw new Error(match.unmatchedAt ? `You and ${match.theirName} are no longer matched there.` : `${match.theirName} is only in a chat app now.`)
    return { chat: null, accountId: match.accountId }
  }
  const chat = chats.find((each) => each.id === chatId)
  if (!chat) throw new Error("That chat is gone.")
  return { chat, accountId: chat.accountId }
}

/** The app a place is on: its account, whose phone writes there. */
export async function placeAccount(place: LeadPlace, db: CustomShellDb = defaultDb): Promise<typeof dateAccounts.$inferSelect> {
  const [account] = await db.select().from(dateAccounts).where(eq(dateAccounts.id, place.accountId)).limit(1)
  return account
}

export async function replyPlace(match: Match, db: CustomShellDb = defaultDb): Promise<LeadPlace> {
  return (await replyPlaces([match], db)).get(match.id) as LeadPlace
}
