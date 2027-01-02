import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { CLAIM_BUTTON_LABEL_MAX, CLAIM_MESSAGE_TEXT_MAX } from "@/lib/directory/field-lengths"
import { MAX_LISTING_GALLERY_IMAGES } from "@/lib/directory/listing-details"
import { requestSortInput, type RequestSort } from "@/lib/directory/request-sort"
import {
  EDIT_REQUEST_STATUSES,
  REVIEW_STATUSES,
  type EditRequestStatus,
  type ReviewStatus,
} from "@/lib/directory/review-status"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import {
  createClaim,
  listClaims,
  listEditRequests,
  listingsOwnedBy,
  requestOwnerEdit,
  resendClaim,
  reviewClaim,
  reviewEditRequest,
  type ClaimSummary,
  type EditRequestSummary,
  type OwnedListing,
  unconfirmedClaimOf,
  withdrawOwnerEdit,
} from "@/server/directory/claims"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { tellAdminsAboutEditRequest } from "@/server/directory/notify"
import { visitorSite } from "@/server/directory/public"
import {
  directorySettingsFor,
  saveDirectorySettings,
  type DirectorySettings,
} from "@/server/directory/settings"
import { adminGet, adminPost, userGet, userPost } from "@/server/guards"
import { ringBell } from "@/server/my-dashboard/notices"
import { onTheirSite } from "@/server/my-dashboard/who"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { describeAuthError } from "../error-message"

/**
 * Claiming a listing, owning one, and the two admin queues behind both.
 *
 * **Nothing here is open to the internet.** Claiming needs an account, so every
 * door takes a guard — `userPost` for the business asking, `adminPost` for the
 * answer. That is a deliberate difference from submissions, where the whole
 * point is that anybody may file one.
 */

export function getClaimErrorMessage(error: unknown) {
  const message =
    typeof error === "string" ? error : error instanceof Error ? error.message : ""
  if (message === "RATE_LIMITED") {
    return "That is a lot of tries in a short time. Please wait a few minutes and try again."
  }
  return (
    describeAuthError(message) ??
    (message || "That could not be done. Please try again.")
  )
}

const claimInput = z.object({
  listingId: z.string().min(1).max(36),
  contactEmail: z.string().min(3).max(255),
  claimantName: z.string().min(1).max(200),
  roleTitle: z.string().max(120).optional(),
  phone: z.string().max(60).optional(),
  message: z.string().max(1000).optional(),
  proofUrl: z.string().max(2000).optional(),
})

/**
 * The site being visited, while it takes claims. It comes from the address,
 * never from the request: otherwise somebody could claim a listing on a site
 * they are not on.
 */
async function siteTakingClaims() {
  const site = await visitorSite()
  if (!site) throw new Error("There is no directory at this address.")
  const settings = await directorySettingsFor(site.id)
  if (!settings.claimsEnabled) {
    throw new Error("This site is not taking claims at the moment.")
  }
  return site
}

/** One limit for every way of being sent a claim's link. */
function limitClaimEmails(userId: string) {
  return enforceRateLimit(`directory-claim:${userId}`, { maxAttempts: 5, windowSeconds: 60 * 60 })
}

async function emailClaimLink(
  site: { id: string; name: string; url: string },
  { claim, token, listingTitle }: { claim: { contactEmail: string }; token: string; listingTitle: string }
) {
  await sendDirectoryEmail({
    workspaceId: site.id,
    to: claim.contactEmail,
    subject: `Confirm you are with ${listingTitle}`,
    lines: [
      `Somebody asked to look after the ${listingTitle} page on ${site.name}, using this address.`,
      "Click the button to confirm the address is yours. An admin then checks the request by hand.",
      "If this was not you, ignore this email and nothing happens.",
    ],
    action: {
      label: "Confirm this address",
      url: `${site.url}/api/directory-verify?kind=claim&token=${encodeURIComponent(token)}`,
    },
  })
}

const claimClaimFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(claimInput)
  .handler(async ({ data, context }): Promise<{ sent: boolean }> => {
    const site = await siteTakingClaims()
    await limitClaimEmails(context.user.id)
    await emailClaimLink(site, await createClaim(site.id, data.listingId, context.user.id, data))
    return { sent: true }
  })

const resendClaimFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: z.string().min(1).max(36), change: claimInput.omit({ listingId: true }).optional() }))
  .handler(async ({ data, context }): Promise<{ sentTo: string }> => {
    const site = await siteTakingClaims()
    await limitClaimEmails(context.user.id)
    const sent = await resendClaim(site.id, data.listingId, context.user.id, data.change ?? null)
    if (!sent) throw new Error("That request is already confirmed, or is gone. Reload the page to see where it stands.")
    await emailClaimLink(site, sent)
    return { sentTo: sent.claim.contactEmail }
  })

