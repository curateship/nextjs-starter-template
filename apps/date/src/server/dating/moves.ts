import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm"

import { checkedAddress, isNumber, ownNumberOf, wholeNumber } from "@/lib/dating/chat-address"
import type { ShownThere } from "@/lib/dating/move-check"
import { appName, CHAT_APP_WORDS, isChatApp, noPhoneWords, type ChatApp } from "@/lib/dating/options"
import { DEFAULT_CHAT_RULES } from "@/lib/dating/settings"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { datePhones } from "@/server/phone/schema"
import { appHasWalk, cancelSends, queueWalk, versionOnPhone } from "@/server/tinder/jobs"
import { dateChats, dateMatches, dateMessages, dateProfiles, dateStrangers } from "@/server/tinder/schema"
import { leadMessages, NO_DRAFT } from "@/server/tinder/store"

import { listChatAccounts, ownApp, readyChatApps, type AppAccount, type ChatAccount } from "./accounts"
import { memberIsOwner, type DatingMember } from "./members"
import { deleteUnusedPictures } from "./forget-photos"
import { ownMatch } from "./owned"
import { chatsOf, datingChatIsOpen, placeAccount, placeFor, type DateChat } from "./places"
import { SAMPLE_SENDER } from "./samples"
import { dateAccounts, dateSettings } from "./schema"
import { readDatingRules } from "./settings"

/**
 * Taking a chat out of the dating app and into WhatsApp and the others (task
 * "features/12", sections A and B): setting a chat app up and testing it, Move
 * to and Back on Tinder, the move by itself after a yes with a number, the next
 * app when they are not on the first, a lead added by hand, blocking them, and
 * a new number that may be one of the leads.
 *
 * Only a chat of a lead's is ever opened, so everything here starts from a
 * lead and their number or username, never from an app's list of chats.
 */

type MatchRow = typeof dateMatches.$inferSelect

const SAMPLE_WORDS = "This is a sample, so nothing was sent to a phone."

/* ------------------------------ The chat apps ------------------------------ */

