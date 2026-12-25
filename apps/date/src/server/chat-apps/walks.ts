import { and, eq, isNull } from "drizzle-orm"

import { chatLink, isNumber } from "@/lib/dating/chat-address"
import { appName, CHAT_APP_WORDS, CHAT_APPS, type ChatApp, type WalkKind, HEART } from "@/lib/dating/options"
import { dateAccounts } from "@/server/dating/schema"
import { cropScreenshot, keepPicture, looksSame, pictureBytes } from "@/server/phone/pictures"
import type { AppScreens } from "@/server/tinder/app-screens"
import { dateChats, dateMatches, dateMessages, dateProfiles, dateWalks } from "@/server/tinder/schema"
import { isVisible, type ScreenNode } from "@/server/tinder/screen"
import { nearlySame, settleMessage } from "@/server/tinder/store"
import { readConversation, sendMessage, type ChatTarget, type ChatWay } from "@/server/tinder/walks/chat"
import { labelChecker } from "@/server/tinder/walks/check"
import { WalkError, type Seen, type WalkContext, type WalkKit, type WalkRunner } from "@/server/tinder/walks/kit"
import { readBubbles } from "@/server/tinder/walks/parse"

import { CHAT_WORDS, chatAppScreens } from "./screen-words"

/**
 * The walks of the chat apps (task "features/12", part 5): open a lead's
 * chat, read it, send in it, check the buttons, see that the app is signed
 * in, and the test on the member's own chat.
 *
 * The rule before every one of them (part 3): only a lead's chat. There is no
 * walk here that reads an app's list of chats, a chat is opened by the lead's
 * number, username or saved contact name and no other way, and one whose top
 * line does not show that person is neither read nor typed in. The app is
 * marked `private`, so what the phone sent back during a walk is wiped as it
 * ends (`jobs.ts`).
 */

/** The lead's number or username has no account in this app. */
class NotOnAppError extends WalkError {
  constructor(message: string) {
    super(message)
    this.name = "NotOnAppError"
  }
}

const lower = (text: string) => text.trim().toLowerCase()

/** Words at the top of a chat that say how somebody is, not who. */
const NOT_A_NAME = /^(online|offline|active( now| .+ ago)?|last seen.*|last active.*|typing.*|tap here for .*|business account|mobile|message yourself|back|.{0,2})$/i

/** What the top part of an open chat says, top to bottom: everything written or labelled there, and the first line that can be a name. */
type TopOfChat = { lines: string[]; name: string }

function topOfChat(seen: Seen): TopOfChat {
  const foot = seen.screen.screenHeight * 0.16
  const nodes = seen.screen.nodes.filter((node) => isVisible(node, seen.screen) && node.bounds[3] <= foot && !node.edit)
  return {
    lines: nodes.flatMap((node) => [node.text.trim(), node.desc.trim()]).filter(Boolean),
    // Written, not only labelled: a label up there is a button's, such as "Video call".
    name: nodes.map((node) => node.text.trim()).find((line) => line && !NOT_A_NAME.test(line)) ?? "",
  }
}

/** Whether the top of the open chat is this address: the number however it is written, or the username. */
function showsAddress(lines: string[], app: ChatApp, address: string): boolean {
  return lines.some((line) => (CHAT_APP_WORDS[app].by === "number" ? isNumber(line, address) : lower(line).replace(/^@/, "") === lower(address)))
}

/** Whether the top of the open chat shows this lead: the contact Date saved, their address, a name the member has seen there before, or their first name. */
function showsThem(lines: string[], app: ChatApp, { match, chat }: ChatTarget): boolean {
  const names = [chat?.contactName, chat?.shownName, match.theirName].filter((name): name is string => Boolean(name?.trim())).map(lower)
  return showsAddress(lines, app, chat?.address ?? "") || lines.some((line) => names.some((name) => lower(line) === name || lower(line).startsWith(`${name} `)))
}

