import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm"
import sharp from "sharp"

import { burstsOf } from "@/lib/dating/chat-words"
import { appName, CHAT_APP_WORDS, isChatApp, noPhoneWords, REACTION_ON_ITS_WAY, UNDO_SECONDS } from "@/lib/dating/options"
import { awaitsOutcome } from "@/lib/dating/send-gate"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { keepPicture, pictureBytes } from "@/server/phone/pictures"
import { checkWalkAllowed, queueWalk } from "@/server/tinder/jobs"
import { phoneClock, recentMessagesLeft } from "@/server/tinder/limits"
import { dateChats, dateMatches, dateMessages } from "@/server/tinder/schema"
import { createOutgoingMessages, draftBack, draftToBringBack, inChat, NO_DRAFT, settleMessage } from "@/server/tinder/store"

import type { AppAccount } from "./accounts"
import { deleteUnusedPictures } from "./forget-photos"
import { memberIsOwner, type DatingMember } from "./members"
import { ownMatch } from "./owned"
import { placeAccount, placeFor, type DateChat, type LeadPlace } from "./places"
import { dateAccounts } from "./schema"
import { readDatingSettings } from "./settings"
import { memberZone } from "./zone"

/**
 * Send: one message in the open chat, or the waiting drafts of
 * every ticked chat (part 12 of "features/10"). A message is written down
 * before the phone types it, so it is never sent twice, and one the phone may
 * not take now is refused before anything is written, so the draft stays and
 * nothing "not sent" is left in the chat.
 *
 * Since "features/12" every Send waits ten seconds on the server with Undo,
 * and one may wait for a time the member picked. Both are messages with the
 * status `later`: the background pass puts them on the phone's list when
 * their time comes (`sendWaiting`), and one the lead wrote ahead of is held
 * for the member instead.
 */

type MatchRow = typeof dateMatches.$inferSelect
type MessageRow = typeof dateMessages.$inferSelect

export const UNDO_MS = UNDO_SECONDS * 1_000

/** The furthest ahead a message may wait. */
const FURTHEST_AHEAD_MS = 30 * 86_400_000

/** Numbers looked up in chat apps an hour, at most, so the account does not look like spam (part 15 of "features/12"). */
export const LOOKUPS_AN_HOUR = 2

export type SendChoice = {
  /** The chat to write in, `null` for the dating app's own, or left out for where they wrote last. */
  chatId?: string | null
  /** The time the member picked. Left out, it goes in ten seconds. */
  at?: Date | null
  /** Given to every message of one Send drafts, so one Undo takes them all back. */
  batchId?: string
  /** A photo of the member's, as the file they picked (part 59). The words, when there are any, go after it. */
  photo?: Buffer | null
  /** The words in English, when Tidy put them in another language. */
  english?: string
}