/** Set up a chat app: it runs on the phone the dating apps run on, or on none until one is picked under Phone and profile. It has a chat app's own Rules, and writes to nobody until its test passed. */
export async function setUpChatApp(member: DatingMember, app: ChatApp, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<ChatAccount> {
  const [phone] = await db
    .select({ id: datePhones.id })
    .from(dateAccounts)
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .where(and(memberIsOwner(dateAccounts, member), isNotNull(datePhones.keyEncrypted)))
    .orderBy(asc(datePhones.createdAt))
    .limit(1)
  return db.transaction(async (tx) => {
    const [account] = await tx
      .insert(dateAccounts)
      .values({ id: uuid(), userId: member.userId, workspaceId: member.workspaceId, app, name: appName(app), phoneId: phone?.id ?? null, discoveryOwed: false, createdAt: now, updatedAt: now })
      .onConflictDoNothing({ target: [dateAccounts.userId, dateAccounts.workspaceId, dateAccounts.app] })
      .returning()
    if (!account) throw new Error(`${appName(app)} is set up already.`)
    await tx.insert(dateSettings).values({ accountId: account.id, userId: account.userId, workspaceId: account.workspaceId, values: DEFAULT_CHAT_RULES, updatedAt: now })
    return account as ChatAccount
  })
}

/**
 * Test it (part 6): a message to the member's own chat, read back. The number
 * or username it goes to is the member's own there; one typed for the test is
 * kept, for the check after the app updates.
 */
export async function testChatApp(member: DatingMember, app: ChatApp, typed: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const account = await ownApp(member, app, db)
  if (!account.phoneId) throw new Error(`${appName(app)} has no phone. Pick one under Phone and profile.`)
  const { giveAddress } = await readDatingRules(account.id, db)
  const address = checkedAddress(app, typed.trim() || account.testAddress || giveAddress)
  const [phone] = await db.select().from(datePhones).where(eq(datePhones.id, account.phoneId)).limit(1)
  const { version } = versionOnPhone(account, phone)
  await queueWalk({ userId: member.userId, accountId: account.id, phoneId: account.phoneId, kind: "test-chat", input: { address, version }, askedBy: "member" }, db, now)
  await db.update(dateAccounts).set({ testAddress: address, updatedAt: now }).where(eq(dateAccounts.id, account.id))
}

/* --------------------------------- Move to --------------------------------- */

async function ownNumber(account: AppAccount, db: CustomShellDb): Promise<string> {
  const { giveAddress } = await readDatingRules(account.id, db)
  return ownNumberOf({ giveAddress, testAddress: account.testAddress })
}

/** What Date already has to reach this lead with in an app: a number they sent, or a username from their card or the chat. Null when it has none, or can't tell the number's country. */
export async function knownAddress(match: MatchRow, account: ChatAccount, chats: DateChat[], db: CustomShellDb): Promise<string | null> {
  if (CHAT_APP_WORDS[account.app].by === "number") {
    const elsewhere = chats.find((chat) => chat.address.startsWith("+"))?.address
    return wholeNumber(match.theirNumber, await ownNumber(account, db)) ?? elsewhere ?? null
  }
  const said = match.theirUsernames[account.app]
  if (said) return said
  if (account.app !== "instagram" || !match.profileId) return null
  const [card] = await db.select({ handles: dateProfiles.handles }).from(dateProfiles).where(eq(dateProfiles.id, match.profileId)).limit(1)
  return card?.handles.instagram?.replace(/^@/, "") || null
}

/**
 * The lead who has a chat with this number or username in an app already, or
 * null. One chat is one lead's: with two on it, each would answer the same
 * messages. That goes for one person's two dating apps as well.
 */
async function leadThere(account: ChatAccount, address: string, exceptId: string | null, db: CustomShellDb): Promise<string | null> {
  const [same] = await db
    .select({ name: dateMatches.theirName })
    .from(dateChats)
    .innerJoin(dateMatches, eq(dateMatches.id, dateChats.matchId))
    .where(and(eq(dateChats.accountId, account.id), eq(dateChats.address, address), exceptId ? ne(dateChats.matchId, exceptId) : undefined))
    .limit(1)
  return same?.name ?? null
}

async function refuseIfTaken(account: ChatAccount, address: string, exceptId: string | null, db: CustomShellDb): Promise<void> {
  const name = await leadThere(account, address, exceptId, db)
  if (name) throw new Error(`${name} is on your list with ${address} on ${appName(account.app)} already.`)
}

/**
 * Opens the lead's chat in an app, or opens it again. The draft that waited
 * answered another chat, so it goes. A lead who was over is not any more. A
 * corrected number leaves nothing of the wrong one on the lead: not its name,
 * its picture or the contact Date saved.
 */
async function startChat(match: MatchRow, account: ChatAccount, address: string, db: CustomShellDb, now: Date): Promise<string> {
  const { id, wrong } = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(dateChats).where(and(eq(dateChats.matchId, match.id), eq(dateChats.app, account.app))).limit(1)
    const wrong = before && before.address !== address ? before : null
    await tx
      .update(dateMatches)
      .set({
        ...NO_DRAFT,
        // The old Moved to text gives way to the real thing (part 13).
        movedToTextAt: null,
        endedAt: null,
        endedLine: "",
        endedBy: null,
        wantsMoveAt: null,
        stayHereAt: null,
        moveSuggestedAt: match.moveSuggestedAt ?? now,
        aiError: "",
        ...(CHAT_APP_WORDS[account.app].by === "number" ? { theirNumber: address } : { theirUsernames: { ...match.theirUsernames, [account.app]: address } }),
        updatedAt: now,
      })
      .where(eq(dateMatches.id, match.id))
    // Nobody ever wrote from it, so what was said there was said to somebody else.
    if (wrong && wrong.messagesFromThem === 0) await tx.delete(dateChats).where(eq(dateChats.id, wrong.id))
    // The same number is the same contact on the phone, whichever app the chat is in.
    const [saved] = await tx
      .select({ contactName: dateChats.contactName, contactSavedAt: dateChats.contactSavedAt })
      .from(dateChats)
      .where(and(eq(dateChats.matchId, match.id), eq(dateChats.address, address), isNotNull(dateChats.contactSavedAt)))
      .limit(1)
    const [chat] = await tx
      .insert(dateChats)
      .values({ id: uuid(), matchId: match.id, accountId: account.id, userId: match.userId, workspaceId: match.workspaceId, app: account.app, address, ...saved, startedAt: now, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [dateChats.matchId, dateChats.app],
        set: {
          address,
          startedAt: now,
          leftAt: null,
          unreachableAt: null,
          updatedAt: now,
          ...(wrong ? { lookedUpAt: null, shownName: "", shownPhotoId: null, shownPhotoSame: null, itsThem: null, contactName: saved?.contactName ?? "", contactSavedAt: saved?.contactSavedAt ?? null } : {}),
        },
      })
      .returning({ id: dateChats.id })
    return { id: chat.id, wrong }
  })
  if (wrong?.shownPhotoId) await deleteUnusedPictures([wrong.shownPhotoId], db)
  if (wrong?.contactName) await dropContactLater(match, account, wrong.contactName, db, now)
  await saveContactLater(id, db, now)
  return id
}

