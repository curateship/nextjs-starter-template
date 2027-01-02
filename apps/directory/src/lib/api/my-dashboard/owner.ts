import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { QUESTION_STATUSES, type QuestionStatus } from "@/lib/directory/review-status"
import { requestSortInput, type RequestSort } from "@/lib/directory/request-sort"
import { OWNER_QUESTION_MAX } from "@/lib/my-dashboard/desk"
import { readScannedCode } from "@/lib/promotions/claim-code"
import { CANNOT_SAY_CLOSED, MESSAGE_GONE, NOT_WAITABLE, NO_RECEIPT, QUESTION_ERRORS, REPORT_GONE } from "@/lib/my-dashboard/sentences"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { myPurchases, receiptFor, type Purchase } from "@/server/directory/featured-purchases"
import { ownerSpotOffers, type OwnerSpotOffers } from "@/server/directory/featured"
import { spotWaitsOf, stopWaitingForSpot, waitForSpot } from "@/server/directory/featured-waits"
import { adminGet, adminPost, userGet, userPost } from "@/server/guards"
import { markMessageAnswered } from "@/server/my-dashboard/inbox"
import { ownerDesk, type OwnerDesk } from "@/server/my-dashboard/owner-desk"
import {
  answerQuestion,
  askAdmin,
  listQuestions,
  takeBackQuestion,
  type QuestionSummary,
} from "@/server/my-dashboard/owner-questions"
import { sayListingClosed, sayPageIsRight, takeBackClosed } from "@/server/my-dashboard/owner-reports"
import { dashboardSiteId } from "@/server/my-dashboard/who"
import { markCodeUsed, readCodeAtCounter } from "@/server/promotions/claims"
import { ownersDealSite } from "@/server/promotions/owner-requests"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { createErrorMessage } from "../error-message"

/**
 * The business dashboard's own doors (task directory/52, Stage 4): what the
 * owner reads beside their listings, and what they can do about it. Each
 * checks that the listing, message or deal is this account's.
 */

export type { OwnerDesk, OwnerSpotOffers, Purchase, QuestionSummary }

const SENTENCES = [
  ...Object.values(QUESTION_ERRORS),
  MESSAGE_GONE,
  REPORT_GONE,
  CANNOT_SAY_CLOSED,
  NOT_WAITABLE,
  NO_RECEIPT,
  "You do not look after that listing.",
]
export const getOwnerDeskErrorMessage = createErrorMessage(
  Object.fromEntries(SENTENCES.map((sentence) => [sentence, sentence])),
  "That did not work. Please try again."
)

const id = z.string().min(1).max(36)

/** Twenty of any one thing an hour, which nobody doing it in good faith reaches. */
const limited = (what: string, userId: string) => enforceRateLimit(`owner-${what}:${userId}`, { maxAttempts: 20, windowSeconds: 60 * 60 })

const deskFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(({ context }): Promise<OwnerDesk> => ownerDesk(context.user))

export function loadOwnerDesk() {
  return deskFn()
}

const markAnsweredFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ messageId: id, answered: z.boolean() }))
  .handler(({ data, context }) => markMessageAnswered(context.user.id, data.messageId, data.answered))

export function setMessageAnswered(messageId: string, answered: boolean) {
  return markAnsweredFn({ data: { messageId, answered } })
}

const pageIsRightFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ reportId: id }))
  .handler(({ data, context }) => sayPageIsRight(context.user.id, data.reportId))

/** "The page is right": the report goes back to the admin alone. */
export function sayMyPageIsRight(reportId: string) {
  return pageIsRightFn({ data: { reportId } })
}

const closedFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: id, closed: z.boolean() }))
  .handler(async ({ data, context }) => {
    await limited("closed", context.user.id)
    await (data.closed ? sayListingClosed : takeBackClosed)(context.user.id, data.listingId)
  })

/** Tells the admin the place has closed for good, or takes that back. */
export function setMyListingClosed(listingId: string, closed: boolean) {
  return closedFn({ data: { listingId, closed } })
}

const askFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: id, question: z.string().max(OWNER_QUESTION_MAX) }))
  .handler(async ({ data, context }) => {
    await limited("question", context.user.id)
    await askAdmin(context.user.id, data.listingId, data.question)
  })

export function askTheAdmin(listingId: string, question: string) {
  return askFn({ data: { listingId, question } })
}

const takeBackFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ id }))
  .handler(({ data, context }) => takeBackQuestion(context.user.id, data.id))

export function takeBackMyQuestion(questionId: string) {
  return takeBackFn({ data: { id: questionId } })
}

export type QuestionsPage = { questions: QuestionSummary[]; total: number; page: number; pageSize: number }

const questionsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      status: z.enum(QUESTION_STATUSES).optional(),
      search: z.string().max(120).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      ...requestSortInput,
    })
  )
  .handler(async ({ data: { page = 1, limit: pageSize = 50, ...options }, context }): Promise<QuestionsPage> => {
    const site = await workspaceIdForRequest(context.user.id)
    return { ...(await listQuestions(site, { ...options, limit: pageSize, offset: (page - 1) * pageSize })), page, pageSize }
  })

/** Listings' Questions from owners tab. Admin only, and always the site the admin has open. */
export function loadQuestionsPage(input: { status?: QuestionStatus; search?: string; page?: number; limit?: number } & RequestSort) {
  return questionsFn({ data: input })
}

const answerFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id, answer: z.string().max(OWNER_QUESTION_MAX) }))
  .handler(async ({ data, context }) =>
    answerQuestion(await workspaceIdForRequest(context.user.id), { ...data, adminId: context.user.id })
  )

/** The admin's answer to an owner's question. `emailed` is whether the owner was told by email. */
export function answerOwnerQuestion(questionId: string, answer: string) {
  return answerFn({ data: { id: questionId, answer } })
}

/** What Promote adds: the spots on sale, the ones this account waits for, and what it bought. */
export type PromoteData = { offers: OwnerSpotOffers; waiting: string[]; purchases: Purchase[] }

const promoteFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<PromoteData> => {
    const siteId = await dashboardSiteId(context.user)
    if (!siteId) return { offers: { plans: [], forListing: {}, forProperty: {} }, waiting: [], purchases: [] }
    const [offers, waiting, purchases] = await Promise.all([
      ownerSpotOffers(context.user.id, siteId),
      spotWaitsOf(context.user.id),
      myPurchases(context.user.id, siteId),
    ])
    return { offers, waiting, purchases }
  })

export function loadPromote() {
  return promoteFn()
}

const purchasesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<Purchase[]> => {
    const siteId = await dashboardSiteId(context.user)
    return siteId ? myPurchases(context.user.id, siteId) : []
  })

/** The spots alone, for the People page, which shows the ones bought for somebody's own page. */
export function loadMyPurchases() {
  return purchasesFn()
}

const waitFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: id, planId: id, wait: z.boolean() }))
  .handler(async ({ data, context }) => {
    await limited("spot-wait", context.user.id)
    if (data.wait) await waitForSpot(context.user.id, data)
    else await stopWaitingForSpot(context.user.id, data.planId)
  })

/** "Tell me when one is free", or "Stop waiting". */
export function setSpotWait(input: { listingId: string; planId: string; wait: boolean }) {
  return waitFn({ data: input })
}

const receiptFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ purchaseId: id }))
  .handler(async ({ data, context }) => {
    await limited("receipt", context.user.id)
    return receiptFor(context.user.id, data.purchaseId)
  })

/** The address of Stripe's receipt for one purchase. */
export function loadReceipt(purchaseId: string) {
  return receiptFn({ data: { purchaseId } })
}

/** What a code typed on Overview turned out to be. "unknown" covers a code for somebody else's deal too, which is never named. */
export type AnyDealCode = {
  state: "good" | "used" | "cancelled" | "unknown"
  deal: string
  claim: { name: string; email: string; code: string; usedAt: Date | null } | null
  /** This click is what used it. */
  justUsed: boolean
}

const NO_CODE: AnyDealCode = { state: "unknown", deal: "", claim: null, justUsed: false }

/** The code, when it is for one of this account's own deals. */
async function myDealCode(userId: string, siteId: string, code: string) {
  const found = await readCodeAtCounter(siteId, code)
  return found && (await ownersDealSite(userId, found.deal.id)) === siteId ? found : null
}

const anyCodeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ scanned: z.string().max(500), use: z.boolean() }))
  .handler(async ({ data, context }): Promise<AnyDealCode> => {
    const siteId = await dashboardSiteId(context.user)
    const code = readScannedCode(data.scanned)
    if (!siteId || !code) return NO_CODE
    let found = await myDealCode(context.user.id, siteId, code)
    if (!found) return NO_CODE
    let justUsed = false
    if (data.use) {
      const marked = await markCodeUsed(siteId, code, context.user.id)
      justUsed = marked.done
      found = marked.found ?? found
    }
    const { name, email, usedAt, cancelled } = found.claim
    return {
      state: cancelled ? "cancelled" : usedAt ? "used" : "good",
      deal: found.deal.title,
      claim: { name, email, code: found.claim.code, usedAt },
      justUsed,
    }
  })

/** Checks a code against every deal this account has, and marks it used when asked to. */
export function checkCodeOfAnyDeal(scanned: string, use = false) {
  return anyCodeFn({ data: { scanned, use } })
}
