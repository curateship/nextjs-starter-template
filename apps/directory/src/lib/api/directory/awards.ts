import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import type { PageWords } from "@/lib/directory/page-words"
import { pageWordsFor } from "@/server/directory/settings"

import type { BulkChange } from "@/lib/bulk-change"
import {
  AWARD_SORT_COLUMNS,
  MAX_AWARD_INTRO,
  MAX_AWARD_QUESTION_TITLE,
  MAX_AWARD_QUESTIONS,
  MAX_AWARD_TITLE,
  type AwardSortColumn,
  type AwardStatus,
} from "@/lib/directory/awards"
import { SIGN_UP_EMAIL_MAX } from "@/lib/events/sign-up-fields"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { findCurrentUser } from "@/server/auth/security"
import {
  awardFilterCounts,
  type AwardForEdit,
  awardsAccessFor,
  type AwardSummary,
  type BallotListing,
  type BallotStretch,
  castBallot,
  createAward,
  deleteAwards,
  type DirectoryAward,
  findAwardForEdit,
  listAwards,
  matchingAwardIds,
  type PublicAward,
  type PublicAwardPage,
  readPublicAward,
  readPublicAwards,
  searchBallot,
  setAwardsStatus,
  updateAward,
} from "@/server/directory/awards"
import { awardOpeningEmails } from "@/server/directory/award-mail"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { visitorSite } from "@/server/directory/public"
import type { PublicSite } from "@/server/directory/public"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { bulkIdsInput } from "../bulk-change-input"
import { createErrorMessage } from "../error-message"
import { getListingErrorMessage } from "./listings"

export type { AwardForEdit, AwardSummary, BallotListing, BallotStretch, DirectoryAward, PublicAward, PublicAwardPage }

/**
 * The readers' choice vote's doors (directory task 50, Part 2).
 *
 * The admin's are admin-only and work on the site the admin has open, read on
 * the server. The public ones are open to anybody, which is the feature, and
 * are written down in `src/app/open-endpoints.ts`. Each checks for itself
 * rather than trusting the page: the site comes from the address, the Awards
 * page's switch is read, and the one that writes insists the request came
 * from this app's own pages.
 */

/** The admin's refusals are sentences about what they typed, so they pass through. */
export const getAwardErrorMessage = getListingErrorMessage

/** A visitor is never shown the server's own words for a failure. */
export const getBallotErrorMessage = createErrorMessage(
  {
    RATE_LIMITED: "That is a lot of searching in a short time. Please wait a minute and try again.",
  },
  "That did not go through. Please try again."
)

const idInput = z.string().min(1).max(36)
const statusInput = z.enum(["draft", "published"])
const dayInput = z.string().max(10)
const clockInput = z.string().max(5)

export type AwardsPage = {
  awards: AwardSummary[]
  total: number
  page: number
  pageSize: number
  /** The site's day, "2026-12-29", so a date in another year says so. */
  today: string
}

const loadAwardsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      status: statusInput.optional(),
      sort: z.enum(AWARD_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<AwardsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const { awards, total, today } = await listAwards(site, {
      search: data.search,
      status: data.status,
      sort: data.sort,
      direction: data.direction,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { awards, total, page, pageSize, today }
  })

export function loadAwardsPage(input: {
  search?: string
  status?: AwardStatus
  sort?: AwardSortColumn
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadAwardsPageFn({ data: input })
}

const matchingInput = z.object({
  search: z.string().max(120).optional(),
  status: statusInput.optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => matchingAwardIds(await workspaceIdForRequest(context.user.id), data))

/** Every award these find, over all the pages. */
export function loadMatchingAwards(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => awardFilterCounts(await workspaceIdForRequest(context.user.id), data))

/** How many awards each of Filter's choices would leave. */
export function loadAwardFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

const loadAwardForEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<AwardForEdit | null> => {
    return findAwardForEdit(await workspaceIdForRequest(context.user.id), data.id)
  })

/** The vote on the right: its days, its questions, and its counts once it has closed. */
export function loadAwardForEdit(id: string) {
  return loadAwardForEditFn({ data: { id } })
}

const createAwardFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ title: z.string().min(1).max(MAX_AWARD_TITLE) }))
  .handler(async ({ data, context }): Promise<DirectoryAward> => {
    return createAward(await workspaceIdForRequest(context.user.id), data)
  })

export function saveNewAward(input: { title: string }) {
  return createAwardFn({ data: input })
}

const updateAwardFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      title: z.string().min(1).max(MAX_AWARD_TITLE).optional(),
      slug: z.string().max(160).optional(),
      intro: z.string().max(MAX_AWARD_INTRO).optional(),
      status: statusInput.optional(),
      opensDate: dayInput.optional(),
      opensTime: clockInput.optional(),
      closesDate: dayInput.optional(),
      closesTime: clockInput.optional(),
      endsVotingAt: z.string().max(16).nullish(),
      questions: z
        .array(
          z.object({
            id: idInput.optional(),
            title: z.string().max(MAX_AWARD_QUESTION_TITLE),
            categoryId: idInput.nullable(),
          })
        )
        .max(MAX_AWARD_QUESTIONS)
        .optional(),
    })
  )
  .handler(async ({ data, context }): Promise<DirectoryAward> => {
    const { id, ...rest } = data
    return updateAward(await workspaceIdForRequest(context.user.id), id, rest)
  })