/**
 * Emails a fresh link for this person's own unconfirmed claim, and stops the
 * one before it. With `change`, the claim takes what was typed first, which
 * is how a wrong email is put right.
 */
export function sendClaimLinkAgain(input: { listingId: string; change?: Omit<Parameters<typeof submitClaim>[0], "listingId"> }) {
  return resendClaimFn({ data: input })
}

const loadUnconfirmedClaimFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ listingId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const site = await visitorSite()
    return site ? unconfirmedClaimOf(site.id, data.listingId, context.user.id) : null
  })

/**
 * What this person typed into their unconfirmed claim. Read when they click
 * Use another email, and never part of the listing's page, which is kept for
 * every visitor.
 */
export function loadMyUnconfirmedClaim(listingId: string) {
  return loadUnconfirmedClaimFn({ data: { listingId } })
}

/** Asks for a listing and emails the business address a link to prove it. */
export function submitClaim(input: {
  listingId: string
  contactEmail: string
  claimantName: string
  roleTitle?: string
  phone?: string
  message?: string
  proofUrl?: string
}) {
  return claimClaimFn({ data: input })
}

const pageInput = {
  search: z.string().max(120).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(200).optional(),
  ...requestSortInput,
}
type PageInput = { search?: string; page?: number; limit?: number } & RequestSort

export type ClaimsPage = { claims: ClaimSummary[]; total: number; page: number; pageSize: number }

const loadClaimsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ status: z.enum(REVIEW_STATUSES).optional(), ...pageInput }))
  .handler(async ({ data: { page = 1, limit: pageSize = 50, ...options }, context }): Promise<ClaimsPage> => {
    const site = await workspaceIdForRequest(context.user.id)
    return { ...(await listClaims(site, { ...options, limit: pageSize, offset: (page - 1) * pageSize })), page, pageSize }
  })

export function loadClaimsPage(input: PageInput & { status?: ReviewStatus }) {
  return loadClaimsPageFn({ data: input })
}

export type EditRequestsPage = { requests: EditRequestSummary[]; total: number; page: number; pageSize: number }

const loadEditRequestsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ status: z.enum(EDIT_REQUEST_STATUSES).optional(), ...pageInput }))
  .handler(async ({ data: { page = 1, limit: pageSize = 50, ...options }, context }): Promise<EditRequestsPage> => {
    const site = await workspaceIdForRequest(context.user.id)
    return { ...(await listEditRequests(site, { ...options, limit: pageSize, offset: (page - 1) * pageSize })), page, pageSize }
  })

export function loadEditRequestsPage(input: PageInput & { status?: EditRequestStatus }) {
  return loadEditRequestsPageFn({ data: input })
}

const decideClaimFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: z.string().min(1).max(36),
      decision: z.enum(["approve", "reject"]),
      note: z.string().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const result = await reviewClaim(site, data.id, {
      decision: data.decision,
      note: data.note,
      reviewerId: context.user.id,
    })

    const { listingId, userId } = result.claim
    await ringBell(
      data.decision === "approve"
        ? {
            siteId: site,
            to: { userId },
            text: `You now look after ${result.listingTitle}`,
            href: `/my/business?listing=${listingId}`,
          }
        : {
            siteId: site,
            to: { userId },
            text: `Your request for ${result.listingTitle} was not approved`,
            href: "/my",
          }
    )
    // Telling the claimant is a courtesy, not part of the decision, so a
    // failure is reported rather than thrown, and the screen says so.
    let emailed = false
    try {
      const sent = await sendDirectoryEmail({
        workspaceId: site,
        to: result.claimantEmail,
        subject:
          data.decision === "approve"
            ? `You now look after ${result.listingTitle}`
            : `About your request for ${result.listingTitle}`,
        lines:
          data.decision === "approve"
            ? [
                `Your request for ${result.listingTitle} was approved.`,
                // **No button, deliberately.** The session cookie belongs to
                // one host, and they signed in on the site's own address — a
                // link to the deployment's address would land them signed out
                // and looking at an empty page. Told in words, they open My
                // listings where they already are.
                "Open your dashboard on the same site you signed in to, and you can suggest changes there. An admin checks each one before it goes live.",
                result.claim.reviewNote,
              ].filter(Boolean)
            : [
                `We are not able to hand you ${result.listingTitle} at the moment.`,
                result.claim.reviewNote ||
                  "If you think this is a mistake, reply to this email.",
              ],
      })
      emailed = sent.delivered
    } catch {
      // The decision stands. `emailed` stays false.
    }

    return { status: result.claim.status, emailed }
  })

/**
 * Approve or reject a claim. `emailed` is whether the claimant was told:
 * false covers a provider that refused the message and a site with no email
 * key, and the decision holds either way.
 */