/** Opens a chat from its link and answers the app's question on the way. Null when the link opened no chat. */
async function openByLink(kit: WalkKit, app: ChatApp, address: string, who: string): Promise<Seen | null> {
  const words = CHAT_WORDS[app]
  let seen = await kit.openLink(chatLink(app, address))
  for (let tries = 0; tries < 2 && !kit.has(seen, words.messageInput); tries += 1) {
    const lines = seen.screen.nodes.filter((node) => isVisible(node, seen.screen)).flatMap((node) => [node.text, node.desc])
    if (lines.some((line) => words.notOnApp.some((pattern) => pattern.test(line)))) throw new NotOnAppError(`${who} is not on ${appName(app)}.`)
    const goOn = words.goOn ? kit.find(seen, words.goOn) : null
    if (!goOn) break
    seen = await kit.tap(goOn, 1_600)
  }
  return kit.has(seen, words.messageInput) ? seen : null
}

/** The app's own search, for a contact Date saved, when the link opened nothing. Only a result with exactly that name is tapped. */
async function openBySearch(kit: WalkKit, app: ChatApp, contactName: string): Promise<Seen | null> {
  const { search } = CHAT_WORDS[app]
  if (!search || !contactName) return null
  const opened = await kit.openApp()
  const way = kit.find(opened, search.open)
  if (!way) return null
  const asked = await kit.tap(way, 900)
  const box = kit.find(asked, search.box) ?? asked.screen.nodes.find((node) => node.edit) ?? null
  if (!box) return null
  const found = await kit.search(box, contactName)
  const row = found.screen.nodes.find((node) => isVisible(node, found.screen) && !node.edit && lower(node.text) === lower(contactName))
  if (!row) return null
  const chat = await kit.tap(row, 1_200)
  return kit.has(chat, CHAT_WORDS[app].messageInput) ? chat : null
}

function chatWay(app: ChatApp): ChatWay {
  return {
    async find(ctx, input) {
      const id = typeof input.chatId === "string" ? input.chatId : ""
      const matchId = typeof input.matchId === "string" ? input.matchId : ""
      const [row] = await ctx.db
        .select({ match: dateMatches, chat: dateChats })
        .from(dateChats)
        .innerJoin(dateMatches, eq(dateMatches.id, dateChats.matchId))
        .where(and(eq(dateChats.id, id), eq(dateChats.matchId, matchId), eq(dateChats.accountId, ctx.phone.accountId)))
        .limit(1)
      if (!row) throw new WalkError("That chat is gone.")
      if (row.chat.blockedAt) throw new WalkError(`You blocked ${row.match.theirName} on ${appName(app)}.`)
      return row
    },
    async open(ctx, kit, target) {
      const { match, chat } = target
      if (!chat) throw new WalkError("That chat is gone.")
      const byLink = await openByLink(kit, app, chat.address, match.theirName)
      const opened = byLink ?? (await openBySearch(kit, app, chat.contactName))
      if (!opened) throw new WalkError(`Could not open the chat with ${match.theirName} on ${appName(app)}. The link opened no chat${chat.contactName ? ", and the search did not find the contact" : ""}.`)
      const { lines, name } = topOfChat(opened)
      if (showsThem(lines, app, target)) {
        if (byLink) {
          await rememberShown(ctx, app, target, name)
          await keepShownPhoto(ctx, kit, app, target, opened)
        }
        return opened
      }
      // Their own number opened a chat with another name on it. The member sees the name on the lead, and a second Send goes there.
      if (byLink && name) await ctx.db.update(dateChats).set({ shownName: name.slice(0, 160) }).where(eq(dateChats.id, chat.id))
      throw new WalkError(
        byLink && name
          ? `${appName(app)} shows ${name} for this number, not ${match.theirName}. Nothing was read or typed. If it is them, send it again.`
          : `Opened a chat on ${appName(app)}, but it is not ${match.theirName}'s. Nothing was read or typed in it.`
      )
    },
  }
}

/** Their own name for themselves in this app, for the check after the move (part 16). The contact's name and the number are ours, so neither is kept. */
async function rememberShown(ctx: WalkContext, app: ChatApp, { match, chat }: ChatTarget, name: string): Promise<void> {
  if (!chat || chat.shownName || showsAddress([name], app, chat.address) || lower(name) === lower(chat.contactName)) return
  if (name && lower(name).startsWith(lower(match.theirName))) await ctx.db.update(dateChats).set({ shownName: name.slice(0, 160) }).where(eq(dateChats.id, chat.id))
}