export function saveAward(input: {
  id: string
  title?: string
  slug?: string
  intro?: string
  status?: AwardStatus
  opensDate?: string
  opensTime?: string
  closesDate?: string
  closesTime?: string
  /** The closing moment confirmed as ending voting now (`updateAward`). */
  endsVotingAt?: string | null
  questions?: { id?: string; title: string; categoryId: string | null }[]
}) {
  return updateAwardFn({ data: input })
}

const setAwardsStatusFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput, status: statusInput }))
  .handler(async ({ data, context }): Promise<BulkChange> => {
    return setAwardsStatus(await workspaceIdForRequest(context.user.id), data.ids, data.status)
  })

/** Publishes or unpublishes these, one request for all of them. */
export function changeAwardsStatus(ids: string[], status: AwardStatus) {
  return setAwardsStatusFn({ data: { ids, status } })
}

const loadAwardOpeningEmailsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }): Promise<number> => {
    return awardOpeningEmails(await workspaceIdForRequest(context.user.id), data.ids)
  })

/** How many owners are emailed about these once they are published and voting opens. */
export function loadAwardOpeningEmails(ids: string[]) {
  return loadAwardOpeningEmailsFn({ data: { ids } })
}

const deleteAwardsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(idInput).min(1).max(500) }))
  .handler(async ({ data, context }): Promise<{ done: string[]; kept: string[] }> => {
    return deleteAwards(await workspaceIdForRequest(context.user.id), data.ids)
  })

/** One request for the whole selection; the result counts honestly. */
export function removeAwards(ids: string[]) {
  return deleteAwardsFn({ data: { ids } })
}

// ---------------------------------------------------------------------------
// The public doors
// ---------------------------------------------------------------------------

const someoneIsSignedIn = async () => Boolean(await findCurrentUser().catch(() => null))

/** The visited site, when this visitor may open its Awards pages, or null. */
async function siteWithOpenAwards() {
  const site = await visitorSite()
  if (!site) return null
  return (await awardsAccessFor(site.id, someoneIsSignedIn)) ? site : null
}

const readAwardsFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ site: PublicSite; awards: PublicAward[]; words: PageWords } | null> => {
    const site = await siteWithOpenAwards()
    if (!site) return null
    const [list, words] = await Promise.all([readPublicAwards(site), pageWordsFor(site, "awards")])
    return { ...list, words }
  }
)

/** Every published award on the visited site, for the Awards page. */
export function loadAwards() {
  return readAwardsFn()
}

const readAwardFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(160), forListing: z.string().max(160).optional() }))
  .handler(async ({ data }): Promise<PublicAwardPage | null> => {
    const site = await siteWithOpenAwards()
    if (!site) return null
    return readPublicAward(site, data.slug, { forListing: data.forListing })
  })

/** One published award's page, with an owner's place picked when the link names one. */
export function loadAward(slug: string, forListing?: string) {
  return readAwardFn({ data: { slug, forListing } })
}

const searchBallotFn = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({ awardId: idInput, questionId: idInput, query: z.string().max(80), offset: z.number().int().min(0).max(10_000) })
  )
  .handler(async ({ data }): Promise<BallotStretch> => {
    const site = await siteWithOpenAwards()
    if (!site) return { places: [], more: false }
    // The same allowance as the directory's own search box: plenty for
    // somebody typing, and a wall for somebody reading the ballot by machine.
    await enforceRateLimit(`award-search:${site.id}:${requestIp()}`, { maxAttempts: 60, windowSeconds: 60 })
    return searchBallot(site.id, data)
  })

/**
 * Places on one question's ballot whose names hold the words typed, A to Z,
 * a page at a time from `offset`: a search, or the next page of Show more.
 */
export function findOnBallot(input: { awardId: string; questionId: string; query: string; offset: number }) {
  return searchBallotFn({ data: input })
}

export type BallotAnswer = { sent: true; email: string } | { sent: false; problem: string }

const castBallotFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      awardId: idInput,
      picks: z
        .array(z.object({ questionId: idInput, listingId: idInput }))
        .min(1)
        .max(MAX_AWARD_QUESTIONS),
      // A little over the column, so a long paste is cut rather than refused
      // with a message about a schema.
      email: z.string().max(SIGN_UP_EMAIL_MAX * 2),
      newsletter: z.boolean(),
      trap: z.string().max(500),
    })
  )
  .handler(async ({ data }): Promise<BallotAnswer> => {
    // No guard can say "anybody, but only from our own pages", so this is the
    // same check every guarded POST runs.
    requireAppOrigin()
    const site = await siteWithOpenAwards()
    if (!site) return { sent: false, problem: "Voting is not open right now." }
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trap.trim()) return { sent: true, email: data.email.trim().toLowerCase() }

    const result = await castBallot(site.id, data, { ip: requestIp() })
    if (result.outcome === "refused") return { sent: false, problem: result.problem }

    // The link goes to the site's own address, never the deployment's.
    await sendDirectoryEmail({
      workspaceId: site.id,
      to: result.email,
      subject: `Confirm your vote in ${result.awardTitle}`,
      lines: [
        `You voted in ${result.awardTitle} on ${site.name}: ${result.picks.join("; ")}.`,
        "Tap the button to count your vote. Until you do, it counts for nothing.",
        "If this was not you, ignore this email and nothing happens.",
      ],
      action: {
        label: "Count my vote",
        url: `${site.url}/api/directory-verify?kind=vote&token=${encodeURIComponent(result.token)}`,
      },
    })
    return { sent: true, email: result.email }
  })

/** Sends a ballot and emails the link that makes it count. */
export function sendBallot(input: {
  awardId: string
  picks: { questionId: string; listingId: string }[]
  email: string
  newsletter: boolean
  trap: string
}) {
  return castBallotFn({ data: input })
}
