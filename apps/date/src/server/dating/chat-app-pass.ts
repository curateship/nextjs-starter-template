import { and, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm"

import { isChatApp } from "@/lib/dating/options"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import type { datePhones } from "@/server/phone/schema"
import { appHasWalk, queueWalk } from "@/server/tinder/jobs"
import { dateChats, dateMatches, dateMessages, dateWalks } from "@/server/tinder/schema"

import type { AppAccount, ChatAccount } from "./accounts"
import { chatsToRead, tryNextApp } from "./moves"

/**
 * What the background pass puts on the phone for a chat app (task
 * "features/12", parts 15 and 19): the chat of a lead who wrote, one at a
 * time, and the next app for a lead who is not on this one. A chat app has no
 * list for the pass to look through: a chat is read because the phone heard a
 * notification from that lead, or every 30 minutes on a phone that may not
 * hear notifications.
 */

type Phone = typeof datePhones.$inferSelect

/** Without notifications, a lead's chat is looked at this often. */
const READ_EVERY_MS = 30 * 60_000

/** A chat that could not be read is tried again after this long, so one that never opens does not keep the phone busy. */
const READ_AGAIN_MS = 10 * 60_000

/** A message that may or may not have gone is looked for in its chat after this long, this many times. */
const UNSURE_AFTER_MS = 60_000
const UNSURE_TRIES = 3

/** Leads who turned out not to be on this app go to the next one in the member's order. */
export async function moveOnFromUnreachable(account: ChatAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const chats = await db.select().from(dateChats).where(and(eq(dateChats.accountId, account.id), isNotNull(dateChats.unreachableAt), isNull(dateChats.leftAt)))
  for (const chat of chats) await tryNextApp(chat, db, now)
}

/** Reads the one chat that waited longest. The caller has checked the phone is free. */
export async function readOneChat(account: ChatAccount, phone: Phone, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!account.testedAt) return
  const chats = await chatsToRead(account, phone.can.includes("notifications") ? null : new Date(now.getTime() - READ_EVERY_MS), db)
  if (!chats.length) return
  const tried = await db
    .select({ chatId: sql<string>`${dateWalks.input} ->> 'chatId'` })
    .from(dateWalks)
    .where(and(eq(dateWalks.accountId, account.id), eq(dateWalks.kind, "read-conversation"), inArray(dateWalks.status, ["failed", "cancelled"]), gt(dateWalks.createdAt, new Date(now.getTime() - READ_AGAIN_MS))))
  const chat = chats.find((each) => !tried.some((walk) => walk.chatId === each.id))
  if (chat) await queueWalk({ userId: account.userId, accountId: account.id, phoneId: phone.id, kind: "read-conversation", input: { matchId: chat.matchId, chatId: chat.id }, askedBy: "ai" }, db, now)
}

/**
 * A message whose Send was tapped and that did not show in the chat yet: the
 * chat is read again, which settles it. Until then the AI writes nothing
 * there, so without this one slow screen would keep a lead waiting. The
 * caller has checked the phone is free.
 */
export async function settleUnsure(account: AppAccount, phone: Phone, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (!appHasWalk(account.app, "read-conversation")) return
  const [message] = await db
    .select({ matchId: dateMessages.matchId, chatId: dateMessages.chatId })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .leftJoin(dateChats, eq(dateChats.id, dateMessages.chatId))
    .where(
      and(
        eq(dateMessages.userId, account.userId),
        eq(dateMatches.sample, false),
        eq(dateMessages.status, "unsure"),
        lt(dateMessages.createdAt, new Date(now.getTime() - UNSURE_AFTER_MS)),
        gt(dateMessages.createdAt, new Date(now.getTime() - 86_400_000)),
        isChatApp(account.app) ? eq(dateChats.accountId, account.id) : and(isNull(dateMessages.chatId), eq(dateMatches.accountId, account.id), isNull(dateMatches.unmatchedAt)),
        sql`(select count(*) from ${dateWalks} "looked" where "looked"."account_id" = ${account.id} and "looked"."kind" = 'read-conversation' and "looked"."input" ->> 'matchId' = ${dateMessages.matchId} and "looked"."created_at" > ${dateMessages.createdAt}) < ${UNSURE_TRIES}`
      )
    )
    .orderBy(desc(dateMessages.createdAt))
    .limit(1)
  if (message) await queueWalk({ userId: account.userId, accountId: account.id, phoneId: phone.id, kind: "read-conversation", input: { matchId: message.matchId, ...(message.chatId ? { chatId: message.chatId } : {}) }, askedBy: "ai" }, db, now)
}