/** The phone deletes a contact Date made for a number that was not theirs, once no chat of the lead uses it. */
async function dropContactLater(match: MatchRow, account: ChatAccount, name: string, db: CustomShellDb, now: Date): Promise<void> {
  const chats = (await chatsOf([match.id], db)).get(match.id) ?? []
  if (!account.phoneId || chats.some((chat) => chat.contactName === name)) return
  try {
    await queueWalk({ userId: match.userId, accountId: account.id, phoneId: account.phoneId, kind: "delete-contact", input: { name }, askedBy: "ai" }, db, now)
  } catch (error) {
    console.error("A contact for a wrong number could not be put on the phone's list to delete", error)
  }
}

/** The phone saves them as a contact, for an app that goes by number (part 14). A phone that can't is no reason not to move. */
async function saveContactLater(chatId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [row] = await db
    .select({ chat: dateChats, account: dateAccounts, can: datePhones.can })
    .from(dateChats)
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateChats.accountId))
    .innerJoin(datePhones, eq(datePhones.id, dateAccounts.phoneId))
    .where(eq(dateChats.id, chatId))
    .limit(1)
  if (!row?.account.phoneId || row.chat.contactName || !row.can.includes("contacts") || !appHasWalk(row.account.app, "save-contact")) return
  try {
    await queueWalk({ userId: row.chat.userId, accountId: row.account.id, phoneId: row.account.phoneId, kind: "save-contact", input: { matchId: row.chat.matchId, chatId }, askedBy: "ai" }, db, now)
  } catch (error) {
    // Quiet hours or a full list: the chat opens by its number all the same.
    console.error("A contact could not be put on the phone's list", error)
  }
}

/**
 * Move to (part 7): the lead's chat goes on in this app, and the AI drafts the
 * first message there. The member's own choice, so it works before a yes and
 * at any score. `typed` is their number or username when Date has none.
 */
export async function moveTo(member: DatingMember, matchId: string, app: ChatApp, typed: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  if (match.dateOutcome === "no_spark") throw new Error(`You said there was no spark with ${match.theirName}. Change how the date went in their ⋮ first.`)
  const account = await ownApp(member, app, db)
  if (!account.testedAt) throw new Error(`${appName(app)} has not been tested. Click Test it first, so Date knows it can write there.`)
  const chats = (await chatsOf([match.id], db)).get(match.id) ?? []
  if (chats.some((chat) => chat.app === app && chat.blockedAt)) throw new Error(`You blocked ${match.theirName} on ${appName(app)}.`)
  const open = chats.find((chat) => chat.app === app && !chat.leftAt && !chat.unreachableAt)
  const address = typed.trim() ? checkedAddress(app, typed, await ownNumber(account, db)) : await knownAddress(match, account, chats, db)
  if (!address) throw new Error(CHAT_APP_WORDS[app].by === "number" ? `Type ${match.theirName}'s number with its country, such as +1 416 555 0134.` : `Type ${match.theirName}'s ${appName(app)} username.`)
  if (open && open.address === address) throw new Error(`${match.theirName}'s chat is on ${appName(app)} already.`)
  await refuseIfTaken(account, address, match.id, db)
  await startChat(match, account, address, db, now)
}