/** Why nothing can be written in this chat app yet, or null: it was never tested, or its number was looked up too often. */
export async function firstMessageRefusal(member: DatingMember, account: AppAccount, chat: DateChat | null, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string | null> {
  if (!chat || !isChatApp(account.app)) return null
  if (!account.testedAt) return `${appName(account.app)} has not been tested. Open Chat apps in the left panel's ⋮ and click Test it first.`
  if (CHAT_APP_WORDS[account.app].by !== "number" || chat.lookedUpAt || chat.messagesFromThem + chat.messagesFromUs > 0) return null
  const looked = await db
    .select({ at: dateChats.lookedUpAt })
    .from(dateChats)
    .where(and(memberIsOwner(dateChats, member), gt(dateChats.lookedUpAt, new Date(now.getTime() - 3_600_000))))
    .orderBy(asc(dateChats.lookedUpAt))
  if (looked.length < LOOKUPS_AN_HOUR) return null
  const again = new Date((looked[looked.length - LOOKUPS_AN_HOUR].at as Date).getTime() + 3_600_000)
  return `Date looks up ${LOOKUPS_AN_HOUR} new numbers an hour at most, so it does not look like spam. Send this again after ${phoneClock(await memberZone(member, db), again)}.`
}

/** The app a place is on, once it may be written in: it has a phone, and a chat app was tested. */
async function placeToWriteIn(match: MatchRow, place: LeadPlace, db: CustomShellDb, now: Date): Promise<AppAccount & { phoneId: string }> {
  const account = await placeAccount(place, db)
  if (!account.phoneId) throw new Error(place.chat ? noPhoneWords(account.app) : "No phone read this match, so nothing can be sent to it.")
  if (place.chat?.blockedAt) throw new Error(`You blocked ${match.theirName} on ${appName(account.app)}.`)
  const refused = await firstMessageRefusal(match, account, place.chat, db, now)
  if (refused) throw new Error(refused)
  return account as AppAccount & { phoneId: string }
}

/** Writes one answer of the member's down. It goes to the chat picked, or to where they wrote last, ten seconds from now or at the time picked. */
export async function sendFromMember(match: MatchRow, words: string, db: CustomShellDb = defaultDb, now: Date = new Date(), choice: SendChoice = {}): Promise<{ batchId: string; sendAt: Date }> {
  const place = await placeFor(match, choice.chatId, db)
  const account = await placeToWriteIn(match, place, db, now)
  const chatId = place.chat?.id ?? null
  const text = words.trim()
  if (choice.photo && !place.chat) throw new Error("Photos go out in a chat app only.")
  if (choice.at) {
    if (choice.at <= now) throw new Error("Pick a time that is still ahead.")
    if (choice.at.getTime() - now.getTime() > FURTHEST_AHEAD_MS) throw new Error("Pick a time in the next 30 days.")
  } else {
    // Said now, not in ten seconds: quiet hours, a pause, a full hour or a phone switched off.
    await checkWalkAllowed({ userId: match.userId, accountId: account.id, phoneId: account.phoneId, kind: choice.photo ? "send-photo" : "send-message" }, db, now)
  }
  const batchId = choice.batchId ?? uuid()
  const sendAt = choice.at ?? new Date(now.getTime() + UNDO_MS)
  const shared = { chatId, sendAt, batchId }
  const photoId = choice.photo ? await keepPhotoToSend(match, choice.photo, db, now) : null
  try {
    // The photo and its words are written down together, or neither is.
    await db.transaction(async (tx) => {
      if (photoId) await createOutgoingMessages(match.id, [], "member", { ...shared, proposesDate: false, photoId }, tx, now)
      if (!text && photoId) return
      const unchanged = text === match.draft.trim()
      await createOutgoingMessages(
        match.id,
        burstsOf(text, place.chat !== null),
        "member",
        {
          ...shared,
          // The AI's own words, sent as they are, carry its "suggests a date" mark and its English.
          proposesDate: match.draftProposesDate && unchanged,
          english: unchanged ? match.draftEnglish : (choice.english?.trim() ?? ""),
          // The draft it started from, so "sent unchanged" can be counted: the
          // draft, or the one of the three choices it matches.
          draftText: match.draftChoices.find((option) => option.trim() === text) ?? (match.draft || null),
          openerStyle: match.draftKind === "opener" && match.draft && match.messagesFromThem + match.messagesFromUs === 0 ? match.draftOpenerStyle : null,
          undo: match.draft ? draftToBringBack(match, null) : null,
        },
        tx,
        now
      )
    })
  } catch (error) {
    if (photoId) await deleteUnusedPictures([photoId], db)
    throw error
  }
  return { batchId, sendAt }
}

/** The longest side of a photo the member sends. */
const PHOTO_SENT_EDGE = 2_048

/**
 * Keeps a photo the member picked for a chat (part 59), encrypted like every
 * other. It is drawn again first, which leaves out what a camera writes into
 * a file, such as where it was taken.
 */
async function keepPhotoToSend(member: DatingMember, file: Buffer, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const jpeg = await sharp(file)
    .rotate()
    .resize(PHOTO_SENT_EDGE, PHOTO_SENT_EDGE, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 88 })
    .toBuffer()
    .catch(() => {
      throw new Error("That file is not a picture Date can send. Use a JPEG or a PNG.")
    })
  return keepPicture(member.userId, jpeg, "photo", db, now)
}

