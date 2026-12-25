import { createServerFn } from "@tanstack/react-start"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { DATING_APPS, MATCHED_SOURCES, noPhoneWords, swipedWord, type DatingApp } from "@/lib/dating/options"
import { listAccounts, ownApp } from "@/server/dating/accounts"
import { draftReply, reviewOwnProfile, sameKindAgain, scoreCard } from "@/server/dating/ai"
import { loadDashboard, loadProfileDetail, onSecondLook, type DatingDashboard, type ProfileDetail } from "@/server/dating/dashboard"
import { loadMatchDetail, markMatchSeen, type MatchDetail } from "@/server/dating/lead-detail"
import { requestMember } from "@/server/dating/members"
import { ownCard, ownMatch } from "@/server/dating/owned"
import { answerSamePerson, separatePerson } from "@/server/dating/same-people"
import { placeAccount, placeFor } from "@/server/dating/places"
import { sendFromMember, sendHeart, sendWaitingNow, takeBackWaiting } from "@/server/dating/send"
import { addToAboutMe, readDatingRules } from "@/server/dating/settings"
import { startLoop, stopLoopByHand } from "@/server/dating/worker"
import { inWords } from "@/server/dating/words"
import { db } from "@/server/db"
import { userGet, userPost } from "@/server/guards"
import { queueWalk } from "@/server/tinder/jobs"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"

/**
 * The Dating dashboard's server functions. Every one is behind sign-in and
 * acts only on the member's own cards, chats and apps on this site, each
 * proved to be theirs here. What works a whole app, such as Start swiping, is
 * told which. Buttons on a sample card or conversation are refused here, so
 * nothing about a sample can ever reach a phone or the AI.
 */

export type { DatingDashboard, MatchDetail, ProfileDetail }

const SAMPLE_WORDS = "This is a sample, so nothing was sent to a phone."

const cardInput = z.object({ profileId: z.string().min(1).max(40) })
const matchInput = z.object({ matchId: z.string().min(1).max(40) })
/** One of a lead's chats: a chat app's by its id, or null for the dating app's own. */
const chatInput = matchInput.extend({ chatId: z.string().min(1).max(40).nullable() })
const appInput = z.object({ app: z.enum(DATING_APPS) })

const loadDashboardFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<DatingDashboard> =>
    inWords(async () => loadDashboard(await requestMember(context.user.id)))
  )

export function loadDatingDashboard() {
  return loadDashboardFn()
}

const loadProfileFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(cardInput)
  .handler(async ({ data, context }): Promise<ProfileDetail> => inWords(async () => loadProfileDetail(await requestMember(context.user.id), data.profileId)))

export function loadDatingProfile(profileId: string) {
  return loadProfileFn({ data: { profileId } })
}

const loadMatchFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(matchInput)
  .handler(async ({ data, context }): Promise<MatchDetail> => inWords(async () => loadMatchDetail(await requestMember(context.user.id), data.matchId)))

export function loadDatingMatch(matchId: string) {
  return loadMatchFn({ data: { matchId } })
}

const markSeenFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(chatInput)
  .handler(async ({ data, context }) => inWords(async () => markMatchSeen(await requestMember(context.user.id), data.matchId, data.chatId)))

export function markDatingMatchSeen(matchId: string, chatId: string | null) {
  return markSeenFn({ data: { matchId, chatId } })
}

const swipeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cardInput.extend({ decision: z.enum(["like", "pass"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const card = await ownCard(await requestMember(context.user.id), data.profileId)
      if (card.sample) throw new Error(SAMPLE_WORDS)
      if (card.swipe !== "none") throw new Error(`${card.name} was already ${swipedWord(card.swipe)}.`)
      // Facebook's weekly surprise match, and a card read from a chat, is a match already, never swiped.
      if (MATCHED_SOURCES.includes(card.source)) throw new Error(`${card.name} is your match already. Write to them in the chat.`)
      if (!card.phoneId) throw new Error("No phone read this card, so it cannot be swiped.")
      await queueWalk({ userId: context.user.id, accountId: card.accountId, phoneId: card.phoneId, kind: data.decision, input: { profileId: card.id }, askedBy: "member" })
    })
  )

/** Like or Pass on the dashboard: the phone swipes once it has checked the same card is in front. */
export function swipeCard(profileId: string, decision: "like" | "pass") {
  return swipeFn({ data: { profileId, decision } })
}

/** Puts one of the member's own walks on the list of the phone an app runs on. */
async function memberWalk(userId: string, app: DatingApp, kind: "read-card" | "read-matches" | "read-own-profile") {
  const account = await ownApp(await requestMember(userId), app)
  if (!account.phoneId) throw new Error(noPhoneWords(app))
  await queueWalk({ userId, accountId: account.id, phoneId: account.phoneId, kind, askedBy: "member" })
}

const readCardFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(() => memberWalk(context.user.id, data.app, "read-card")))

/** Read the card in front on one app: the phone reads it, and the AI scores it on the next pass. */
export function readCardInFront(app: DatingApp) {
  return readCardFn({ data: { app } })
}

const readMatchesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(() => memberWalk(context.user.id, data.app, "read-matches")))

/** Reads one app's chat list now, and then every conversation with something new in it. */
export function readMatchesNow(app: DatingApp) {
  return readMatchesFn({ data: { app } })
}

const readOwnFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => inWords(() => memberWalk(context.user.id, "tinder", "read-own-profile")))

/** Reads the member's own profile on Tinder, the one app Date reads it on. The AI reviews it on the next pass. */
export function readMyProfile() {
  return readOwnFn()
}

const readChatFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(chatInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      const place = await placeFor(match, data.chatId)
      const account = await placeAccount(place)
      if (!account.phoneId) throw new Error(noPhoneWords(account.app))
      if (!place.chat && match.unmatchedAt) throw new Error(`You already unmatched ${match.theirName}.`)
      await queueWalk({ userId: context.user.id, accountId: account.id, phoneId: account.phoneId, kind: "read-conversation", input: { matchId: match.id, ...(data.chatId ? { chatId: data.chatId } : {}) }, askedBy: "member" })
    })
  )

/** Reads one of the lead's chats again from the phone. */
export function refreshConversation(matchId: string, chatId: string | null) {
  return readChatFn({ data: { matchId, chatId } })
}

const unmatchFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      if (!match.phoneId) throw new Error("No phone read this match.")
      if (match.unmatchedAt) throw new Error(`You already unmatched ${match.theirName}.`)
      await queueWalk({ userId: context.user.id, accountId: match.accountId, phoneId: match.phoneId, kind: "unmatch", input: { matchId: match.id }, askedBy: "member" })
    })
  )

/** Unmatches through the dating app's own menu, after the dashboard's confirm. */
export function unmatchOnPhone(matchId: string) {
  return unmatchFn({ data: { matchId } })
}

const reportFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      if (match.flaggedReason !== "scam") throw new Error(`${match.theirName}'s chat is not flagged as a scam, so there is nothing to report.`)
      if (match.reportedAt) throw new Error(`${match.theirName} was already reported.`)
      if (match.unmatchedAt) throw new Error(`You already unmatched ${match.theirName}.`)
      if (!match.phoneId) throw new Error("No phone read this match.")
      await queueWalk({ userId: context.user.id, accountId: match.accountId, phoneId: match.phoneId, kind: "report", input: { matchId: match.id }, askedBy: "member" })
    })
  )

/**
 * Report on a chat flagged as a scam, after the dashboard's confirm: the
 * phone reports them to Facebook as a scam and unmatches (part 20 of
 * "facebook/01", Tyler's "Report and unmatch"). Never asked for by the AI.
 */
export function reportScam(matchId: string) {
  return reportFn({ data: { matchId } })
}

const secondLookFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cardInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const card = await ownCard(member, data.profileId)
      if (card.sample) throw new Error(SAMPLE_WORDS)
      const account = await ownApp(member, "facebook")
      if (card.accountId !== account.id) throw new Error("Second Look is Facebook Dating's.")
      const settings = await readDatingRules(account.id)
      const [listed] = await db.select({ id: dateProfiles.id }).from(dateProfiles).where(and(eq(dateProfiles.id, card.id), onSecondLook(account.id, settings.likeAbove, new Date()))).limit(1)
      if (!listed) throw new Error(`${card.name} is not on Second Look.`)
      if (!account.phoneId) throw new Error(noPhoneWords(account.app))
      await queueWalk({ userId: context.user.id, accountId: account.id, phoneId: account.phoneId, kind: "like", input: { profileId: card.id, secondLook: true }, askedBy: "member" })
    })
  )

/** Like on Second Look: the phone opens Second Look, finds them and likes them (part 14, "You decide"). */
export function likeFromSecondLook(profileId: string) {
  return secondLookFn({ data: { profileId } })
}

/** The biggest picture a Send takes, as base64. The browser makes it smaller before it goes. */
const PHOTO_MAX_CHARS = 12_000_000

const sendFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    chatInput
      .extend({
        text: z.string().max(1_000),
        /** When it goes, for Send later. Null is in ten seconds. */
        at: z.string().datetime({ offset: true }).nullable(),
        english: z.string().max(3_000),
        photo: z.string().max(PHOTO_MAX_CHARS).nullable(),
      })
      .refine((value) => value.text.trim() !== "" || value.photo !== null, "Write something first, or pick a photo.")
  )
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const match = await ownMatch(member, data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      return sendFromMember(match, data.text, db, new Date(), { chatId: data.chatId, at: data.at ? new Date(data.at) : null, english: data.english, photo: data.photo ? Buffer.from(data.photo, "base64") : null })
    })
  )

export type SendOptions = { at?: Date | null; english?: string; /** A photo of the member's, as base64. */ photo?: string | null }

/**
 * Send, in one of the lead's chats: the message is written down first, so it
 * is never sent twice. It waits ten seconds on the server with Undo, or until
 * the time picked, and then the phone types it.
 */