/** Back on Tinder: the chat apps' chats are left, and the AI answers on the dating app again. A message from them there opens that chat again. */
export async function backOnDatingApp(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  const chats = (await chatsOf([match.id], db)).get(match.id) ?? []
  if (!match.movedToTextAt && !datingChatIsOpen(match, chats)) throw new Error(match.unmatchedAt ? `You and ${match.theirName} are no longer matched, so there is no chat to go back to.` : `${match.theirName} has no dating app chat to go back to.`)
  await db.transaction(async (tx) => {
    await tx
      .update(dateMatches)
      // A draft for the dating app stays. One the AI is writing just now is for the chat that is left.
      .set({ movedToTextAt: null, aiStartedAt: null, ...(match.draftChatId || match.movedToTextAt ? NO_DRAFT : {}), aiError: "", updatedAt: now })
      .where(eq(dateMatches.id, match.id))
    for (const chat of chats) {
      const [said] = await tx.select({ id: dateMessages.id }).from(dateMessages).where(eq(dateMessages.chatId, chat.id)).limit(1)
      // Nothing was ever said there: the chat is gone, as if it was never opened.
      if (said || chat.contactName) await tx.update(dateChats).set({ leftAt: now, unreachableAt: null, updatedAt: now }).where(eq(dateChats.id, chat.id))
      else await tx.delete(dateChats).where(eq(dateChats.id, chat.id))
    }
  })
}