/** Why a ticked chat's draft is not sent, in the words the answer counts it under. */
function skipWhy(match: MatchRow, words: string): string | null {
  if (match.sample) return "a sample"
  if ((match.unmatchedAt && !match.draftChatId) || match.endedAt || match.movedToTextAt || match.dateOutcome === "no_spark") return "over"
  if (match.flaggedReason) return "flagged"
  if (!match.draft) return "with no draft waiting"
  // A heart is held on their message by the phone, and Send drafts sends words.
  if (match.draftKind === "react") return "with a heart to send, not words"
  if (match.draft.trim() !== words.trim()) return "with a draft that changed since"
  return null
}

export type SentDrafts = { sent: string[]; skipped: number; left: number; words: string; batchId: string }

/**
 * Send drafts on the ticked chats: each one's draft goes exactly as the
 * confirm showed it, once. A chat that is flagged, over, a sample or without
 * that draft now is skipped and counted. An app's hour of messages running
 * out leaves the rest of its drafts waiting, and says how many. One Undo takes
 * the lot back.
 */
export async function sendTickedDrafts(member: DatingMember, items: Array<{ matchId: string; text: string }>, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<SentDrafts> {
  const batchId = uuid()
  const sent: string[] = []
  const skipped = new Map<string, number>()
  const held = new Map<string, number>()
  const full = new Map<string, string>()
  const using = new Map<string, number>()
  for (const item of items) {
    // Another member's chat, or one deleted since, is skipped like any other that can't be sent.
    const match = await ownMatch(member, item.matchId, db).catch(() => null)
    const why = match ? skipWhy(match, item.text) : "gone"
    if (!match || why) {
      skipped.set(why ?? "gone", (skipped.get(why ?? "gone") ?? 0) + 1)
      continue
    }
    // The app the draft goes out on, whose hour and phone it is.
    const { accountId, chat } = await placeFor(match, match.draftChatId, db)
    const { messagesPerHour } = await readDatingSettings(accountId, db)
    const parts = burstsOf(item.text, chat !== null).length
    // The ones before it in this Send are not on the phone's list yet, so they are counted here.
    const already = using.get(accountId) ?? 0
    if (!full.has(accountId) && (await recentMessagesLeft(accountId, messagesPerHour, db, now)) - already < parts) full.set(accountId, `${messagesPerHour} messages an hour`)
    const limit = full.get(accountId)
    if (limit) {
      held.set(limit, (held.get(limit) ?? 0) + 1)
      continue
    }
    try {
      await sendFromMember(match, item.text, db, now, { chatId: match.draftChatId, batchId })
      sent.push(match.id)
      using.set(accountId, already + parts)
    } catch (error) {
      // Quiet hours, a paused app or a phone switched off stops the app's rest too, for the same reason.
      const words = error instanceof Error ? error.message.replace(/\.$/, "") : "it could not be put on the phone's list"
      full.set(accountId, words)
      held.set(words, (held.get(words) ?? 0) + 1)
    }
  }
  const left = [...held.values()].reduce((sum, count) => sum + count, 0)
  const words = [
    `${sent.length} sent to the phone`,
    ...[...held].map(([why, count]) => `${count} left: ${why}`),
    ...[...skipped].map(([why, count]) => `${count} skipped, ${why}`),
  ].join(", ")
  return { sent, skipped: [...skipped.values()].reduce((sum, count) => sum + count, 0), left, words: `${words}.`, batchId }
}

/** The member's messages still waiting on the server: of one Send, or one of them by its id with the short ones that go with it. */
async function waitingOf(member: DatingMember, which: { batchId: string; matchId?: string }, db: CustomShellDb): Promise<MessageRow[]> {
  const rows = await db
    .select({ message: dateMessages })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .where(and(memberIsOwner(dateMatches, member), eq(dateMessages.batchId, which.batchId), eq(dateMessages.status, "later"), ...(which.matchId ? [eq(dateMessages.matchId, which.matchId)] : [])))
    .orderBy(asc(dateMessages.position))
  return rows.map((row) => row.message)
}

/** What one lead's message held, back for the box. `photo` is there only when it had one: as base64, or null when it could not be read. */
export type TakenBack = { matchId: string; text: string; photo?: string | null }

/**
 * Undo in the ten seconds, or Cancel on one that waits for its time: the
 * message is taken away, its draft is the lead's again, and the words and the
 * photo go back in the box. A draft that came back waits for the member's Send,
 * also with automate on. One already handed to the phone is not touched.
 */
export async function takeBackWaiting(member: DatingMember, which: { batchId: string; matchId?: string }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<TakenBack[]> {
  const waiting = await waitingOf(member, which, db)
  if (!waiting.length) throw new Error("It is already on its way to the phone.")
  const texts: TakenBack[] = []
  const back = await db.transaction(async (tx) => {
    const gone = await tx
      .delete(dateMessages)
      .where(and(inArray(dateMessages.id, waiting.map((message) => message.id)), eq(dateMessages.status, "later")))
      .returning({ id: dateMessages.id })
    const back = waiting.filter((message) => gone.some((row) => row.id === message.id))
    for (const matchId of new Set(back.map((message) => message.matchId))) {
      const parts = back.filter((message) => message.matchId === matchId)
      const undo = parts.find((message) => message.undo)?.undo
      // With the draft's chat gone, only the words come back, for the box.
      const draft = undo ? await draftBack(undo, tx, now) : null
      if (draft) await tx.update(dateMatches).set({ ...draft, updatedAt: now }).where(and(eq(dateMatches.id, matchId), eq(dateMatches.draft, "")))
      texts.push({ matchId, text: parts.filter((message) => message.kind === "text").map((message) => message.text).join("\n\n") })
    }
    return back
  })
  for (const { photoId, matchId } of back) {
    if (!photoId) continue
    const jpeg = await pictureBytes(member.userId, photoId, db).catch(() => null)
    const answer = texts.find((text) => text.matchId === matchId)
    if (answer) answer.photo = jpeg?.toString("base64") ?? null
  }
  // It is in the box again, so a photo of the member's that was never sent is not kept here.
  await deleteUnusedPictures(back.flatMap((message) => message.photoId ?? []), db)
  return texts
}

/** Send now on one that waits, and "Send it anyway?" on one they wrote ahead of. */
export async function sendWaitingNow(member: DatingMember, which: { batchId: string; matchId: string }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const waiting = await waitingOf(member, which, db)
  if (!waiting.length) throw new Error("It is already on its way to the phone.")
  const match = await ownMatch(member, which.matchId, db)
  await toThePhone(match, waiting, db, now)
}

/** Puts one answer that waited on the phone's list, as the newest in its chat. Throws, with the messages still waiting, when the phone may not take it now. */
async function toThePhone(match: MatchRow, messages: MessageRow[], db: CustomShellDb, now: Date): Promise<void> {
  const chatId = messages[0].chatId
  const place = await placeFor(match, chatId, db)
  const account = await placeToWriteIn(match, place, db, now)
  const walk = { userId: match.userId, accountId: account.id, phoneId: account.phoneId, askedBy: "member" as const }
  await checkWalkAllowed({ ...walk, kind: "send-message" }, db, now)
  const [last] = await db
    .select({ position: dateMessages.position })
    .from(dateMessages)
    .where(and(eq(dateMessages.matchId, match.id), inChat(chatId)))
    .orderBy(desc(dateMessages.position))
    .limit(1)
  const taken: MessageRow[] = []
  for (const [index, message] of messages.entries()) {
    const [moved] = await db
      .update(dateMessages)
      .set({ status: "sending", error: "", heldAt: null, position: (last?.position ?? 0) + 1 + index, createdAt: now })
      .where(and(eq(dateMessages.id, message.id), eq(dateMessages.status, "later")))
      .returning()
    if (moved) taken.push(moved)
  }
  if (!taken.length) return
  if (place.chat && !place.chat.lookedUpAt) await db.update(dateChats).set({ lookedUpAt: now }).where(eq(dateChats.id, place.chat.id))
  const input = { matchId: match.id, ...(chatId ? { chatId } : {}) }
  const [photo, words] = [taken.filter((message) => message.kind === "photo"), taken.filter((message) => message.kind !== "photo")]
  try {
    for (const message of photo) await queueWalk({ ...walk, kind: "send-photo", input: { ...input, messageId: message.id } }, db, now)
    if (words.length) await queueWalk({ ...walk, kind: "send-message", input: { ...input, messageId: words[0].id, ...(words.length > 1 ? { then: words.slice(1).map((message) => message.id) } : {}) } }, db, now)
  } catch (error) {
    const why = error instanceof Error ? error.message : "It could not be put on the phone's list."
    for (const message of taken) await settleMessage(message.id, "failed", why, db, now)
    throw error
  }
}

/**
 * One app's messages whose time has come. The ten seconds with Undo are over,
 * or the time the member picked is here. One picked for later is held while a
 * date with them has no answer yet: nothing goes to that lead by itself then.
 * A phone that can't take it now leaves it waiting, with why. One in a chat
 * that is over, unmatched or blocked, will never go: it says so at once, held
 * or not, because the AI writes nothing to a lead while a message waits.
 */
export async function sendWaiting(account: AppAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const over = sql<boolean>`${isNotNull(isChatApp(account.app) ? dateChats.blockedAt : dateMatches.unmatchedAt)}`
  const rows = await db
    .select({ message: dateMessages, match: dateMatches, over })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .leftJoin(dateChats, eq(dateChats.id, dateMessages.chatId))
    .where(
      and(
        eq(dateMessages.userId, account.userId),
        eq(dateMessages.status, "later"),
        or(and(isNull(dateMessages.heldAt), lte(dateMessages.sendAt, now)), over),
        isChatApp(account.app) ? and(isNotNull(dateMessages.chatId), eq(dateChats.accountId, account.id)) : and(isNull(dateMessages.chatId), eq(dateMatches.accountId, account.id))
      )
    )
    .orderBy(asc(dateMessages.sendAt), asc(dateMessages.position))
  const answers = new Map<string, { match: MatchRow; messages: MessageRow[] }>()
  for (const { message, match, over } of rows) {
    if (over) {
      await settleMessage(message.id, "failed", `Your chat with ${match.theirName} on ${appName(account.app)} is over, so it was not sent.`, db, now)
      continue
    }
    const key = `${message.batchId}:${message.matchId}`
    const answer = answers.get(key) ?? { match, messages: [] }
    answer.messages.push(message)
    answers.set(key, answer)
  }
  for (const { match, messages } of answers.values()) {
    const ids = messages.map((message) => message.id)
    const { sendAt, createdAt } = messages[0]
    const picked = sendAt !== null && sendAt.getTime() - createdAt.getTime() > UNDO_MS
    if (picked && awaitsOutcome(match, now)) {
      await db.update(dateMessages).set({ heldAt: now }).where(inArray(dateMessages.id, ids))
      continue
    }
    try {
      await toThePhone(match, messages, db, now)
    } catch (error) {
      const why = error instanceof Error ? error.message : "The phone could not take it."
      await db.update(dateMessages).set({ error: why }).where(and(inArray(dateMessages.id, ids), eq(dateMessages.status, "later")))
    }
  }
}

/** Puts a heart on their message through the phone: the draft's, once its time has come or on the member's click. */
export async function sendHeart(match: MatchRow, askedBy: "member" | "ai", db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  if (match.draftKind !== "react" || !match.draft || !match.draftForMessageId || !match.draftChatId) throw new Error("There is no heart waiting to be sent.")
  const place = await placeFor(match, match.draftChatId, db)
  const [account] = await db.select().from(dateAccounts).where(eq(dateAccounts.id, place.accountId)).limit(1)
  if (!account?.phoneId) throw new Error(noPhoneWords(account.app))
  await queueWalk({ userId: match.userId, accountId: account.id, phoneId: account.phoneId, kind: "react", input: { matchId: match.id, chatId: match.draftChatId, messageId: match.draftForMessageId }, askedBy }, db, now)
  // It counts as the answer from now, so no second draft is written while the phone is at it. A heart that failed comes back (`jobs.ts`).
  await db.update(dateMessages).set({ reaction: REACTION_ON_ITS_WAY }).where(eq(dateMessages.id, match.draftForMessageId))
  await db.update(dateMatches).set({ ...NO_DRAFT, updatedAt: now }).where(eq(dateMatches.id, match.id))
}
