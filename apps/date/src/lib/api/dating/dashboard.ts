import { createServerFn } from "@tanstack/react-start"
import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { DATING_APPS, noPhoneWords, swipedWord, type DatingApp } from "@/lib/dating/options"
import { listAccounts, ownApp } from "@/server/dating/accounts"
import { draftReply, reviewOwnProfile, scoreCard } from "@/server/dating/ai"
import {
  loadDashboard,
  loadMatchDetail,
  loadProfileDetail,
  markMatchSeen,
  onSecondLook,
  type DatingDashboard,
  type MatchDetail,
  type ProfileDetail,
} from "@/server/dating/dashboard"
import { requestMember } from "@/server/dating/members"
import { ownCard, ownMatch } from "@/server/dating/owned"
import { answerSamePerson, separatePerson } from "@/server/dating/same-people"
import { addToAboutMe, readDatingRules } from "@/server/dating/settings"
import { startLoop, stopLoopByHand } from "@/server/dating/worker"
import { inWords } from "@/server/dating/words"
import { db } from "@/server/db"
import { userGet, userPost } from "@/server/guards"
import { checkWalkAllowed, queueWalk } from "@/server/tinder/jobs"
import { dateMatches, dateProfiles } from "@/server/tinder/schema"
import { createOutgoingMessage, settleMessage } from "@/server/tinder/store"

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
  .inputValidator(matchInput)
  .handler(async ({ data, context }) => inWords(async () => markMatchSeen(await requestMember(context.user.id), data.matchId)))

export function markDatingMatchSeen(matchId: string) {
  return markSeenFn({ data: { matchId } })
}

const swipeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(cardInput.extend({ decision: z.enum(["like", "pass"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const card = await ownCard(await requestMember(context.user.id), data.profileId)
      if (card.sample) throw new Error(SAMPLE_WORDS)
      if (card.swipe !== "none") throw new Error(`${card.name} was already ${swipedWord(card.swipe)}.`)
      // Facebook's weekly surprise match is a match already, never swiped.
      if (card.source === "weekly") throw new Error(`${card.name} is your weekly match already. Write to them in the chat.`)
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

const matchWalkFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ kind: z.enum(["read-conversation", "unmatch"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      if (!match.phoneId) throw new Error("No phone read this match.")
      if (match.unmatchedAt) throw new Error(`You already unmatched ${match.theirName}.`)
      await queueWalk({ userId: context.user.id, accountId: match.accountId, phoneId: match.phoneId, kind: data.kind, input: { matchId: match.id }, askedBy: "member" })
    })
  )

/** Reads one conversation again from the phone. */
export function refreshConversation(matchId: string) {
  return matchWalkFn({ data: { matchId, kind: "read-conversation" } })
}

/** Unmatches through the app's own menu, after the dashboard's confirm. */
export function unmatchOnPhone(matchId: string) {
  return matchWalkFn({ data: { matchId, kind: "unmatch" } })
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

const sendFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ text: z.string().min(1).max(1_000) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error(SAMPLE_WORDS)
      if (!match.phoneId) throw new Error("No phone read this match, so nothing can be sent to it.")
      const text = data.text.trim()
      // A send the phone may not take now is refused before anything is
      // written, so the draft stays and nothing "not sent" is left in the chat.
      await checkWalkAllowed({ userId: context.user.id, accountId: match.accountId, phoneId: match.phoneId, kind: "send-message" })
      // The AI's own words, sent as they are, carry its "suggests a date" mark.
      const proposesDate = match.draftProposesDate && text === match.draft.trim()
      // The draft it started from, so "sent unchanged" can be counted: the
      // draft, or the one of the three choices it matches.
      const fromDraft = match.draftChoices.find((choice) => choice.trim() === text) ?? (match.draft || null)
      const messageId = await createOutgoingMessage(match.id, text, "member", {
        proposesDate,
        draftText: fromDraft,
        openerStyle: match.draftKind === "opener" && match.draft && match.messagesFromThem + match.messagesFromUs === 0 ? match.draftOpenerStyle : null,
      })
      try {
        await queueWalk({ userId: context.user.id, accountId: match.accountId, phoneId: match.phoneId, kind: "send-message", input: { matchId: match.id, messageId }, askedBy: "member" })
      } catch (error) {
        const words = error instanceof Error ? error.message : "It could not be put on the phone's list."
        await settleMessage(messageId, "failed", words)
        throw error
      }
    })
  )

/** Send from phone: the message is written down first, so it is never sent twice, then the phone types it. */
export function sendFromPhone(matchId: string, text: string) {
  return sendFn({ data: { matchId, text } })
}

const regenerateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await ownMatch(await requestMember(context.user.id), data.matchId)
      if (match.sample) throw new Error("This is a sample conversation, so the AI does not write for it.")
      // A first message or a follow-up is written again as one.
      const mode = match.draft && match.draftKind !== "reply" ? match.draftKind : undefined
      const outcome = await draftReply(match.id, db, new Date(), {}, { notThis: match.draft, anyTurn: true, mode })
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
      const running = data.app ? [await ownApp(member, data.app)] : (await listAccounts(member)).filter((account) => account.running)
      for (const account of running) await stopLoopByHand(account)
    })
  )

/** Stop swiping: one app, or whatever is running when none is named. */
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
