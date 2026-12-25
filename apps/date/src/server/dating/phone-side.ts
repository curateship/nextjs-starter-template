import { and, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm"

import { isNumber, onlyNumber } from "@/lib/dating/chat-address"
import { CHAT_APP_WORDS, type ChatApp } from "@/lib/dating/options"
import { uuid } from "@/server/auth/security"
import { CHAT_WORDS } from "@/server/chat-apps/screen-words"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { PhoneRefusal, type VerifiedPhone } from "@/server/phone/link"
import { pictureBytes } from "@/server/phone/pictures"
import { datePhones } from "@/server/phone/schema"
import { dateChats, dateMatches, dateMessages, dateStrangers } from "@/server/tinder/schema"

import type { ChatAccount } from "./accounts"
import { memberIsOwner } from "./members"
import { expectedIn, hasTheirName, type Expected } from "./moves"
import { dateAccounts } from "./schema"
import { scrambled } from "./scramble"

/**
 * What the phone asks and tells Date about the chat apps (task "features/12",
 * parts 14, 19 and 59): who to listen for, who wrote, and the photo it is to
 * share. Everything is held to the apps that run on the phone that signed.
 *
 * The phone sees every notification and must tell Date about leads only, so
 * it is handed the names to listen for and drops the rest itself. This side
 * checks the same again, and keeps nothing about anybody else.
 */

/** One chat app the phone listens to. */
type Listening = {
  app: ChatApp
  /** The Android package its notifications come from. */
  package: string
  /** The names its notifications show for a lead: the contact Date saved, the name in the chat, or their username. */
  names: string[]
  /** The leads' numbers, for one the phone has no contact for. */
  numbers: string[]
  /** The leads who may write from a number Date does not know. With none, an unknown sender never leaves the phone. */
  expected: string[]
  /** When the first of them was given the number, in milliseconds. A message from before is not theirs, and never leaves the phone. */
  expectedSince: number | null
}

/** The phone's clock and the server's are not quite the same. */
const CLOCKS_APART_MS = 2 * 60_000

async function chatAppsOn(phone: VerifiedPhone, db: CustomShellDb): Promise<Array<{ account: ChatAccount; smsPackage: string }>> {
  const rows = await db
    .select({ account: dateAccounts, smsPackage: datePhones.smsPackage })
    .from(dateAccounts)
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .where(and(eq(dateAccounts.phoneId, phone.id), memberIsOwner(dateAccounts, phone), inArray(dateAccounts.app, Object.keys(CHAT_APP_WORDS) as ChatApp[]), isNotNull(dateAccounts.testedAt)))
  return rows as Array<{ account: ChatAccount; smsPackage: string }>
}

/** The chats of leads who are not over, samples left out. A paused app's are in it, so nothing they write is missed by Resume. */
async function leadChats(accountIds: string[], db: CustomShellDb) {
  return db
    .select({ id: dateChats.id, accountId: dateChats.accountId, address: dateChats.address, contactName: dateChats.contactName, shownName: dateChats.shownName })
    .from(dateChats)
    .innerJoin(dateMatches, eq(dateMatches.id, dateChats.matchId))
    .where(and(inArray(dateChats.accountId, accountIds), isNull(dateChats.blockedAt), isNull(dateMatches.endedAt), ne(dateMatches.sample, true)))
}

type LeadChatRow = Awaited<ReturnType<typeof leadChats>>[number]

function namesOf(app: ChatApp, chat: LeadChatRow): string[] {
  return [chat.contactName, chat.shownName, CHAT_APP_WORDS[app].by === "username" ? chat.address : ""].filter((name): name is string => Boolean(name))
}

/** Who the phone listens for, sent back with every check-in. */
export async function listenFor(phone: VerifiedPhone, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Listening[]> {
  const apps = await chatAppsOn(phone, db)
  if (!apps.length) return []
  const chats = await leadChats(apps.map(({ account }) => account.id), db)
  return Promise.all(
    apps.map(async ({ account, smsPackage }) => {
      const { app } = account
      const its = chats.filter((chat) => chat.accountId === account.id)
      const expected = await expectedIn(account, db, now)
      return {
        app,
        package: (app === "text" && smsPackage) || CHAT_WORDS[app].packageName,
        names: [...new Set(its.flatMap((chat) => namesOf(app, chat)))],
        numbers: CHAT_APP_WORDS[app].by === "number" ? [...new Set(its.map((chat) => chat.address))] : [],
        expected: expected.map((lead) => lead.theirName),
        expectedSince: expected.length ? Math.min(...expected.map((lead) => lead.since.getTime())) - CLOCKS_APART_MS : null,
      }
    })
  )
}

/**
 * Whether an unknown sender may be a lead who was given the member's number:
 * the app shows a bare number or its own "~" before a name nobody saved, or
 * the name is a lead's. Any other name is somebody the member knows there.
 */
function mayBeALead(sender: string, expected: Expected[]): boolean {
  return expected.length > 0 && (onlyNumber(sender) || sender.startsWith("~") || expected.some((lead) => hasTheirName(sender, lead)))
}

const same = (one: string, two: string) => one.trim().toLowerCase() === two.trim().toLowerCase()

/**
 * Somebody wrote in a chat app. A lead's chat is read next, and what the
 * notification said is not kept: the chat itself is read. A new sender waits
 * as a question while a lead who has the member's number is expected there.
 * Anybody else leaves nothing behind.
 */
export async function heard(phone: VerifiedPhone, input: { app: ChatApp; sender: string; words: string }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const found = (await chatAppsOn(phone, db)).find(({ account }) => account.app === input.app)
  if (!found) return
  const { account } = found
  const sender = input.sender.trim()
  const theirs = (await leadChats([account.id], db)).filter(
    (chat) => namesOf(account.app, chat).some((name) => same(name, sender)) || (CHAT_APP_WORDS[account.app].by === "number" && isNumber(sender, chat.address))
  )
  if (theirs.length) {
    // They wrote there, so the app does reach them after all.
    await db.update(dateChats).set({ needsRead: true, unreachableAt: null, updatedAt: now }).where(inArray(dateChats.id, theirs.map((chat) => chat.id)))
    return
  }
  const words = input.words.trim()
  if (!words || !mayBeALead(sender, await expectedIn(account, db, now))) return
  const mark = scrambled(phone, `${account.app}|${onlyNumber(sender) ? sender.replace(/\D/g, "") : sender}`)
  // One question for each sender. One already said to be no lead has a mark here, and is not asked about again.
  await db
    .insert(dateStrangers)
    .values({ id: uuid(), accountId: account.id, userId: account.userId, workspaceId: account.workspaceId, senderMark: mark, sender: sender.slice(0, 160), words: words.slice(0, 500), createdAt: now })
    .onConflictDoNothing({ target: [dateStrangers.accountId, dateStrangers.senderMark] })
}

/** The photo a send is waiting for, for the phone it goes out on and no other. */
export async function photoToShare(phone: VerifiedPhone, photoId: string, db: CustomShellDb = defaultDb): Promise<{ jpeg: string }> {
  const [waiting] = await db
    .select({ id: dateMessages.id })
    .from(dateMessages)
    .innerJoin(dateChats, eq(dateChats.id, dateMessages.chatId))
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateChats.accountId))
    .where(and(eq(dateMessages.photoId, photoId), eq(dateMessages.status, "sending"), eq(dateAccounts.phoneId, phone.id), memberIsOwner(dateChats, phone)))
    .limit(1)
  const jpeg = waiting ? await pictureBytes(phone.userId, photoId, db) : null
  if (!jpeg) throw new PhoneRefusal(404, "That photo is not waiting to be sent.")
  return { jpeg: jpeg.toString("base64") }
}