/** Stay on Tinder: they wanted to move, and the member lets the AI answer and keep the chat where it is. */
export async function stayOnDatingApp(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  await db.update(dateMatches).set({ wantsMoveAt: null, stayHereAt: now, draftDismissedFor: null, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/** Take it back (part 30), after the confirm: the phone deletes one of our messages for both. */
export async function takeMessageBack(member: DatingMember, matchId: string, messageId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  const [message] = await db
    .select()
    .from(dateMessages)
    .where(and(eq(dateMessages.id, messageId), eq(dateMessages.matchId, match.id)))
    .limit(1)
  if (!message || message.direction !== "out" || message.status !== "sent" || message.takenBackAt) throw new Error("That message can't be taken back.")
  const place = await placeFor(match, message.chatId, db)
  const account = await placeAccount(place, db)
  if (!isChatApp(account.app) || !appHasWalk(account.app, "take-back")) throw new Error(`${appName(account.app)} can't take a message back.`)
  if (!account.phoneId) throw new Error(noPhoneWords(account.app))
  await queueWalk({ userId: member.userId, accountId: account.id, phoneId: account.phoneId, kind: "take-back", input: { matchId: match.id, chatId: message.chatId, messageId: message.id }, askedBy: "member" }, db, now)
}

/** Start now: the AI may write again before tomorrow, after the member answered on their own phone (part 23). */
export async function startNow(member: DatingMember, matchId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  await db.update(dateChats).set({ aiQuietUntil: null }).where(eq(dateChats.matchId, match.id))
  await db.update(dateMatches).set({ aiQuietUntil: null, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/**
 * A yes with a number, or a username (part 10): the chat opens in the first
 * app of the member's order that can reach them, and the AI drafts the first
 * message there, which waits for Send. The score does not matter: they sent it
 * themselves. An app that was not ready yet when they said yes is left to the
 * member, so setting one up never writes to everybody from before.
 *
 * A number whose country can't be told goes to the member, who types it whole.
 * A yes the member set by hand moves nobody.
 */
export async function moveAfterYes(match: MatchRow, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<boolean> {
  const { dateAcceptedAt } = match
  if (match.sample || !dateAcceptedAt || match.yesByHand || match.dateOutcome || match.stayHereAt || match.wantsMoveAt || match.movedToTextAt || match.unmatchedAt || match.endedAt) return false
  if (!match.theirNumber && !Object.keys(match.theirUsernames).length) return false
  if ((await chatsOf([match.id], db)).size) return false
  const ready = (await readyChatApps(match, db)).filter((account) => (account.testedAt as Date) <= dateAcceptedAt)
  for (const account of ready) {
    // Only what they sent in the chat counts here, never the Instagram on their card.
    if (CHAT_APP_WORDS[account.app].by === "username" && !match.theirUsernames[account.app]) continue
    const address = await knownAddress(match, account, [], db)
    if (!address) continue
    // Somebody's chat with that number is open already, such as this person's own from the other dating app.
    if (await leadThere(account, address, match.id, db)) return false
    await startChat(match, account, address, db, now)
    return true
  }
  if (match.theirNumber && ready.some((account) => CHAT_APP_WORDS[account.app].by === "number")) {
    await db.update(dateMatches).set({ ...NO_DRAFT, wantsMoveAt: now, wantsMoveLine: match.theirNumber, updatedAt: now }).where(eq(dateMatches.id, match.id))
  }
  return false
}

/**
 * They are not on the app (part 15): the next one down the member's order,
 * set up and tested, with text last. The words that never went wait there for
 * the member's Send. With no app left the lead says "Can't reach them". A lead
 * who is over by now is left alone.
 */
export async function tryNextApp(chat: DateChat, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const [match] = await db.select().from(dateMatches).where(eq(dateMatches.id, chat.matchId)).limit(1)
  await db.update(dateChats).set({ leftAt: now, updatedAt: now }).where(eq(dateChats.id, chat.id))
  if (!match || match.endedAt || chat.messagesFromThem + chat.messagesFromUs > 0) return
  const tried = await db.select().from(dateChats).where(eq(dateChats.matchId, match.id))
  const failed = await db
    .select()
    .from(dateMessages)
    .where(and(eq(dateMessages.chatId, chat.id), eq(dateMessages.direction, "out"), eq(dateMessages.status, "failed"), eq(dateMessages.kind, "text")))
    .orderBy(asc(dateMessages.position))
  const next = (await readyChatApps(match, db)).filter((account) => !tried.some((each) => each.app === account.app)).sort((a, b) => Number(a.app === "text") - Number(b.app === "text"))
  for (const account of next) {
    const address = await knownAddress(match, account, tried, db)
    if (!address || (await leadThere(account, address, match.id, db))) continue
    const id = await startChat(match, account, address, db, now)
    if (!failed.length) return
    // They were never typed, so they are not "not sent" in a chat that does not exist: they are the draft again.
    await db.delete(dateMessages).where(inArray(dateMessages.id, failed.map((message) => message.id)))
    const said = (await leadMessages(match.id, db)).filter((message) => message.direction === "in" || message.status === "sent")
    await db
      .update(dateMatches)
      .set({
        draft: failed.map((message) => message.text).join("\n\n"),
        draftEnglish: failed.find((message) => message.english)?.english ?? "",
        draftKind: "first",
        draftMadeAt: now,
        draftForMessageId: said[said.length - 1]?.id ?? null,
        draftChatId: id,
        draftNamesDay: failed.some((message) => message.namesDay),
        draftSlots: failed.find((message) => message.slots)?.slots ?? null,
        updatedAt: now,
      })
      .where(eq(dateMatches.id, match.id))
    return
  }
}

/* ------------------------- A lead from somewhere else ------------------------ */

/** Add a lead (part 18): somebody the member met elsewhere, with no card, no score and no dating app. The AI drafts there as anywhere. */
export async function addLead(member: DatingMember, lead: { name: string; app: ChatApp; address: string; about: string }, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<string> {
  const name = lead.name.trim()
  if (!name) throw new Error("Type their name first.")
  const account = await ownApp(member, lead.app, db)
  if (!account.testedAt) throw new Error(`${appName(lead.app)} has not been tested. Click Test it in Chat apps first.`)
  const address = checkedAddress(lead.app, lead.address, await ownNumber(account, db))
  await refuseIfTaken(account, address, null, db)
  const id = uuid()
  await db.insert(dateMatches).values({
    id,
    userId: member.userId,
    workspaceId: member.workspaceId,
    accountId: account.id,
    phoneId: account.phoneId,
    theirName: name.slice(0, 120),
    memberNote: lead.about.trim().slice(0, 1_000),
    matchedAt: now,
    createdAt: now,
    updatedAt: now,
  })
  await startChat(await ownMatch(member, id, db), account, address, db, now)
  return id
}

/** Block on WhatsApp (part 17), after the confirm: the phone blocks them there and the lead is over. Only the member's click does it. */
export async function blockInChatApp(member: DatingMember, matchId: string, app: ChatApp, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  const chat = (await chatsOf([match.id], db)).get(match.id)?.find((each) => each.app === app)
  if (!chat) throw new Error(`${match.theirName} has no chat on ${appName(app)}.`)
  const account = await ownApp(member, app, db)
  if (!account.phoneId) throw new Error(`${appName(app)} has no phone. Pick one under Phone and profile.`)
  await queueWalk({ userId: member.userId, accountId: account.id, phoneId: account.phoneId, kind: "block", input: { matchId: match.id, chatId: chat.id }, askedBy: "member" }, db, now)
  // Nothing more goes to them, whether the phone gets to it now, in an hour or not at all. AI drafts are switched off for good, because a block that failed must not let the AI write to them again.
  const why = `You clicked Block on ${appName(app)}, so it was not sent.`
  await cancelSends(chat.id, why, db, now)
  await db.update(dateMessages).set({ status: "failed", error: why, heldAt: null }).where(and(eq(dateMessages.chatId, chat.id), eq(dateMessages.status, "later")))
  await db.update(dateMatches).set({ ...NO_DRAFT, aiOff: true, updatedAt: now }).where(eq(dateMatches.id, match.id))
}

/* -------------------------------- A new number ------------------------------- */

/** A lead given the member's number is waited for this long (part 14). */
const EXPECTED_FOR_MS = 14 * 86_400_000

export type Expected = { matchId: string; theirName: string; /** The app they are from, for "Is this Noor from Tinder?" */ from: string; givenAt: Date; /** They can't have written there before this: the first suggestion to move, or this message being written. A message read off the phone is only timed when it was read. */ since: Date }

/**
 * The leads who may write from a number Date does not know, in one app: they
 * were given the member's number or username there in the last 14 days, and
 * have no chat there yet. The one given it last is first.
 */
export async function expectedIn(account: ChatAccount, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<Expected[]> {
  const { giveAddress } = await readDatingRules(account.id, db)
  if (!giveAddress) return []
  const given = await db
    .select({ matchId: dateMatches.id, theirName: dateMatches.theirName, fromApp: dateMatches.fromApp, app: dateAccounts.app, text: dateMessages.text, at: dateMessages.sentAt, writtenAt: dateMessages.createdAt, suggestedAt: dateMatches.moveSuggestedAt })
    .from(dateMessages)
    .innerJoin(dateMatches, eq(dateMatches.id, dateMessages.matchId))
    .innerJoin(dateAccounts, eq(dateAccounts.id, dateMatches.accountId))
    .where(
      and(
        memberIsOwner(dateMatches, account),
        eq(dateMatches.sample, false),
        eq(dateMessages.direction, "out"),
        eq(dateMessages.status, "sent"),
        isNotNull(dateMatches.moveSuggestedAt),
        isNull(dateMessages.takenBackAt)
      )
    )
    .orderBy(desc(dateMessages.sentAt))
  const digits = giveAddress.replace(/\D/g, "")
  const holds = (text: string) => (CHAT_APP_WORDS[account.app].by === "number" ? text.replace(/\D/g, "").includes(digits.slice(-9)) : text.toLowerCase().includes(giveAddress.toLowerCase()))
  const there = new Set((await db.select({ matchId: dateChats.matchId }).from(dateChats).where(eq(dateChats.accountId, account.id))).map((chat) => chat.matchId))
  const found = new Map<string, Expected>()
  for (const { matchId, theirName, fromApp, app, text, at, writtenAt, suggestedAt } of given) {
    if (!at || now.getTime() - at.getTime() >= EXPECTED_FOR_MS || there.has(matchId) || found.has(matchId) || !holds(text)) continue
    found.set(matchId, { matchId, theirName, from: appName(fromApp ?? app), givenAt: at, since: suggestedAt && suggestedAt < writtenAt ? suggestedAt : writtenAt })
  }
  return [...found.values()]
}

/** Whether a new sender goes by this lead's name, the whole of it: "Noor S" is Noor, and "Annabelle" is not Anna. The phone asks the same (`Listening.kt`). */
export function hasTheirName(sender: string, lead: Pick<Expected, "theirName">): boolean {
  const from = sender.trim().toLowerCase().replace(/^~\s*/, "")
  const name = lead.theirName.trim().toLowerCase()
  return name !== "" && from.startsWith(name) && !/^[\p{L}\p{N}]/u.test(from.slice(name.length))
}

/** The leads a new sender could be, the likeliest first: one with the sender's name, then the one given the number last. */
export function likeliest(sender: string, expected: Expected[]): Expected[] {
  return [...expected].sort((a, b) => Number(hasTheirName(sender, b)) - Number(hasTheirName(sender, a)) || b.givenAt.getTime() - a.givenAt.getTime())
}

async function ownStranger(member: DatingMember, strangerId: string, db: CustomShellDb) {
  const [row] = await db
    .select()
    .from(dateStrangers)
    .where(and(eq(dateStrangers.id, strangerId), memberIsOwner(dateStrangers, member), isNull(dateStrangers.notALeadAt)))
    .limit(1)
  if (!row) throw new Error("That question is answered already.")
  return row
}

/** "Yes, it's Noor", or another lead on the list: their chat opens there, the phone reads it, and they are saved as a contact. */
export async function joinStranger(member: DatingMember, strangerId: string, matchId: string, typed: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const stranger = await ownStranger(member, strangerId, db)
  const match = await ownMatch(member, matchId, db)
  // A sample's new number is nobody's, so it never opens a chat with a real lead either.
  if (match.sample || stranger.senderMark.startsWith(SAMPLE_SENDER)) throw new Error(SAMPLE_WORDS)
  const [account] = (await listChatAccounts(member, db)).filter((each) => each.id === stranger.accountId)
  if (!account) throw new Error("That chat app is gone.")
  const own = await ownNumber(account, db)
  // The app may show only the name they gave themselves, and then the member types the number.
  const address = checkedAddress(account.app, typed.trim() || stranger.sender, own)
  await refuseIfTaken(account, address, match.id, db)
  const id = await startChat(match, account, address, db, now)
  await db.update(dateChats).set({ needsRead: true, lookedUpAt: now, shownName: isNumber(stranger.sender, address) ? "" : stranger.sender.replace(/^~\s*/, "") }).where(eq(dateChats.id, id))
  await db.delete(dateStrangers).where(eq(dateStrangers.id, stranger.id))
}

/** Not a lead: who it was and what they wrote are deleted, and a mark stays so Date never asks about them again. */
export async function notALead(member: DatingMember, strangerId: string, db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  const stranger = await ownStranger(member, strangerId, db)
  await db.update(dateStrangers).set({ sender: "", words: "", notALeadAt: now }).where(eq(dateStrangers.id, stranger.id))
}

/**
 * "It's them" on the warning about who a chat app shows (part 6 of
 * "features/13"). Kept as the member saw it, so what the phone read while they
 * looked is still asked about.
 */
export async function itsThem(member: DatingMember, matchId: string, seen: Array<ShownThere & { chatId: string }>, db: CustomShellDb = defaultDb): Promise<void> {
  const match = await ownMatch(member, matchId, db)
  if (match.sample) throw new Error(SAMPLE_WORDS)
  for (const { chatId, ...shown } of seen) {
    await db.update(dateChats).set({ itsThem: shown }).where(and(eq(dateChats.id, chatId), eq(dateChats.matchId, match.id)))
  }
}

/** Questions nobody answered in two weeks go, with the sender and the words (part 14). A mark of one said to be no lead stays, and says nothing. */
export async function dropOldStrangers(db: CustomShellDb = defaultDb, now: Date = new Date()): Promise<void> {
  await db.delete(dateStrangers).where(and(isNull(dateStrangers.notALeadAt), lt(dateStrangers.createdAt, new Date(now.getTime() - EXPECTED_FOR_MS))))
}

/** The chats of one app the phone still has to read, or look at again, for the pass: only leads', the one that waited longest first. */
export async function chatsToRead(account: ChatAccount, quietBefore: Date | null, db: CustomShellDb = defaultDb): Promise<DateChat[]> {
  const rows = await db
    .select({ chat: dateChats })
    .from(dateChats)
    .innerJoin(dateMatches, eq(dateMatches.id, dateChats.matchId))
    .where(and(eq(dateChats.accountId, account.id), isNull(dateChats.blockedAt), isNull(dateChats.unreachableAt), isNull(dateMatches.endedAt), ne(dateMatches.sample, true)))
    .orderBy(desc(dateChats.needsRead), sql`${dateChats.lastReadAt} asc nulls first`)
  return rows.map((row) => row.chat).filter((chat) => chat.needsRead || (quietBefore !== null && !chat.leftAt && chat.messagesFromThem + chat.messagesFromUs > 0 && (!chat.lastReadAt || chat.lastReadAt <= quietBefore)))
}