/**
 * Their picture in this app, for the member to judge beside their card (part
 * 16), and whether it is one of the card's own photos. Cut from the top of the
 * chat, once. No face is ever compared: it is the same picture or it is not.
 */
async function keepShownPhoto(ctx: WalkContext, kit: WalkKit, app: ChatApp, { match, chat }: ChatTarget, opened: Seen): Promise<void> {
  const box = CHAT_WORDS[app].headerPhoto
  const at = box && !chat?.shownPhotoId ? kit.find(opened, box) : null
  if (!chat || !at || !opened.shot) return
  const shown = await cropScreenshot(opened.shot, at.bounds, opened.screen.screenWidth)
  const [card] = match.profileId ? await ctx.db.select({ photoIds: dateProfiles.photoIds }).from(dateProfiles).where(eq(dateProfiles.id, match.profileId)).limit(1) : []
  const photos = (await Promise.all((card?.photoIds ?? []).map((id) => pictureBytes(ctx.phone.userId, id, ctx.db)))).filter((photo) => photo !== null)
  const same = photos.length ? (await Promise.all(photos.map((photo) => looksSame(shown, photo)))).includes(true) : null
  await ctx.db
    .update(dateChats)
    .set({ shownPhotoId: await keepPicture(ctx.phone.userId, shown, "photo", ctx.db, ctx.now()), shownPhotoSame: same })
    .where(eq(dateChats.id, chat.id))
}

/** Marks a lead who is not on the app, so the next app is tried (part 15). */
async function notingWhoIsMissing(ctx: WalkContext, input: Record<string, unknown>, job: () => Promise<Record<string, unknown>>): Promise<Record<string, unknown>> {
  try {
    return await job()
  } catch (error) {
    if (error instanceof NotOnAppError && typeof input.chatId === "string") {
      await ctx.db.update(dateChats).set({ unreachableAt: ctx.now(), updatedAt: ctx.now() }).where(and(eq(dateChats.id, input.chatId), eq(dateChats.accountId, ctx.phone.accountId)))
    }
    throw error
  }
}

/** What the test types into the member's own chat. */
export function testWords(at: Date): string {
  return `Date test ${at.toISOString().slice(0, 19).replace("T", " ")}`
}

/** How the apps head a chat with yourself. */
const OWN_CHAT = /(\((you|bạn)\)|^you$|^bạn$|^message yourself$|^my notes$|^saved messages$|^my documents$|^cloud của tôi$|^my cloud$)/i

/**
 * Part 6 of "features/12": a message to the member's own chat, or to a number
 * or username they typed for it, read back in the chat. Until it passed, the
 * app writes to no lead.
 */
async function testChat(ctx: WalkContext, kit: WalkKit, app: ChatApp, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const opened = await openTestChat(kit, app, input)
  const words = testWords(ctx.now())
  const typed = await kit.type(kit.need(opened, kit.app.words.messageInput, "the message box"), words)
  if (!typed.screen.nodes.some((node) => node.edit && node.text.trim() === words)) throw new WalkError(`The words did not go into ${appName(app)}'s message box. Nothing was sent.`)
  const after = await kit.tap(kit.need(typed, kit.app.words.send, "the Send button"), 1_800)
  const read = readBubbles(after.screen, kit.find(after, kit.app.words.messageInput), kit.app).some((bubble) => bubble.text.trim() === words)
  if (!read) throw new WalkError("Send was tapped, but the test message did not show in the chat. Look at the phone, then try again.")
  await kit.leaveChat()
  return { tested: true, version: typeof input.version === "string" ? input.version : "" }
}

async function openTestChat(kit: WalkKit, app: ChatApp, input: Record<string, unknown>): Promise<Seen> {
  const address = typeof input.address === "string" ? input.address : ""
  if (!address) throw new WalkError(`Type the number or username the test on ${appName(app)} goes to first.`)
  const opened = await openByLink(kit, app, address, address)
  if (!opened) throw new WalkError(`The link to ${address} opened no chat on ${appName(app)}.`)
  const { lines } = topOfChat(opened)
  if (!showsAddress(lines, app, address) && !lines.some((line) => OWN_CHAT.test(line))) {
    throw new WalkError(`The chat that opened does not show ${address} at the top, so nothing was typed. If that number is a contact on the phone, use one that is not.`)
  }
  return opened
}