export function decideClaim(input: {
  id: string
  decision: "approve" | "reject"
  note?: string
}) {
  return decideClaimFn({ data: input })
}

const decideEditRequestFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: z.string().min(1).max(36),
      decision: z.enum(["approve", "reject"]),
      note: z.string().max(500).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const result = await reviewEditRequest(site, data.id, {
      decision: data.decision,
      note: data.note,
      reviewerId: context.user.id,
    })

    await ringBell({
      siteId: site,
      to: { ownerOfListing: result.listingId },
      text:
        data.decision === "approve"
          ? `Your changes to ${result.listingTitle} are live`
          : `Your changes to ${result.listingTitle} were not applied`,
      href: `/my/business/listing?listing=${result.listingId}`,
    })
    let emailed = false
    try {
      const sent = await sendDirectoryEmail({
        workspaceId: site,
        to: result.ownerEmail,
        subject: `Your changes to ${result.listingTitle}`,
        lines:
          data.decision === "approve"
            ? [`Your changes to ${result.listingTitle} are live.`]
            : [
                `Your changes to ${result.listingTitle} were not applied.`,
                (data.note ?? "").trim() ||
                  "If you think this is a mistake, reply to this email.",
              ],
      })
      emailed = sent.delivered
    } catch {
      // The decision stands. `emailed` stays false, and the screen says so.
    }

    return { listingId: result.listingId, emailed }
  })

/** Apply or turn down an owner's changes. `emailed` is whether the owner was told. */
export function decideEditRequest(input: {
  id: string
  decision: "approve" | "reject"
  note?: string
}) {
  return decideEditRequestFn({ data: input })
}

const saveClaimSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      claimsEnabled: z.boolean(),
      claimButtonLabel: z.string().max(CLAIM_BUTTON_LABEL_MAX),
      claimPendingMessage: z.string().max(CLAIM_MESSAGE_TEXT_MAX),
      claimApprovedMessage: z.string().max(CLAIM_MESSAGE_TEXT_MAX),
    })
  )
  .handler(async ({ data, context }): Promise<DirectorySettings> => {
    return saveDirectorySettings(
      await workspaceIdForRequest(context.user.id),
      data
    )
  })

/** What this site says to the public about claiming. */
export function saveClaimSettings(input: {
  claimsEnabled: boolean
  claimButtonLabel: string
  claimPendingMessage: string
  claimApprovedMessage: string
}) {
  return saveClaimSettingsFn({ data: input })
}

const loadMyListingsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<OwnedListing[]> => {
    return onTheirSite(context.user, await listingsOwnedBy(context.user.id))
  })

export function loadMyListings() {
  return loadMyListingsFn()
}

const proposeListingChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({
      claimId: z.string().min(1).max(36),
      title: z.string().max(200).optional(),
      metaDescription: z.string().max(300).optional(),
      featuredImage: z.string().max(600).optional(),
      // Trees, checked by their own cleaners on the server. Anything may
      // arrive; only the allowed shapes survive.
      contactLinks: z.unknown().optional(),
      body: z.unknown().optional(),
      hours: z.unknown().optional(),
      gallery: z.array(z.string().max(600)).max(MAX_LISTING_GALLERY_IMAGES).optional(),
      customValues: z.unknown().optional(),
      categoryId: z.string().min(1).max(36).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    // **Every one of these emails the admins.** A pending request replaces the
    // one before it, so the table cannot grow — but without a limit here an
    // owner could send a hundred and put a hundred messages in somebody's
    // inbox, on the site's own sender. Generous enough that nobody editing
    // their page in good faith will ever meet it.
    await enforceRateLimit(`directory-owner-edit:${context.user.id}`, {
      maxAttempts: 20,
      windowSeconds: 60 * 60,
    })

    const { claimId, ...changes } = data
    const result = await requestOwnerEdit(context.user.id, claimId, changes)
    await tellAdminsAboutEditRequest(result.workspaceId, result.listingTitle)
    return { id: result.id }
  })

const withdrawChangeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ requestId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => withdrawOwnerEdit(context.user.id, data.requestId))

/** "Withdraw change": the owner's own change, taken back while it still waits for the admin. */
export function withdrawMyListingChange(requestId: string) {
  return withdrawChangeFn({ data: { requestId } })
}

/** An owner asking for a change. Nothing reaches the public page until approved. */
export function proposeListingChange(input: {
  claimId: string
  title?: string
  metaDescription?: string
  featuredImage?: string
  contactLinks?: unknown
  body?: unknown
  hours?: unknown
  /** Every photo after the main one, in order. */
  gallery?: string[]
  /** Only the site's own fields that changed. */
  customValues?: unknown
  categoryId?: string
}) {
  return proposeListingChangeFn({ data: input })
}

export type { ClaimSummary, EditRequestSummary, OwnedListing }
