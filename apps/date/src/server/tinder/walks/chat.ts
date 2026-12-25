import { and, eq, inArray } from "drizzle-orm"

import { averageHash, cropScreenshot, hashDistance, keepPicture } from "@/server/phone/pictures"
import { sha256Hex } from "@/server/phone/signing"

import { findNode, isVisible, screenTexts, type ScreenNode } from "../screen"
import { dateMatches, dateMessages, type dateChats } from "../schema"
import {
  addToConversation,
  endDatingChat,
  keepChatPhoto,
  markSeen,
  markTheyLeft,
  nearlySame,
  photosToOpen,
  saveChatList,
  saveConversation,
  saveProfileFromChat,
  settleMessage,
  withdrawMessages,
  type CardRecord,
  type ListedChat,
} from "../store"
import { FrozenError, onChatList, WalkError, type Seen, type WalkContext, type WalkKit } from "./kit"
import { nameAndAge, prependOlder, readBubbles, readChatList, sameBubbles, seenWords, type Bubble, type ChatRow } from "./parse"

/** How many screenfuls of the chat list are read for one look. */
const MAX_LIST_SCROLLS = 4

/** How far back a conversation is read, in screenfuls. */
const MAX_CHAT_SCROLLS = 8

/**
 * The chat walks, the same on Tinder and on Facebook Dating: the chat list,
 * one conversation, sending and unmatching. The words come from the walk's
 * app (`kit.app`).
 */
async function toChatList(kit: WalkKit): Promise<Seen> {
  return kit.goToTab(await kit.openApp(), kit.app.words.tabChat, (screen) => onChatList(kit.app, screen), "chat", [kit.app.words.messagesHeading])
}

async function avatarOf(seen: Seen, row: ChatRow): Promise<{ hash: string; jpeg: Buffer | null }> {
  if (!row.avatar || !seen.shot) return { hash: "", jpeg: null }
  const jpeg = await cropScreenshot(seen.shot, row.avatar, seen.screen.screenWidth)
  return { hash: await averageHash(jpeg), jpeg }
}

/**
 * Reads the chat list: the new matches across the top and the conversations
 * under them, a few screenfuls down. New people become matches; a last line
 * that changed marks that conversation to be read.
 */
export async function readMatches(ctx: WalkContext, kit: WalkKit): Promise<Record<string, unknown>> {
  let seen = await toChatList(kit)
  const chats = new Map<string, ListedChat>()
  const take = async (screenSeen: Seen) => {
    let added = 0
    for (const row of readChatList(screenSeen.screen, kit.app)) {
      const key = `${row.isNew ? "new" : "chat"}:${row.name}:${row.preview}`
      if (chats.has(key)) continue
      const avatar = await avatarOf(screenSeen, row)
      const photoId = avatar.jpeg ? await keepPicture(ctx.phone.userId, avatar.jpeg, "photo", ctx.db, ctx.now()) : null
      chats.set(key, { name: row.name, preview: row.preview, avatarHash: avatar.hash, photoId, isNew: row.isNew })
      added += 1
    }
    return added
  }
  await take(seen)
  // A scroll that shows nobody new is the bottom of the list, so the read is
  // complete and a chat not in it has gone from the app.
  let complete = false
  for (let scrolls = 0; scrolls < MAX_LIST_SCROLLS; scrolls += 1) {
    seen = await kit.scroll(seen, "up", 600)
    if (!(await take(seen))) {
      complete = true
      break
    }
  }
  const listed = Array.from(chats.values())
  const saved = await saveChatList(
    { userId: ctx.phone.userId, workspaceId: ctx.phone.workspaceId, phoneId: ctx.phone.id, accountId: ctx.phone.accountId },
    listed,
    ctx.db,
    ctx.now(),
    complete
  )
  return { listed: listed.length, added: saved.added, toRead: saved.toRead, complete, theyUnmatched: saved.theyUnmatched }
}

export async function matchFor(ctx: WalkContext, input: Record<string, unknown>) {
  const matchId = typeof input.matchId === "string" ? input.matchId : ""
  const [match] = await ctx.db.select().from(dateMatches).where(eq(dateMatches.id, matchId)).limit(1)
  if (!match || match.accountId !== ctx.phone.accountId) throw new WalkError("That match is gone.")
  if (match.unmatchedAt) throw new WalkError(`You unmatched ${match.theirName}.`)
  return match
}

