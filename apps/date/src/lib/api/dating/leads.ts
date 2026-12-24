import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { lookedNow, markWrongCall, putLeadOff, starLead, type LeadRecord, type SinceLooked } from "@/server/dating/lead-marks"
import { requestMember } from "@/server/dating/members"
import { sendTickedDrafts, type SentDrafts } from "@/server/dating/send"
import { inWords } from "@/server/dating/words"
import { userPost } from "@/server/guards"

/**
 * The server functions for what the member marks on a lead, for sending the
 * ticked drafts, and for "Since you last looked" (task "features/10"). Every
 * one is behind sign-in, and each card and chat named from the browser is
 * proved to be the member's.
 */

export type { LeadRecord, SentDrafts, SinceLooked }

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

const wrongFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ cardId: id, wrong: z.boolean() }))
  .handler(async ({ data, context }) => inWords(async () => markWrongCall(await requestMember(context.user.id), data.cardId, data.wrong)))

/** Wrong call on a card the AI swiped, or Right after all. */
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

const lookedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .handler(async ({ context }): Promise<{ away: boolean; news: SinceLooked | null }> => inWords(async () => lookedNow(await requestMember(context.user.id))))

/** The dashboard is in front of the member now, and what came since they last had it there. */
export function sayLooked() {
  return lookedFn()
}