/** The check after an update, in the chat the test uses: the message box and the menu. Send shows only once something is typed, so the next message proves it. */
async function checkLabels(kit: WalkKit, app: ChatApp, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const checker = labelChecker(kit, typeof input.version === "string" ? input.version : "")
  const seen = await kit.openLink(chatLink(app, typeof input.address === "string" ? input.address : ""))
  checker.look(seen, ["message_box", "chat_menu"])
  return checker.finish(["the test chat"])
}

/** A bubble of the open chat with these words, for a finger to be held on. */
function bubbleOf(seen: Seen, kit: WalkKit, direction: "in" | "out", text: string): ScreenNode | null {
  const found = readBubbles(seen.screen, kit.find(seen, kit.app.words.messageInput), kit.app).filter((bubble) => bubble.direction === direction && (bubble.text.trim() === text.trim() || nearlySame(text, bubble.text)))
  const at = found.at(-1)?.at
  return at ? (seen.screen.nodes.find((node) => node.bounds === at) ?? null) : null
}

async function messageIn(ctx: WalkContext, target: ChatTarget, input: Record<string, unknown>, direction: "in" | "out") {
  const id = typeof input.messageId === "string" ? input.messageId : ""
  const [message] = await ctx.db
    .select()
    .from(dateMessages)
    .where(and(eq(dateMessages.id, id), eq(dateMessages.matchId, target.match.id), eq(dateMessages.chatId, target.chat!.id), eq(dateMessages.direction, direction)))
    .limit(1)
  if (!message) throw new WalkError("That message is gone.")
  return message
}

/** Part 30: deletes one of our messages for both. */
async function takeBack(ctx: WalkContext, kit: WalkKit, app: ChatApp, input: Record<string, unknown>, way: ChatWay): Promise<Record<string, unknown>> {
  const steps = CHAT_WORDS[app].takeBack
  if (!steps) throw new WalkError(`${appName(app)} can't take a message back.`)
  const target = await way.find(ctx, input)
  const message = await messageIn(ctx, target, input, "out")
  const opened = await way.open(ctx, kit, target)
  const bubble = bubbleOf(opened, kit, "out", message.text)
  if (!bubble) throw new WalkError("That message is not on the last screen of the chat any more, so it was left alone.")
  const held = await kit.hold(bubble)
  let asked = await kit.tap(kit.need(held, steps.remove, "Delete"), 900)
  if (steps.forBoth) {
    const forBoth = kit.find(asked, steps.forBoth)
    // Deleting it here only would leave it on their phone and tell the member otherwise.
    if (!forBoth) throw new WalkError(`${appName(app)} no longer offers to delete this message for both. It may be too old. It was left alone.`)
    asked = steps.confirm ? await kit.tap(forBoth, 700) : await kit.commit(forBoth, 1_200)
  }
  const confirm = steps.confirm ? kit.find(asked, steps.confirm) : null
  const after = confirm ? await kit.commit(confirm, 1_200) : asked
  if (bubbleOf(after, kit, "out", message.text)) throw new WalkError("The message is still in the chat, so it may not have been taken back.")
  await ctx.db.update(dateMessages).set({ takenBackAt: ctx.now() }).where(eq(dateMessages.id, message.id))
  await kit.leaveChat()
  return { matchId: target.match.id, takenBack: true }
}

/** Part 40: a heart on a message of theirs. */
async function react(ctx: WalkContext, kit: WalkKit, app: ChatApp, input: Record<string, unknown>, way: ChatWay): Promise<Record<string, unknown>> {
  const { heart } = CHAT_WORDS[app]
  if (!heart) throw new WalkError(`${appName(app)} has no reactions.`)
  const target = await way.find(ctx, input)
  const message = await messageIn(ctx, target, input, "in")
  const opened = await way.open(ctx, kit, target)
  const bubble = bubbleOf(opened, kit, "in", message.text)
  if (!bubble) throw new WalkError("That message is not on the last screen of the chat any more, so nothing was done.")
  const held = await kit.hold(bubble)
  await kit.commit(kit.need(held, heart, "the heart"), 1_000)
  await ctx.db.update(dateMessages).set({ reaction: HEART }).where(eq(dateMessages.id, message.id))
  await kit.leaveChat()
  return { matchId: target.match.id, reacted: true }
}