/** Whose chat a walk is in: the lead, and their chat in a chat app, or null for the dating app's own. */
export type ChatTarget = { match: typeof dateMatches.$inferSelect; chat: typeof dateChats.$inferSelect | null }

/** How an app gets to a lead's chat. The dating apps look in their chat list; a chat app opens the chat by its link and never looks at the list. */
export type ChatWay = {
  find: (ctx: WalkContext, input: Record<string, unknown>) => Promise<ChatTarget>
  open: (ctx: WalkContext, kit: WalkKit, target: ChatTarget) => Promise<Seen>
}

const FROM_THE_LIST: ChatWay = {
  find: async (ctx, input) => ({ match: await matchFor(ctx, input), chat: null }),
  open: async (_ctx, kit, { match }) => openConversation(kit, match),
}

/**
 * Opens one person's conversation from the chat list, scrolling down the list
 * to find them. Two people of one name are told apart by their picture. The
 * conversation's header has to show their name, or nothing more is done.
 */
export async function openConversation(
  kit: WalkKit,
  match: { theirName: string; avatarHash: string }
): Promise<Seen> {
  let seen = await toChatList(kit)
  // The app keeps the list where it was left, so it goes back to the top first.
  for (let scrolls = 0; scrolls < MAX_LIST_SCROLLS; scrolls += 1) {
    const before = readChatList(seen.screen, kit.app).map((row) => row.name).join("|")
    const higher = await kit.scroll(seen, "down", 500)
    const after = readChatList(higher.screen, kit.app).map((row) => row.name).join("|")
    seen = higher
    if (after === before) break
  }
  for (let scrolls = 0; scrolls <= MAX_LIST_SCROLLS; scrolls += 1) {
    const rows = readChatList(seen.screen, kit.app).filter((row) => row.name.toLowerCase() === match.theirName.toLowerCase())
    let row = rows[0]
    if (rows.length > 1 && match.avatarHash) {
      let best = 65
      for (const candidate of rows) {
        const { hash } = await avatarOf(seen, candidate)
        const distance = hash ? hashDistance(hash, match.avatarHash) : 64
        if (distance < best) {
          best = distance
          row = candidate
        }
      }
    }
    if (row) {
      const opened = await kit.tap(row.node, 1_000)
      if (!conversationHeader(opened, match.theirName)) {
        throw new WalkError(`Opened a conversation, but it is not ${match.theirName}'s. Nothing was done in it.`, opened.shot)
      }
      return opened
    }
    if (scrolls < MAX_LIST_SCROLLS) seen = await kit.scroll(seen, "up", 600)
  }
  throw new WalkError(`Could not find ${match.theirName} in ${kit.app.appName}'s chat list.`, seen.shot)
}

/** Their name in the top part of the screen, which is how an open conversation says whose it is. */
function conversationHeader(seen: Seen, name: string): ScreenNode | null {
  const top = seen.screen.screenHeight * 0.16
  return (
    seen.screen.nodes.find(
      (node) =>
        isVisible(node, seen.screen) &&
        node.bounds[3] <= top &&
        (node.text.trim().toLowerCase() === name.toLowerCase() || node.desc.trim().toLowerCase() === name.toLowerCase())
    ) ?? null
  )
}

/** Reads the open conversation back to its start, or eight screenfuls, whichever comes first. */
async function readWholeConversation(kit: WalkKit, opened: Seen, theirName: string): Promise<Bubble[]> {
  // The app's own line saying they have gone is not a message.
  const skip = (line: string) => kit.app.theyLeft?.(line, theirName) ?? false
  let seen = opened
  let view = readBubbles(seen.screen, findNode(seen.screen, kit.app.words.messageInput), kit.app, skip)
  let all = view
  for (let scrolls = 0; scrolls < MAX_CHAT_SCROLLS; scrolls += 1) {
    seen = await kit.scroll(seen, "down", 600)
    const older = readBubbles(seen.screen, findNode(seen.screen, kit.app.words.messageInput), kit.app, skip)
    if (sameBubbles(older, view)) break
    all = prependOlder(all, older)
    view = older
  }
  return all
}

