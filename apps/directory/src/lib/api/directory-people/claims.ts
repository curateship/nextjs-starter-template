import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { CLAIM_MESSAGE_MAX } from "@/lib/directory/field-lengths"
import { type RequestSort, requestSortInput } from "@/lib/directory/request-sort"
import { REVIEW_STATUSES } from "@/lib/directory/review-status"
import {
  PERSON_AREAS_MAX,
  PERSON_EMAIL_MAX,
  PERSON_LINK_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_PLACES_MAX,
} from "@/lib/directory-people/person-fields"
import { personDetailsShape } from "@/lib/directory-people/person-input"
import type { PersonOwnerChanges } from "@/lib/directory-people/person-owner"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { emailedAnswer } from "@/server/directory-people/answer-email"
import {
  claimPersonThroughListing,
  createPersonClaim,
  findPersonClaim,
  listPersonClaims,
  PERSON_CLAIM_ERRORS,
  resendPersonClaim,
  reviewPersonClaim,
  unconfirmedPersonClaimOf,
  type OwnListingPerson,
  type PersonClaimInput,
  type PersonClaimSummary,
  type SentPersonClaim,
} from "@/server/directory-people/claims"
import { claimableAtOwnListings, ownPersonViews, personPagesOf, placesToPick, type OwnPersonPage } from "@/server/directory-people/own-pages"
import {
  findPersonEdit,
  requestPersonEdit,
  reviewPersonEdit,
  withdrawPersonEdit,
  type PersonEditSummary,
} from "@/server/directory-people/person-edits"
import { takeOverPages } from "@/server/directory-people/suggestions"
import { siteWithPeople } from "@/server/directory-people/visitor-site"
import { sendDirectoryEmail } from "@/server/directory/mail"
import { tellAdminsAboutPerson } from "@/server/directory/notify"
import type { VisitorSite } from "@/server/directory/public"
import { directorySettingsFor } from "@/server/directory/settings"
import { adminGet, adminPost, userGet, userPost } from "@/server/guards"
import { ringBell } from "@/server/my-dashboard/notices"
import { onTheirSite } from "@/server/my-dashboard/who"
import { readerSiteUrl } from "@/server/posts/own-links"
import type { ListingChoice } from "@/server/posts/posts"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getClaimErrorMessage } from "../directory/claims"

export type { OwnListingPerson, OwnPersonPage, PersonClaimInput, PersonClaimSummary, PersonEditSummary }

/**
 * Looking after a page of one's own (task people/01, Parts 49 to 51), and the
 * admin's answers. Every door needs an account, as a listing's claims do.
 */

export const getPersonClaimErrorMessage = getClaimErrorMessage

const id = z.string().min(1).max(36)

/** The site being visited, while its people can be seen and it takes claims. Never named by the request. */
async function siteTakingPeopleClaims(): Promise<VisitorSite> {
  const open = await siteWithPeople()
  if (!open) throw new Error(PERSON_CLAIM_ERRORS.gone)
  if (!(await directorySettingsFor(open.site.id)).claimsEnabled) throw new Error("This site is not taking claims at the moment.")
  return open.site
}

/** One limit for every way of being sent a link. */
const limitClaimEmails = (userId: string) => enforceRateLimit(`person-claim:${userId}`, { maxAttempts: 5, windowSeconds: 60 * 60 })

async function emailClaimLink(site: VisitorSite, { contactEmail, token, personName }: SentPersonClaim) {
  await sendDirectoryEmail({
    workspaceId: site.id,
    to: contactEmail,
    subject: `Confirm you are ${personName}`,
    lines: [
      `Somebody asked to look after ${personName}'s page on ${site.name}, using this address.`,
      "Click the button to confirm the address is yours. An admin then checks the request by hand.",
      "If this was not you, ignore this email and nothing happens.",
    ],
    action: {
      label: "Confirm this address",
      url: `${site.url}/api/directory-verify?kind=person-claim&token=${encodeURIComponent(token)}`,
    },
  })
}

const typedClaim = z.object({
  contactEmail: z.string().min(3).max(PERSON_EMAIL_MAX),
  proofUrl: z.string().max(2000).optional(),
  message: z.string().max(CLAIM_MESSAGE_MAX).optional(),
})

const claimPersonFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(typedClaim.extend({ personId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    const site = await siteTakingPeopleClaims()
    await limitClaimEmails(context.user.id)
    await emailClaimLink(site, await createPersonClaim(site.id, data.personId, context.user.id, data))
  })

/** Asks for a page and emails a link that proves the address. */
export function submitPersonClaim(personId: string, typed: PersonClaimInput) {
  return claimPersonFn({ data: { personId, ...typed } })
}

const resendFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ personId: id, change: typedClaim.optional() }))
  .handler(async ({ data, context }): Promise<{ sentTo: string }> => {
    const site = await siteTakingPeopleClaims()
    await limitClaimEmails(context.user.id)
    const sent = await resendPersonClaim(site.id, data.personId, context.user.id, data.change ?? null)
    if (!sent) throw new Error("That request is already confirmed, or is gone. Reload the page to see where it stands.")
    await emailClaimLink(site, sent)
    return { sentTo: sent.contactEmail }
  })

