import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeBulkResult } from "@/lib/format/bulk-result"
import { DATE_OUTCOMES, DRAFT_TONES, type DateOutcome, type DraftTone } from "@/lib/dating/options"
import { askAboutMatches, draftReply, makeDateBrief, tidyReply, type MatchAnswer } from "@/server/dating/ai"
import {
  clearDeadMatches,
  deleteFact,
  dismissDraft,
  restoreDraft,
  restoreFact,
  saveFact,
  saveNote,
  setAiDrafts,
  setDatePlan,
  setManyMovedToText,
  setMovedToText,
  setNotOver,
} from "@/server/dating/chats"
import { setDateOutcome } from "@/server/dating/dates"
import { calendarConnection, disconnectCalendar, syncDateEvent, type CalendarConnection } from "@/server/dating/google-calendar"
import { requestMember } from "@/server/dating/members"
import { ownMatch } from "@/server/dating/owned"
import { dropLearnedMessage, learnedMessages, type LearnedMessage } from "@/server/dating/voice"
import { inWords } from "@/server/dating/words"
import { db } from "@/server/db"
import { userGet, userPost } from "@/server/guards"

/**
 * The server functions for working on one chat (task
 * "features/01-chats-and-replies"): three drafts, tone, tidy, the facts,
 * the note, taking a chat over, moving it to text, "Not over", the date's
 * time and place with Google Calendar, Ask Date, clearing dead matches, and
 * moving several chats to text at once.
 * Every one is behind sign-in and acts only on the member's own matches; a
 * sample never reaches the AI or a phone.
 */

export type { CalendarConnection, LearnedMessage, MatchAnswer }

const SAMPLE_AI_WORDS = "This is a sample conversation, so the AI does not write for it."
const id = z.string().min(1).max(40)
const matchInput = z.object({ matchId: id })

async function realMatch(userId: string, matchId: string) {
  const match = await ownMatch(await requestMember(userId), matchId)
  if (match.sample) throw new Error(SAMPLE_AI_WORDS)
  return match
}

const redraftFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ tone: z.enum(DRAFT_TONES).nullable(), three: z.boolean(), shown: z.string().max(1_000).optional() }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await realMatch(context.user.id, data.matchId)
      const mode = match.draft && match.draftKind !== "reply" ? match.draftKind : undefined
      // Of three drafts, the one the member was looking at is the one written again.
      const notThis = match.draftChoices.find((choice) => choice === data.shown) ?? match.draft
      const outcome = await draftReply(match.id, db, new Date(), {}, { notThis, anyTurn: true, mode, tone: data.tone, three: data.three })
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** Shorter, Funnier or Warmer: the AI writes the draft shown again in that direction, and it takes the place of every draft waiting. */
export function redraftWithTone(matchId: string, tone: DraftTone, shown?: string) {
  return redraftFn({ data: { matchId, tone, three: false, shown } })
}

/** Show 3: three drafts at once. The first is the draft; the other two are choices to pick from. */
export function showThreeDrafts(matchId: string) {
  return redraftFn({ data: { matchId, tone: null, three: true } })
}

const tidyFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ text: z.string().min(1).max(1_000) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await realMatch(context.user.id, data.matchId)
      const outcome = await tidyReply(match.id, data.text)
      if (outcome.status !== "done") throw new Error(outcome.words)
      return { text: outcome.text }
    })
  )

/** Tidy: the member's own words back in their voice, for the reply box. Nothing is saved or sent. */
export function tidyMyReply(matchId: string, text: string) {
  return tidyFn({ data: { matchId, text } })
}

const factFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ factId: id.nullable(), text: z.string().max(1_000), change: z.enum(["save", "delete", "restore"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.change === "save") {
        await saveFact(member, data.matchId, data.factId, data.text)
        return
      }
      if (!data.factId) throw new Error("That fact is gone.")
      if (data.change === "delete") await deleteFact(member, data.matchId, data.factId)
      else await restoreFact(member, data.matchId, data.factId)
    })
  )