/** Part 17: blocks them, on the member's own click only. */
async function block(ctx: WalkContext, kit: WalkKit, app: ChatApp, input: Record<string, unknown>, way: ChatWay): Promise<Record<string, unknown>> {
  const target = await way.find(ctx, input)
  const words = CHAT_WORDS[app].block
  const opened = await way.open(ctx, kit, target)
  let menu = await kit.tap(kit.need(opened, kit.app.words.chatMenu, "the conversation's menu"), 900)
  // Block is often a screen further, under More, or at the foot of the chat's own page.
  const more = kit.find(menu, words.menu) ? null : kit.find(menu, { text: [/^more$/i] })
  if (more) menu = await kit.tap(more, 700)
  for (let scrolls = 0; scrolls < 3 && !kit.has(menu, words.menu); scrolls += 1) menu = await kit.scroll(menu, "up")
  const asked = await kit.tap(kit.need(menu, words.menu, "Block"), 900)
  const confirm = kit.find(asked, words.confirm)
  // Only the app's own question, answered, makes it a block. Without it nobody can say, so the lead is not marked.
  if (!confirm) throw new WalkError(`${appName(app)} did not ask to confirm the block, so ${target.match.theirName} may not be blocked. Look at the phone, then try again.`)
  await kit.commit(confirm, 1_200)
  await ctx.db.update(dateChats).set({ blockedAt: ctx.now(), updatedAt: ctx.now() }).where(eq(dateChats.id, target.chat!.id))
  return { matchId: target.match.id, blocked: true }
}

/** Part 59: a photo of the member's, shared into the chat by the phone, which deletes its copy after. */
async function sendPhoto(ctx: WalkContext, kit: WalkKit, app: ChatApp, input: Record<string, unknown>, way: ChatWay): Promise<Record<string, unknown>> {
  const target = await way.find(ctx, input)
  const message = await messageIn(ctx, target, input, "out")
  if (message.status !== "sending" || !message.photoId) throw new WalkError("That photo is not waiting to be sent, so it was not sent again.")
  try {
    let seen = await kit.sharePhoto({ photo: message.photoId, address: target.chat!.address })
    // The app asks who it is for: only a row with exactly their contact name is picked.
    const names = [target.chat!.contactName, target.chat!.shownName].filter(Boolean).map(lower)
    const row = seen.screen.nodes.find((node) => isVisible(node, seen.screen) && names.includes(lower(node.text)))
    if (row) seen = await kit.tap(row, 900)
    const lines = seen.screen.nodes.filter((node) => isVisible(node, seen.screen)).flatMap((node) => [node.text.trim(), node.desc.trim()]).filter(Boolean)
    if (!showsThem(lines, app, target)) throw new WalkError(`${appName(app)} did not show ${target.match.theirName} for the photo, so it was not sent.`)
    const send = kit.need(seen, kit.app.words.send, "the Send button")
    const [still] = await ctx.db.update(dateMessages).set({ status: "unsure" }).where(and(eq(dateMessages.id, message.id), eq(dateMessages.status, "sending"))).returning({ id: dateMessages.id })
    if (!still) throw new WalkError("That photo is not waiting to be sent any more.")
    await kit.commit(send, 2_500)
    await settleMessage(message.id, "sent", "", ctx.db, ctx.now())
    return { matchId: target.match.id, sent: true }
  } catch (error) {
    await ctx.db.update(dateMessages).set({ status: "failed", error: error instanceof Error ? error.message : "It could not be sent." }).where(and(eq(dateMessages.id, message.id), eq(dateMessages.status, "sending")))
    throw error
  }
}