export function sendFromPhone(matchId: string, chatId: string | null, text: string, { at = null, english = "", photo = null }: SendOptions = {}) {
  return sendFn({ data: { matchId, chatId, text, at: at?.toISOString() ?? null, english, photo } })
}

const undoFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ batchId: z.string().min(1).max(40), matchId: z.string().min(1).max(40).nullable() }))
  .handler(async ({ data, context }) => inWords(async () => takeBackWaiting(await requestMember(context.user.id), { batchId: data.batchId, ...(data.matchId ? { matchId: data.matchId } : {}) })))

/** Undo in the ten seconds, or Cancel on one that waits for its time: the words and the photo come back for the box. With no lead named it is all of a Send drafts. */
export function undoSend(batchId: string, matchId: string | null = null) {
  return undoFn({ data: { batchId, matchId } })
}

const sendNowFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ batchId: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) => inWords(async () => sendWaitingNow(await requestMember(context.user.id), data)))

/** Send now on a message that waits, and Send it anyway on one they wrote ahead of. */
export function sendItNow(matchId: string, batchId: string) {
  return sendNowFn({ data: { matchId, batchId } })
}

const heartFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      await sendHeart(match, "member")
    })
  )

/** React with ❤️: the heart the AI drafted goes on their message. */
export function reactWithHeart(matchId: string) {
  return heartFn({ data: { matchId } })
}

const regenerateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error("This is a sample conversation, so the AI does not write for it.")
      // Write a reply beside a heart replaces no words of the AI's.
      const outcome = await draftReply(match.id, db, new Date(), {}, { notThis: match.draftKind === "react" ? "" : match.draft, anyTurn: true, mode: sameKindAgain(match) })
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** Regenerate: the AI writes the reply again, told not to repeat the draft it is replacing. */
export function regenerateDraft(matchId: string) {
  return regenerateFn({ data: { matchId } })
}

const answerFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ answer: z.string().min(1).max(1_000) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const match = await ownMatch(member, data.matchId)
      if (match.sample) throw new Error("This is a sample conversation, so the AI does not write for it.")
      await addToAboutMe(member, match.askQuestion, data.answer)
      await db.update(dateMatches).set({ flaggedReason: null, askQuestion: "", aiError: "" }).where(eq(dateMatches.id, match.id))
      const outcome = await draftReply(match.id, db, new Date(), {}, { anyTurn: true })
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** Answers the AI's question: the answer goes into About me, which every app's drafts use, and the AI drafts again. */
export function answerAiQuestion(matchId: string, answer: string) {
  return answerFn({ data: { matchId, answer } })
}

const clearFlagFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      await db.update(dateMatches).set({ flaggedReason: null, askQuestion: "", aiError: "" }).where(eq(dateMatches.id, match.id))
    })
  )

/** Lets the AI draft again in a flagged conversation, from the next pass. */
export function letAiDraftAgain(matchId: string) {
  return clearFlagFn({ data: { matchId } })
}

const readAgainFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cardInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const card = await ownCard(await requestMember(context.user.id), data.profileId)
      if (card.sample) throw new Error("This is a sample card, so the AI does not read it.")
      const outcome = await scoreCard(card.id, db, new Date(), {}, true)
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** The AI reads this card again now. */
export function readCardAgain(profileId: string) {
  return readAgainFn({ data: { profileId } })
}

const reviewFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) =>
    inWords(async () => {
      const outcome = await reviewOwnProfile((await ownApp(await requestMember(context.user.id), "tinder")).id)
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** The AI reviews the member's Tinder profile again now. */
export function reviewMyProfile() {
  return reviewFn()
}

const startFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(appInput)
  .handler(async ({ data, context }) => inWords(async () => startLoop(await ownApp(await requestMember(context.user.id), data.app))))

/** Start swiping on one app: the AI swipes and drafts with the phone in a pocket, until Stop or a limit. */
export function startSwiping(app: DatingApp) {
  return startFn({ data: { app } })
}

const stopFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ app: z.enum(DATING_APPS).nullable() }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      const running = data.app ? [await ownApp(member, data.app)] : (await listAccounts(member)).filter((account) => account.running || account.swipingAtStop)
      for (const account of running) await stopLoopByHand(account)
    })
  )

/** Stop swiping: one app, or whatever is running or due to start again by itself when none is named. */
export function stopSwiping(app: DatingApp | null) {
  return stopFn({ data: { app } })
}

const samePersonFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cardInput.extend({ answer: z.enum(["same", "not-same", "separate"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.answer === "separate") await separatePerson(member, data.profileId)
      else await answerSamePerson(member, data.profileId, data.answer === "same")
    })
  )

/** Same person or Not the same person, on a card met on another app. Same makes the two one lead. */
export function answerSame(profileId: string, same: boolean) {
  return samePersonFn({ data: { profileId, answer: same ? "same" : "not-same" } })
}

/** Separate them: a joined person is one lead per app again. */
export function separateThem(profileId: string) {
  return samePersonFn({ data: { profileId, answer: "separate" } })
}