/** Adds a fact, or changes one (`factId`). The AI never overwrites a fact the member wrote. */
export function saveMatchFact(matchId: string, factId: string | null, text: string) {
  return factFn({ data: { matchId, factId, text, change: "save" } })
}

export function deleteMatchFact(matchId: string, factId: string) {
  return factFn({ data: { matchId, factId, text: "", change: "delete" } })
}

/** Undo on a deleted fact. */
export function restoreMatchFact(matchId: string, factId: string) {
  return factFn({ data: { matchId, factId, text: "", change: "restore" } })
}

const noteFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ note: z.string().max(2_000) }))
  .handler(async ({ data, context }) => inWords(async () => saveNote(await requestMember(context.user.id), data.matchId, data.note)))

/** The member's note to the AI about this chat only, saved as it is typed. */
export function saveMatchNote(matchId: string, note: string) {
  return noteFn({ data: { matchId, note } })
}

const chatStateFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ change: z.enum(["ai-on", "ai-off", "moved", "not-moved", "not-over"]) }))
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      if (data.change === "ai-on" || data.change === "ai-off") await setAiDrafts(member, data.matchId, data.change === "ai-on")
      else if (data.change === "moved" || data.change === "not-moved") await setMovedToText(member, data.matchId, data.change === "moved")
      else await setNotOver(member, data.matchId)
    })
  )

/** The "AI drafts here" switch. */
export function setAiDraftsHere(matchId: string, on: boolean) {
  return chatStateFn({ data: { matchId, change: on ? "ai-on" : "ai-off" } })
}

/** Moved to text, or its Undo. */
export function markMovedToText(matchId: string, moved: boolean) {
  return chatStateFn({ data: { matchId, change: moved ? "moved" : "not-moved" } })
}

const dismissFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) => inWords(async () => dismissDraft(await requestMember(context.user.id), data.matchId)))

/** Dismiss on the AI's draft: it goes, and no new one is written for the same message. */
export function dismissAiDraft(matchId: string) {
  return dismissFn({ data: { matchId } })
}

const restoreFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) => inWords(async () => restoreDraft(await requestMember(context.user.id), data.matchId)))

/** Undo after Dismiss, Draft or a tone: the last draft comes back and waits for Send. */
export function bringDraftBack(matchId: string) {
  return restoreFn({ data: { matchId } })
}

const manyMovedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ matchIds: z.array(id).min(1).max(300) }))
  .handler(async ({ data, context }): Promise<{ moved: string[]; words: string }> =>
    inWords(async () => {
      const result = await setManyMovedToText(await requestMember(context.user.id), data.matchIds)
      const words = describeBulkResult({
        done: result.moved.length,
        kept: result.skipped.length,
        one: "chat",
        many: "chats",
        verb: "moved to text",
        keptReason: "already moved or unmatched",
      })
      return { moved: result.moved, words }
    })
  )

/** Moved to text for the ticked chats, in one request. */
export function markManyMovedToText(matchIds: string[]) {
  return manyMovedFn({ data: { matchIds } })
}

/** "Not over": the AI drafts in this chat again. */
export function markNotOver(matchId: string) {
  return chatStateFn({ data: { matchId, change: "not-over" } })
}

const planFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ dateAt: z.string().datetime({ offset: true }).nullable(), place: z.string().max(300) }))
  .handler(async ({ data, context }): Promise<{ googleWords: string }> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      await setDatePlan(member, data.matchId, { dateAt: data.dateAt ? new Date(data.dateAt) : null, place: data.place })
      // The date is saved in Date whatever Google says; a Google failure is said, not thrown.
      try {
        const done = await syncDateEvent(member, data.matchId)
        return { googleWords: done === "written" ? "It is in your Google Calendar too." : done === "deleted" ? "It is out of your Google Calendar too." : "" }
      } catch (error) {
        return { googleWords: `Saved in Date, but not in Google Calendar: ${error instanceof Error ? error.message : "Google could not be reached."}` }
      }
    })
  )