/**
 * Reads one conversation and lays it over the messages kept. When the app
 * says in the chat that the person has gone ("no longer available" on
 * Facebook Dating), they unmatched, and that is marked at once (part 18 of
 * "facebook/01").
 */
export async function readConversation(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>, way: ChatWay = FROM_THE_LIST): Promise<Record<string, unknown>> {
  const target = await way.find(ctx, input)
  const { match, chat } = target
  const chatId = chat?.id ?? null
  const opened = await way.open(ctx, kit, target)
  const left = screenTexts(opened.screen).some((line) => kit.app.theyLeft?.(line, match.theirName) ?? false)
  const seen = seenWords(opened.screen, findNode(opened.screen, kit.app.words.messageInput), kit.app)
  const bubbles = await readWholeConversation(kit, opened, match.theirName)
  const saved = await saveConversation(match.id, bubbles, ctx.db, ctx.now(), chatId)
  if (seen) await markSeen(match.id, chatId, seen, ctx.db)
  const photos = await openTheirPhotos(ctx, kit, target)
  await kit.leaveChat()
  if (left) await markTheyLeft(match.id, ctx.db, ctx.now())
  return { matchId: match.id, ...(chatId ? { chatId } : {}), messages: bubbles.length, newFromThem: saved.newFromThem, theyLeft: left, ...(photos ? { photos } : {}) }
}

/** At most this many of their photos are opened on one read. The rest are left as "Sent a photo". */
const PHOTOS_A_READ = 3

/**
 * Opens the photos they sent (part 37 of "features/12") that Date has only as
 * "Sent a photo", and keeps each as a card's photo is kept, encrypted. Only
 * the ones at the foot of the chat, where a new one is. One that will not open
 * is left as it was: the words were read, which is what the walk is for.
 */
async function openTheirPhotos(ctx: WalkContext, kit: WalkKit, { match, chat }: ChatTarget): Promise<number> {
  const waiting = await photosToOpen(match.id, chat?.id ?? null, ctx.db)
  if (!waiting.length) return 0
  let opened = 0
  // The read scrolled up; the newest messages are at the foot.
  let seen = await kit.read()
  for (let scrolls = 0; scrolls < MAX_CHAT_SCROLLS; scrolls += 1) {
    const lower = await kit.scroll(seen, "up", 400)
    const same = sameBubbles(bubblesOn(kit, lower), bubblesOn(kit, seen))
    seen = lower
    if (same) break
  }
  const shown = bubblesOn(kit, seen).filter((bubble) => bubble.direction === "in" && bubble.kind === "photo" && bubble.at)
  // The newest photo on screen is the newest one waiting, and so on upwards.
  const pairs = shown.reverse().slice(0, PHOTOS_A_READ).flatMap((bubble, index) => (waiting[index] ? [{ at: bubble.at!, messageId: waiting[index] }] : []))
  for (const { at, messageId } of pairs) {
    const photo = await kit.tapAt((at[0] + at[2]) / 2, (at[1] + at[3]) / 2, 1_400)
    // Still in the chat: the tap opened nothing.
    if (kit.has(photo, kit.app.words.messageInput)) continue
    if (photo.shot) {
      await keepChatPhoto(messageId, await keepPicture(ctx.phone.userId, photo.shot, "photo", ctx.db, ctx.now()), ctx.db)
      opened += 1
    }
    await kit.back(700)
  }
  return opened
}

const bubblesOn = (kit: WalkKit, seen: Seen) => readBubbles(seen.screen, findNode(seen.screen, kit.app.words.messageInput), kit.app)

/** Reads the profile open on the phone to its end, the way its app lays one out. */
type ProfileReader = (ctx: WalkContext, kit: WalkKit, opened: Seen, theirName: string) => Promise<CardRecord>

/**
 * Reads a match's profile from their chat (part 15 of "features/10"), for a
 * chat Date holds no card for: opens the conversation, opens the profile from
 * its top, reads it as a card is read, and backs out to the chat list. The
 * screen after the tap has to be a profile with their name on it, or nothing
 * is read.
 */