/** A fresh link for their own unconfirmed claim. With `change`, the claim takes what was typed first. */
export function sendPersonClaimLinkAgain(personId: string, change?: PersonClaimInput) {
  return resendFn({ data: { personId, change } })
}

const loadUnconfirmedFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ personId: id }))
  .handler(async ({ data, context }) => {
    const open = await siteWithPeople()
    return open ? unconfirmedPersonClaimOf(open.site.id, data.personId, context.user.id) : null
  })

/** What they typed into their unconfirmed claim, read when they click Use another email. */
export function loadMyUnconfirmedPersonClaim(personId: string) {
  return loadUnconfirmedFn({ data: { personId } })
}

const thisIsMeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ personId: id, listingId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    // The site is the listing's own, not the visited one, so the answer never depends on the address it came from.
    const person = (await claimableAtOwnListings(context.user.id)).find(
      (each) => each.personId === data.personId && each.listingId === data.listingId
    )
    if (!person) throw new Error(PERSON_CLAIM_ERRORS.gone)
    await limitClaimEmails(context.user.id)
    const { personName, listingTitle } = await claimPersonThroughListing(person.siteId, data.personId, context.user, data.listingId)
    await tellAdminsAboutPerson(person.siteId, { kind: "claim", name: personName, provedBy: listingTitle })
  })

/** "This is me", said by whoever looks after a listing this person works at. */
export function claimThroughListing(input: { personId: string; listingId: string }) {
  return thisIsMeFn({ data: input })
}

// ---------------------------------------------------------------------------
// The business dashboard
// ---------------------------------------------------------------------------

export type MyPersonPages = { pages: OwnPersonPage[]; claimable: OwnListingPerson[] }

const loadMyPagesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<MyPersonPages> => {
    // First, so a page accepted from "This is me" is in the list below.
    await takeOverPages(context.user.id)
    const [pages, claimable] = await Promise.all([personPagesOf(context.user.id), claimableAtOwnListings(context.user.id)])
    return { pages: await onTheirSite(context.user, pages), claimable: await onTheirSite(context.user, claimable) }
  })

export function loadMyPersonPages() {
  return loadMyPagesFn()
}

const ownerChanges = z
  .object({
    firstName: personDetailsShape.firstName,
    lastName: personDetailsShape.lastName,
    nameBefore: personDetailsShape.nameBefore,
    nameAfter: personDetailsShape.nameAfter,
    otherNames: personDetailsShape.otherNames,
    tagline: personDetailsShape.tagline,
    photo: personDetailsShape.photo,
    gallery: personDetailsShape.gallery,
    body: personDetailsShape.body,
    phone: personDetailsShape.phone,
    website: z.string().max(PERSON_LINK_MAX),
    socialLinks: personDetailsShape.socialLinks,
    mainButton: personDetailsShape.mainButton,
    bookUrl: personDetailsShape.bookUrl,
    places: z
      .array(
        z.object({ listingId: id.nullable(), name: z.string().max(PERSON_PLACE_NAME_MAX), address: z.string().max(PERSON_PLACE_ADDRESS_MAX) })
      )
      .max(PERSON_PLACES_MAX),
    areaIds: z.array(id).max(PERSON_AREAS_MAX),
    customValues: personDetailsShape.customValues,
  })
  .partial()

const proposeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ claimId: id, changes: ownerChanges }))
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    // Each one emails the admins, so a loop must not fill their inbox.
    await enforceRateLimit(`person-edit:${context.user.id}`, { maxAttempts: 20, windowSeconds: 60 * 60 })
    const sent = await requestPersonEdit(context.user.id, data.claimId, data.changes)
    await tellAdminsAboutPerson(sent.siteId, { kind: "change", name: sent.personName })
    return { id: sent.id }
  })

/** "Send these changes for approval" on their own page's card. */
export function proposePersonChange(claimId: string, changes: PersonOwnerChanges) {
  return proposeFn({ data: { claimId, changes } })
}

const findPlacesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ claimId: id, search: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<ListingChoice[]> => {
    await enforceRateLimit(`person-places:${context.user.id}`, { maxAttempts: 300, windowSeconds: 60 * 60 })
    return placesToPick(context.user.id, data.claimId, data.search)
  })

/** The published listings of the page's own site, for "Add a place" on the business dashboard. */
export function findPlacesForMyPage(claimId: string, search: string) {
  return findPlacesFn({ data: { claimId, search } })
}

const withdrawFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ id }))
  .handler(({ data, context }) => withdrawPersonEdit(context.user.id, data.id))

export function withdrawPersonChange(editId: string) {
  return withdrawFn({ data: { id: editId } })
}

const viewsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ claimId: id, days: z.union([z.literal(7), z.literal(30), z.literal(365)]) }))
  .handler(({ data, context }) => ownPersonViews(context.user.id, data.claimId, data.days))

export function loadMyPersonViews(claimId: string, days: 7 | 30 | 365) {
  return viewsFn({ data: { claimId, days } })
}

// ---------------------------------------------------------------------------
// The admin's side
// ---------------------------------------------------------------------------

export type PersonClaimsPage = { claims: PersonClaimSummary[]; total: number; page: number; pageSize: number }

const loadClaimsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      status: z.enum(REVIEW_STATUSES).exclude(["pending_verification"]).optional(),
      search: z.string().max(120).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
      ...requestSortInput,
    })
  )
  .handler(async ({ data, context }): Promise<PersonClaimsPage> => {
    const page = data.page ?? 1
    const pageSize = data.limit ?? 50
    const found = await listPersonClaims(await workspaceIdForRequest(context.user.id), {
      status: data.status,
      search: data.search,
      sort: data.sort,
      direction: data.direction,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { ...found, page, pageSize }
  })

export function loadPersonClaims(input: {
  status?: "pending_review" | "approved" | "rejected"
  search?: string
  page?: number
  limit?: number
} & RequestSort) {
  return loadClaimsFn({ data: input })
}

const loadClaimFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => findPersonClaim(await workspaceIdForRequest(context.user.id), data.id))

export function loadPersonClaim(claimId: string) {
  return loadClaimFn({ data: { id: claimId } })
}

const loadEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => findPersonEdit(await workspaceIdForRequest(context.user.id), data.id))

export function loadPersonEdit(editId: string) {
  return loadEditFn({ data: { id: editId } })
}

const answer = z.object({ id, decision: z.enum(["approve", "reject"]), note: z.string().max(500).optional() })
export type PersonAnswer = z.infer<typeof answer>

const NOT_AGREED = "If you think this is a mistake, reply to this email."

const decideClaimFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(answer)
  .handler(async ({ data, context }): Promise<{ emailed: boolean }> => {
    const site = await workspaceIdForRequest(context.user.id)
    const { claim, personName } = await reviewPersonClaim(site, data.id, { ...data, reviewerId: context.user.id })
    const yes = data.decision === "approve"
    await ringBell({
      siteId: site,
      to: { userId: claim.userId },
      text: yes ? `You now look after ${personName}'s page` : `Your request for ${personName}'s page was not approved`,
      href: yes ? "/my/business/people" : "/my",
    })
    return {
      emailed: await emailedAnswer({
        workspaceId: site,
        to: claim.contactEmail,
        subject: yes ? `You now look after ${personName}'s page` : `About your request for ${personName}'s page`,
        lines: yes
          ? [
              `Your request for ${personName}'s page was approved.`,
              "Open your dashboard, signed in with the account you asked from, to change what the page says. An admin checks each change before it goes live.",
              claim.reviewNote,
            ].filter(Boolean)
          : [`We can't hand you ${personName}'s page at the moment.`, claim.reviewNote || NOT_AGREED],
        action: yes ? { label: "Open your dashboard", url: `${await readerSiteUrl(site)}/my/business/people` } : undefined,
      }),
    }
  })

/** `emailed` is whether they were told. The answer holds either way. */
export function decidePersonClaim(input: PersonAnswer) {
  return decideClaimFn({ data: input })
}

const decideEditFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(answer)
  .handler(async ({ data, context }): Promise<{ personId: string; emailed: boolean }> => {
    const site = await workspaceIdForRequest(context.user.id)
    const { personId, personName, contactEmail, userId } = await reviewPersonEdit(site, data.id, {
      ...data,
      reviewerId: context.user.id,
    })
    await ringBell({
      siteId: site,
      to: { userId },
      text:
        data.decision === "approve" ? `Your changes to ${personName}'s page are live` : `Your changes to ${personName}'s page were not made`,
      href: "/my/business/people",
    })
    return {
      personId,
      emailed: await emailedAnswer({
        workspaceId: site,
        to: contactEmail,
        subject: `Your changes to ${personName}'s page`,
        lines:
          data.decision === "approve"
            ? [`Your changes to ${personName}'s page are live.`, (data.note ?? "").trim()].filter(Boolean)
            : [`Your changes to ${personName}'s page were not made.`, (data.note ?? "").trim() || NOT_AGREED],
      }),
    }
  })

export function decidePersonEdit(input: PersonAnswer) {
  return decideEditFn({ data: input })
}
