import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { forgetPerson, forgottenToo, type ForgottenToo } from "@/server/dating/forget-person"
import { markWrongCall, nameLead, putLeadOff, scoreLead, starLead, type LeadRecord } from "@/server/dating/lead-marks"
import { requestMember } from "@/server/dating/members"
import { searchMessages, type FoundMessage } from "@/server/dating/search-messages"
import { sendTickedDrafts, type SentDrafts } from "@/server/dating/send"
import { inWords } from "@/server/dating/words"
import { userGet, userPost } from "@/server/guards"

/**
 * The server functions for what the member marks on a lead, for sending the
 * ticked drafts (task "features/10"), and for the search in every message and
 * Forget this person (task "features/12"). Every one is behind sign-in, and
 * each card and chat named from the browser is proved to be the member's.
 */

export type { ForgottenToo, FoundMessage, LeadRecord, SentDrafts }

const id = z.string().min(1).max(40)
const records = z.array(z.object({ cardId: id.nullable(), matchId: id.nullable() })).min(1).max(6)

const laterFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records, off: z.boolean() }))
  .handler(async ({ data, context }) => inWords(async () => putLeadOff(await requestMember(context.user.id), data.records, data.off)))

/** Later on a lead that waits on the member, or bringing it back before the morning. */
export function putOffLead(lead: LeadRecord[], off: boolean) {
  return laterFn({ data: { records: lead, off } })
}

const starFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records, on: z.boolean() }))
  .handler(async ({ data, context }) => inWords(async () => starLead(await requestMember(context.user.id), data.records, data.on)))

/** The star on a lead. */
export function setLeadStar(lead: LeadRecord[], on: boolean) {
  return starFn({ data: { records: lead, on } })
}

const nameFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records, name: z.string().max(500) }))
  .handler(async ({ data, context }) => inWords(async () => nameLead(await requestMember(context.user.id), data.records, data.name)))

/** The member's own name for a lead. Empty goes back to the app's. */
export function renameLead(lead: LeadRecord[], name: string) {
  return nameFn({ data: { records: lead, name } })
}

const scoreFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records, score: z.number().int().min(0).max(100).nullable() }))
  .handler(async ({ data, context }) => inWords(async () => scoreLead(await requestMember(context.user.id), data.records, data.score)))

/** The member's own score for a lead. Null goes back to the AI's. */
export function setLeadScore(lead: LeadRecord[], score: number | null) {
  return scoreFn({ data: { records: lead, score } })
}

const wrongFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ cardId: id, wrong: z.boolean() }))
  .handler(async ({ data, context }) => inWords(async () => markWrongCall(await requestMember(context.user.id), data.cardId, data.wrong)))

/** Wrong call on a card the AI swiped, or Undo wrong call. */
export function setWrongCall(cardId: string, wrong: boolean) {
  return wrongFn({ data: { cardId, wrong } })
}

const draftsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ drafts: z.array(z.object({ matchId: id, text: z.string().min(1).max(1_000) })).min(1).max(100) }))
  .handler(async ({ data, context }): Promise<SentDrafts> => inWords(async () => sendTickedDrafts(await requestMember(context.user.id), data.drafts)))

/** Send drafts: the ticked chats' drafts, as the confirm showed them. */
export function sendDraftsNow(drafts: Array<{ matchId: string; text: string }>) {
  return draftsFn({ data: { drafts } })
}

const searchFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ words: z.string().max(100) }))
  .handler(async ({ data, context }): Promise<FoundMessage[]> => inWords(async () => searchMessages(await requestMember(context.user.id), data.words)))

/** Every lead with these words in one of their messages, and the newest message that has them. */
export function searchEveryMessage(words: string) {
  return searchFn({ data: { words } })
}

const forgottenTooFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records }))
  .handler(async ({ data, context }) => inWords(async () => forgottenToo(await requestMember(context.user.id), data.records)))

/** The person's other cards, for the confirm of Forget this person to show. */
export function loadForgottenToo(lead: LeadRecord[]) {
  return forgottenTooFn({ data: { records: lead } })
}

const forgetFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ records }))
  .handler(async ({ data, context }) => inWords(async () => forgetPerson(await requestMember(context.user.id), data.records)))

/** Forget this person, after the confirm. Gives back what is left to delete by hand, in words. */
export function forgetLead(lead: LeadRecord[]) {
  return forgetFn({ data: { records: lead } })
}