export async function readMatchProfile(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>, read: ProfileReader): Promise<Record<string, unknown>> {
  const match = await matchFor(ctx, input)
  if (match.profileId) return { matchId: match.id, profileId: match.profileId }
  const opened = await openConversation(kit, match)
  const way = kit.find(opened, kit.app.words.chatProfile) ?? conversationHeader(opened, match.theirName)
  const seen = way ? await kit.tap(way, 1_200) : opened
  const shown = nameAndAge(screenTexts(seen.screen))
  if (kit.has(seen, kit.app.words.messageInput) || shown?.name.toLowerCase() !== match.theirName.toLowerCase()) {
    throw new WalkError(`Could not open ${match.theirName}'s profile from the chat on ${kit.app.appName}. The words for it may have changed.`, seen.shot)
  }
  const card = await read(ctx, kit, seen, match.theirName)
  const profileId = await saveProfileFromChat(
    match.id,
    { userId: ctx.phone.userId, workspaceId: ctx.phone.workspaceId, phoneId: ctx.phone.id, accountId: ctx.phone.accountId },
    card,
    ctx.db,
    ctx.now()
  )
  // Back out of the profile and the chat, never further than the chat list.
  let after = await kit.back(800)
  for (let tries = 0; tries < 2 && !onChatList(kit.app, after.screen); tries += 1) after = await kit.back(700)
  return { matchId: match.id, profileId, photos: card.photoIds.length }
}

/**
 * Types one message into a conversation and taps Send, or the few short ones
 * of one answer, one after another. Before each it looks whether they wrote
 * again. A message was written down before this started, so it is never tried twice. Once Send is
 * tapped the message is "unsure" until it shows in the chat; anything that
 * goes wrong after that tap leaves it unsure, for the next read of the chat
 * to settle, because it may well have gone.
 */
export async function sendMessage(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>, way: ChatWay = FROM_THE_LIST): Promise<Record<string, unknown>> {
  const target = await way.find(ctx, input)
  const { match, chat } = target
  const ids = messageIdsOf(input)
  const written = ids.length ? await ctx.db.select().from(dateMessages).where(and(inArray(dateMessages.id, ids), eq(dateMessages.matchId, match.id))) : []
  const messages = ids.flatMap((id) => written.find((message) => message.id === id) ?? [])
  if (!messages.length || messages.some((message) => message.chatId !== (chat?.id ?? null))) throw new WalkError("That message is gone.")
  if (messages[0].status !== "sending") throw new WalkError("That message is not waiting to be sent, so it was not sent again.")

  let sent = 0
  try {
    let seen = await way.open(ctx, kit, target)
    for (const message of messages) {
      if (message.status !== "sending") continue
      // The short messages of one answer follow each other as a person's do.
      if (sent) seen = await kit.read(betweenBursts(message.id))
      const news = await lookForNews(ctx, kit, seen, target)
      if (news && (news.fromThem || message.sentBy === "ai")) return await heldBack(ctx, target, messages.slice(messages.indexOf(message)), news, sent)
      seen = await typeAndSend(ctx, kit, seen, message)
      sent += 1
    }
    await kit.leaveChat()
    return { matchId: match.id, messageId: messages[0].id, sent: true, ...(messages.length > 1 ? { messages: sent } : {}) }
  } catch (error) {
    // Before Send was tapped nothing went out: it is not sent, and may be tried again by hand. A
    // freeze before anything was typed leaves it waiting, for the walk's one restart to send it.
    if (error instanceof FrozenError && !kit.committed) throw error
    const waiting = await ctx.db.select({ id: dateMessages.id }).from(dateMessages).where(and(inArray(dateMessages.id, ids), eq(dateMessages.status, "sending")))
    for (const { id } of waiting) await settleMessage(id, "failed", error instanceof Error ? error.message : "It could not be sent.", ctx.db, ctx.now())
    throw error
  }
}

/** The message a send walk is for, and after it the rest of a short burst. */
export function messageIdsOf(input: Record<string, unknown>): string[] {
  const rest = Array.isArray(input.then) ? input.then : []
  return [input.messageId, ...rest].filter((id): id is string => typeof id === "string" && id !== "")
}

/** Between two short messages, 5 to 20 seconds (part 33 of "features/12"). Worked out from the message, so it varies and a test can say which. */
function betweenBursts(messageId: string): number {
  return 5_000 + (Number.parseInt(sha256Hex(messageId).slice(0, 8), 16) % 15_001)
}

/**
 * Looks at the open chat for anything newer than what Date knew when the
 * message was written (part 5 of "features/12"), and keeps it. Null when
 * nothing is new.
 */