/** Sets or clears the date's time and place, and brings its Google Calendar event into line. */
export function saveDatePlan(matchId: string, dateAt: Date | null, place: string) {
  return planFn({ data: { matchId, dateAt: dateAt ? dateAt.toISOString() : null, place } })
}

const outcomeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput.extend({ outcome: z.enum(DATE_OUTCOMES) }))
  .handler(async ({ data, context }): Promise<{ googleWords: string }> =>
    inWords(async () => {
      const member = await requestMember(context.user.id)
      await setDateOutcome(member, data.matchId, data.outcome)
      // Only a date that didn't happen comes out of the calendar. The answer is kept whatever Google says.
      if (data.outcome !== "missed") return { googleWords: "" }
      try {
        await syncDateEvent(member, data.matchId)
        return { googleWords: "" }
      } catch (error) {
        return { googleWords: `Saved in Date, but the event is still in Google Calendar: ${error instanceof Error ? error.message : "Google could not be reached."}` }
      }
    })
  )

/** How a date went: Went well, No spark or Didn't happen. The answer may be changed. */
export function saveDateOutcome(matchId: string, outcome: DateOutcome) {
  return outcomeFn({ data: { matchId, outcome } })
}

const briefFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) =>
    inWords(async () => {
      const match = await realMatch(context.user.id, data.matchId)
      const outcome = await makeDateBrief(match.id, db, new Date(), {}, true)
      if (outcome.status !== "done") throw new Error(outcome.words)
    })
  )

/** Write it again: the brief before a date, from the whole chat. */
export function writeBriefAgain(matchId: string) {
  return briefFn({ data: { matchId } })
}

const learnedFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<LearnedMessage[]> => inWords(async () => learnedMessages(await requestMember(context.user.id))))

/** The ten messages the AI learns the member's voice from now. */
export function loadLearnedMessages() {
  return learnedFn()
}

const dropLearnedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ messageId: id }))
  .handler(async ({ data, context }) => inWords(async () => dropLearnedMessage(await requestMember(context.user.id), data.messageId)))

/** Drops one of them for good. The next message takes its place. */
export function dropLearned(messageId: string) {
  return dropLearnedFn({ data: { messageId } })
}

const googleFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<CalendarConnection> =>
    inWords(async () => calendarConnection(await requestMember(context.user.id)))
  )

export function loadGoogleCalendar() {
  return googleFn()
}

const disconnectFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }) => inWords(async () => disconnectCalendar(await requestMember(context.user.id))))

/** Forgets the member's Google Calendar. Events already written stay in it. */
export function disconnectGoogleCalendar() {
  return disconnectFn()
}

const askFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ question: z.string().min(1).max(300) }))
  .handler(async ({ data, context }): Promise<MatchAnswer[]> =>
    inWords(async () => askAboutMatches(await requestMember(context.user.id), data.question))
  )

/** Ask Date: who said they like hiking, and the like, from what each match told the member. */
export function askDate(question: string) {
  return askFn({ data: { question } })
}

const clearFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ matchIds: z.array(id).min(1).max(300) }))
  .handler(async ({ data, context }): Promise<{ queued: string[]; skipped: string[]; words: string }> =>
    inWords(async () => {
      const result = await clearDeadMatches(await requestMember(context.user.id), data.matchIds)
      const words = describeBulkResult({
        done: result.queued.length,
        kept: result.skipped.length,
        one: "unmatch",
        many: "unmatches",
        verb: "put on the phone's list",
        keptReason: "no longer dead, or already gone",
      })
      return { ...result, words }
    })
  )

/** One unmatch on the phone for each dead match, in one request. */
export function clearDeadMatchesNow(matchIds: string[]) {
  return clearFn({ data: { matchIds } })
}
