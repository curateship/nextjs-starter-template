import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { ShownThere } from "@/lib/dating/move-check"
import { CHAT_APPS, type ChatApp } from "@/lib/dating/options"
import { requestMember } from "@/server/dating/members"
import {
  addLead,
  backOnDatingApp,
  blockInChatApp,
  itsThem,
  joinStranger,
  moveTo,
  notALead,
  setUpChatApp,
  startNow,
  stayOnDatingApp,
  takeMessageBack,
  testChatApp,
} from "@/server/dating/moves"
import { inWords } from "@/server/dating/words"
import { userPost } from "@/server/guards"

/**
 * The server functions for chats outside the dating app (task "features/12"):
 * setting a chat app up and testing it, Move to and back, a lead added by
 * hand, blocking and taking a message back, and the question about a new
 * number. Every one is behind sign-in, and a lead or a question named from the
 * browser is proved to be the member's in `src/server/dating/moves.ts`.
 */

const id = z.string().min(1).max(40)
const matchInput = z.object({ matchId: id })
const appInput = z.object({ app: z.enum(CHAT_APPS) })
/** A number or username as the member typed it. It is checked for its app on the server. */
const typed = z.string().max(120)

const setUpFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      await setUpChatApp(await requestMember(context.user.id), data.app)
    })
  )

/** Set up a chat app, on the phone the dating apps run on. It writes to nobody until Test it passed. */
export function setUpChatAppNow(app: ChatApp) {
  return setUpFn({ data: { app } })
}

const testFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput.extend({ typed }))
  .handler(async ({ data, context }) => inWords(async () => testChatApp(await requestMember(context.user.id), data.app, data.typed)))

/** Test it: the phone sends one message to the member's own chat and reads it back. */
export function testChatAppNow(app: ChatApp, address: string) {
  return testFn({ data: { app, typed: address } })
}

const moveFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend(appInput.shape).extend({ typed }))
  .handler(async ({ data, context }) => inWords(async () => moveTo(await requestMember(context.user.id), data.matchId, data.app, data.typed)))

/** Move to: the lead's chat goes on in this app. `address` is their number or username, or empty for the one Date has. */
export function moveLeadTo(matchId: string, app: ChatApp, address = "") {
  return moveFn({ data: { matchId, app, typed: address } })
}

const wayFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ way: z.enum(["back", "stay", "start"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.way === "back") await backOnDatingApp(member, data.matchId)
      else if (data.way === "stay") await stayOnDatingApp(member, data.matchId)
      else await startNow(member, data.matchId)
    })
  )

/** Back on Tinder. */
export function moveLeadBack(matchId: string) {
  return wayFn({ data: { matchId, way: "back" } })
}

/** Stay on Tinder: they wanted to move, and the AI answers where the chat is. */
export function keepLeadHere(matchId: string) {
  return wayFn({ data: { matchId, way: "stay" } })
}

/** Start now, after the member answered on their own phone. */
export function letAiStartNow(matchId: string) {
  return wayFn({ data: { matchId, way: "start" } })
}

const addFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput.extend({ name: z.string().max(120), address: typed, about: z.string().max(1_000) }))
  .handler(async ({ data, context }) => inWords(async () => addLead(await requestMember(context.user.id), data)))

/** Add a lead the member met somewhere else. Gives back their chat's id, to open it. */
export function addLeadByHand(lead: { name: string; app: ChatApp; address: string; about: string }) {
  return addFn({ data: lead })
}

const blockFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend(appInput.shape))
  .handler(async ({ data, context }) => inWords(async () => blockInChatApp(await requestMember(context.user.id), data.matchId, data.app)))

/** Block on WhatsApp, after the confirm. */
export function blockLead(matchId: string, app: ChatApp) {
  return blockFn({ data: { matchId, app } })
}

const itsThemFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    matchInput.extend({ seen: z.array(z.object({ chatId: id, address: z.string().max(80), shownName: z.string().max(160), shownPhotoId: z.string().max(40).nullable() })).min(1).max(CHAT_APPS.length) })
  )
  .handler(async ({ data, context }) => inWords(async () => itsThem(await requestMember(context.user.id), data.matchId, data.seen)))

/** "It's them" on the warning about who a chat app shows, with what the member was looking at. */
export function sayItsThem(matchId: string, seen: Array<ShownThere & { chatId: string }>) {
  return itsThemFn({ data: { matchId, seen } })
}

const takeBackFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ messageId: id }))
  .handler(async ({ data, context }) => inWords(async () => takeMessageBack(await requestMember(context.user.id), data.matchId, data.messageId)))

/** Take it back, after the confirm: the phone deletes the message for both. */
export function takeBackMessage(matchId: string, messageId: string) {
  return takeBackFn({ data: { matchId, messageId } })
}

const strangerFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ strangerId: id, matchId: id.nullable(), typed }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.matchId) await joinStranger(member, data.strangerId, data.matchId, data.typed)
      else await notALead(member, data.strangerId)
    })
  )

/** "Yes, it's Noor", or another lead on the list. `address` is their number, when the app showed only a name. */
export function answerStranger(strangerId: string, matchId: string, address = "") {
  return strangerFn({ data: { strangerId, matchId, typed: address } })
}

/** Not a lead: the words are deleted, and Date never asks about that sender again. */
export function strangerIsNoLead(strangerId: string) {
  return strangerFn({ data: { strangerId, matchId: null, typed: "" } })
}