async function lookForNews(ctx: WalkContext, kit: WalkKit, seen: Seen, { match, chat }: ChatTarget): Promise<{ fromThem: boolean } | null> {
  const chatId = chat?.id ?? null
  const view = bubblesOn(kit, seen)
  let added = await addToConversation(match.id, view, ctx.db, ctx.now(), chatId)
  // What is on the screen does not follow on from what Date has, so more than a screenful is new.
  if (!added) added = await saveConversation(match.id, await readWholeConversation(kit, seen, match.theirName), ctx.db, ctx.now(), chatId)
  if (added.newFromThem) return { fromThem: true }
  return added.wroteThemselves ? { fromThem: false } : null
}

/**
 * They wrote again before the message was typed, so nothing is typed. The AI's
 * message is taken away and the next pass drafts an answer to what they said
 * now; the member's own is kept as not sent, for them to read theirs first.
 */
async function heldBack(ctx: WalkContext, { match }: ChatTarget, rest: Array<typeof dateMessages.$inferSelect>, news: { fromThem: boolean }, sent: number): Promise<Record<string, unknown>> {
  const [mine, ai] = [rest.filter((message) => message.sentBy !== "ai"), rest.filter((message) => message.sentBy === "ai")]
  await withdrawMessages(ai.map((message) => message.id), ctx.db)
  for (const message of mine) await settleMessage(message.id, "failed", `${match.theirName} wrote again before this was typed. Read it first, then send yours if it still fits.`, ctx.db, ctx.now())
  return { matchId: match.id, messageId: rest[0].id, sent: false, messages: sent, ...(news.fromThem ? { theyWroteAgain: true } : { youWroteYourself: true }) }
}

/** Types one message in the open chat, taps Send, and sees it in the chat. */
async function typeAndSend(ctx: WalkContext, kit: WalkKit, opened: Seen, message: typeof dateMessages.$inferSelect): Promise<Seen> {
  const box = kit.need(opened, kit.app.words.messageInput, "the message box")
  const typed = await kit.type(box, message.text)
  const filled = typed.screen.nodes.find((node) => node.edit && node.text.trim() === message.text.trim())
  if (!filled) throw new WalkError(`The words did not go into ${kit.app.appName}'s message box. Nothing was sent.`, typed.shot)
  const button = kit.need(typed, kit.app.words.send, "the Send button")
  // From the moment Send is tapped it may have gone, so it is never tried again.
  await settleMessage(message.id, "unsure", "", ctx.db, ctx.now())
  const after = await kit.tap(button, 1_500)
  const lastOurs = [...bubblesOn(kit, after)].reverse().find((bubble) => bubble.direction === "out")
  if (!lastOurs || !(lastOurs.text.trim() === message.text.trim() || nearlySame(message.text, lastOurs.text))) {
    throw new WalkError("Send was tapped but the message did not show in the chat yet. The next read of this chat will say whether it went.", after.shot)
  }
  await settleMessage(message.id, "sent", "", ctx.db, ctx.now())
  return after
}

/** Unmatches one person through the app's own menu and its confirm. */
export async function unmatch(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const match = await matchFor(ctx, input)
  const opened = await openConversation(kit, match)
  const menu = await kit.tap(kit.need(opened, kit.app.words.chatMenu, "the conversation's menu"), 900)
  await confirmUnmatch(kit, menu, match.theirName)
  await endDatingChat(match.id, "member", ctx.db, ctx.now())
  return { matchId: match.id, unmatched: true }
}

/**
 * From a conversation's menu: Unmatch, its confirm, and a check that the
 * conversation has gone. Facebook's report (`src/server/facebook/walks/index.ts`)
 * ends here too.
 */
export async function confirmUnmatch(kit: WalkKit, menu: Seen, theirName: string): Promise<Seen> {
  const asked = await kit.tap(kit.need(menu, kit.app.words.unmatch, "Unmatch in the menu"), 900)
  const confirm = kit.find(asked, kit.app.words.confirmUnmatch)
  const after = confirm ? await kit.commit(confirm, 1_200) : asked
  if (conversationHeader(after, theirName) && kit.has(after, kit.app.words.messageInput)) {
    throw new WalkError(`${kit.app.appName} still shows the conversation with ${theirName}, so the unmatch may not have gone through.`, after.shot)
  }
  return after
}