/** At most this many names are tried, "Noor (Tinder)" to "Noor 9 (Tinder)". */
const CONTACT_TRIES = 9

/** The name a lead is saved under: "Noor (Tinder)", and a second Noor "Noor 2 (Tinder)". */
function contactNameOf(theirName: string, from: string, turn: number): string {
  return `${theirName}${turn > 1 ? ` ${turn}` : ""} (${from})`.slice(0, 160)
}

/**
 * Part 14: the phone saves them as a contact. A name it has already is never
 * touched, because Date changes no contact it did not make: the next number
 * is tried.
 */
async function saveContact(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>, way: ChatWay): Promise<Record<string, unknown>> {
  const { match, chat } = await way.find(ctx, input)
  if (!chat || chat.contactName) return { matchId: match.id, saved: Boolean(chat?.contactName) }
  const [home] = await ctx.db.select({ app: dateAccounts.app }).from(dateAccounts).where(eq(dateAccounts.id, match.accountId)).limit(1)
  const from = appName(match.fromApp ?? home?.app ?? chat.app)
  for (let turn = 1; turn <= CONTACT_TRIES; turn += 1) {
    const name = contactNameOf(match.theirName, from, turn)
    const answer = await kit.ask("save-contact", { name, number: chat.address })
    if (answer.taken === true) continue
    if (answer.saved !== true) break
    // One contact for the number, whichever app the lead is in.
    await ctx.db.update(dateChats).set({ contactName: name, contactSavedAt: ctx.now(), updatedAt: ctx.now() }).where(and(eq(dateChats.matchId, match.id), eq(dateChats.address, chat.address), isNull(dateChats.contactSavedAt)))
    return { matchId: match.id, saved: true }
  }
  throw new WalkError(`The phone could not save ${match.theirName} as a contact.`)
}

/** Part 61: the contact Date made goes with the person. The walk's own row forgets the name too, so nothing here can be read after it. */
async function deleteContact(ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { deleted } = await kit.ask("delete-contact", { name: String(input.name ?? "") })
  await ctx.db.update(dateWalks).set({ input: {} }).where(eq(dateWalks.id, ctx.walkId))
  return { deleted: deleted === true }
}

function walksOf(app: ChatApp): Partial<Record<WalkKind, WalkRunner>> {
  const way = chatWay(app)
  const words = CHAT_WORDS[app]
  return {
    "who-is-signed-in": async (_ctx, kit) => {
      // The stop screens are looked for as it opens. The list of chats it may open on is not read.
      await kit.openApp()
      return { signedIn: true }
    },
    "read-conversation": (ctx, kit, input) => notingWhoIsMissing(ctx, input, () => readConversation(ctx, kit, input, way)),
    "send-message": (ctx, kit, input) => notingWhoIsMissing(ctx, input, () => sendMessage(ctx, kit, input, way)),
    "check-labels": (_ctx, kit, input) => checkLabels(kit, app, input),
    "test-chat": (ctx, kit, input) => testChat(ctx, kit, app, input),
    block: (ctx, kit, input) => block(ctx, kit, app, input, way),
    "send-photo": (ctx, kit, input) => sendPhoto(ctx, kit, app, input, way),
    ...(words.takeBack ? { "take-back": (ctx, kit, input) => takeBack(ctx, kit, app, input, way) } : {}),
    ...(words.heart ? { react: (ctx, kit, input) => react(ctx, kit, app, input, way) } : {}),
    ...(CHAT_APP_WORDS[app].by === "number"
      ? {
          "save-contact": (ctx: WalkContext, kit: WalkKit, input: Record<string, unknown>) => saveContact(ctx, kit, input, way),
          "delete-contact": deleteContact,
        }
      : {}),
  }
}

export const CHAT_APP_WALKS = Object.fromEntries(CHAT_APPS.map((app) => [app, { screens: chatAppScreens(app, appName(app)), walks: walksOf(app) }])) as Record<
  ChatApp,
  { screens: AppScreens; walks: Partial<Record<WalkKind, WalkRunner>> }
>

/** Whether the app can delete a message for both. */
export function canTakeBack(app: ChatApp): boolean {
  return Boolean(CHAT_WORDS[app].takeBack)
}
