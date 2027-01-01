import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm"

import { sanitizeContactHref } from "@/lib/directory/contact-links"
import { CLAIM_MESSAGE_MAX } from "@/lib/directory/field-lengths"
import type { RequestSort } from "@/lib/directory/request-sort"
import type { ReviewStatus } from "@/lib/directory/review-status"
import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { PERSON_EMAIL_MAX, personName, type PhotoFocus } from "@/lib/directory-people/person-fields"
import type { PersonClaimDoor } from "@/lib/directory-people/person-owner"
import { hashToken, now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { peoplePagesOnSite } from "@/server/directory-people/access"
import { BY_NAME, detailsOfRow, matchesPersonName } from "@/server/directory-people/people"
import {
  directoryPeople,
  directoryPersonClaims,
  directoryPersonPlaces,
  type DirectoryPersonClaimRow,
} from "@/server/directory-people/schema"
import { emailMatchesWebsite, freshLink } from "@/server/directory/claims"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { requestOrder } from "@/server/directory/request-order"
import { isUniqueClash } from "@/server/directory/unique-clash"
import { customShellUsers } from "@/server/schema"

/**
 * Who looks after a person's page (task people/01, Parts 49 to 51), by the
 * listing's own three rules (`server/directory/claims.ts`): a claim needs an
 * account, one approved claim to a page, and an admin says yes to each.
 *
 * - **The email is private.** It is proved by a link, shown to the admin, and
 *   never put on the page or sent to a visitor.
 * - **"This is me" from a listing's owner** needs no email: the listing's own
 *   approved claim proved them already. It waits for the admin all the same,
 *   and it names the listing. Only the owner may connect the two, because the
 *   site never tells a visitor who owns a listing.
 * - **Somebody who passed away** has no "Is this you?". Everybody else with a
 *   page can claim it, those off the lists included.
 */

const APPROVED_INDEX = "ux_directory_person_claims_approved"

export const PERSON_CLAIM_ERRORS = {
  gone: "That page no longer exists.",
  taken: "Somebody already looks after this page. If that is wrong, use Report a problem on it.",
  asked: "You have already asked for this one. We are still looking at it.",
  notYours: "You do not look after that page.",
  answered: "Somebody has already dealt with this one.",
} as const

export type PersonClaimInput = { contactEmail: string; proofUrl?: string; message?: string }

/** The one with a page somebody can claim: published or off the lists, and alive. */
const claimable = (siteId: string) => and(peoplePagesOnSite(siteId), sql`${directoryPeople.leftReason} is distinct from 'passed'`)

async function claimablePerson(siteId: string, personId: string, database: CustomShellDb) {
  const [person] = await database
    .select({
      firstName: directoryPeople.firstName,
      lastName: directoryPeople.lastName,
      slug: directoryPeople.slug,
      website: directoryPeople.website,
    })
    .from(directoryPeople)
    .where(and(claimable(siteId), eq(directoryPeople.id, personId)))
    .limit(1)
  if (!person) throw new Error(PERSON_CLAIM_ERRORS.gone)
  return { ...person, name: personName(person) }
}

/** Whether a page is taken, and where this account's own claim on it stands. */
async function claimState(siteId: string, personId: string, userId: string | null, database: CustomShellDb) {
  const rows = await database
    .select({ userId: directoryPersonClaims.userId, status: directoryPersonClaims.status })
    .from(directoryPersonClaims)
    .where(and(eq(directoryPersonClaims.workspaceId, siteId), eq(directoryPersonClaims.personId, personId)))
    .orderBy(desc(directoryPersonClaims.createdAt), desc(directoryPersonClaims.id))
  const ours = userId ? rows.filter((row) => row.userId === userId) : []
  // An approved claim is the only one worth telling when there are several.
  const mine = (ours.find((row) => row.status === "approved") ?? ours[0])?.status as ReviewStatus | undefined
  return { claimed: rows.some((row) => row.status === "approved"), mine: mine ?? null }
}

/** This listing, when it is this account's own and this person works at it. */
async function ownListingOf(siteId: string, personId: string, userId: string, listingId: string, database: CustomShellDb) {
  const [row] = await database
    .select({ id: directoryListings.id, title: directoryListings.title })
    .from(directoryPersonPlaces)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryPersonPlaces.listingId))
    .innerJoin(
      directoryClaims,
      and(eq(directoryClaims.listingId, directoryListings.id), eq(directoryClaims.userId, userId), eq(directoryClaims.status, "approved"))
    )
    .where(
      and(
        eq(directoryListings.workspaceId, siteId),
        eq(directoryPersonPlaces.personId, personId),
        eq(directoryListings.id, listingId)
      )
    )
    .limit(1)
  return row ?? null
}

/** What "Is this you?" says to this visitor. It never names who looks after the page. */
export async function personClaimDoor(
  siteId: string,
  personId: string,
  userId: string | null,
  database: CustomShellDb = db
): Promise<PersonClaimDoor> {
  const state = await claimState(siteId, personId, userId, database)
  const asks = userId && !state.claimed && (state.mine === null || state.mine === "rejected")
  const here = asks ? (await peopleAtOwnListings(userId, database)).find((each) => each.siteId === siteId && each.personId === personId) : undefined
  return { ...state, signedIn: Boolean(userId), through: here ? { id: here.listingId, title: here.listingTitle } : null }
}

function readTyped(input: PersonClaimInput, website: string) {
  const contactEmail = input.contactEmail.trim().toLowerCase().slice(0, PERSON_EMAIL_MAX)
  if (!looksLikeEmail(contactEmail)) throw new Error("That does not look like an email address.")
  return {
    contactEmail,
    message: (input.message ?? "").trim().slice(0, CLAIM_MESSAGE_MAX),
    // An admin clicks it from their own screen, so an unsafe link is dropped and not stored.
    proofUrl: sanitizeContactHref(input.proofUrl ?? "").slice(0, 2000),
    emailDomainMatches: emailMatchesWebsite(contactEmail, website),
  }
}

async function requireOpenClaim(siteId: string, personId: string, userId: string, database: CustomShellDb) {
  const state = await claimState(siteId, personId, userId, database)
  if (state.claimed) throw new Error(PERSON_CLAIM_ERRORS.taken)
  if (state.mine === "pending_verification" || state.mine === "pending_review") throw new Error(PERSON_CLAIM_ERRORS.asked)
}

export type SentPersonClaim = { contactEmail: string; token: string; personName: string }

/** Somebody asking for their page. The plain token is readable only here; the table keeps its hash. */
export async function createPersonClaim(
  siteId: string,
  personId: string,
  userId: string,
  input: PersonClaimInput,
  database: CustomShellDb = db
): Promise<SentPersonClaim> {
  const person = await claimablePerson(siteId, personId, database)
  const typed = readTyped(input, person.website)
  await requireOpenClaim(siteId, personId, userId, database)
  const at = now()
  const { token, link } = freshLink(at)
  await database.insert(directoryPersonClaims).values({
    id: uuid(),
    workspaceId: siteId,
    personId,
    userId,
    ...typed,
    status: "pending_verification",
    ...link,
    createdAt: at,
  })
  return { contactEmail: typed.contactEmail, token, personName: person.name }
}

/** This account's own claim while its email is unconfirmed, and never anybody else's. */
const theirUnconfirmed = (siteId: string, personId: string, userId: string) =>
  and(
    eq(directoryPersonClaims.workspaceId, siteId),
    eq(directoryPersonClaims.personId, personId),
    eq(directoryPersonClaims.userId, userId),
    eq(directoryPersonClaims.status, "pending_verification")
  )

export async function unconfirmedPersonClaimOf(
  siteId: string,
  personId: string,
  userId: string,
  database: CustomShellDb = db
): Promise<Required<PersonClaimInput> | null> {
  const [row] = await database
    .select({
      contactEmail: directoryPersonClaims.contactEmail,
      proofUrl: directoryPersonClaims.proofUrl,
      message: directoryPersonClaims.message,
    })
    .from(directoryPersonClaims)
    .where(theirUnconfirmed(siteId, personId, userId))
    .limit(1)
  return row ?? null
}

/** A fresh link for a claim whose email was lost or mistyped. With `input`, the claim takes what was typed too. */
export async function resendPersonClaim(
  siteId: string,
  personId: string,
  userId: string,
  input: PersonClaimInput | null,
  database: CustomShellDb = db
): Promise<SentPersonClaim | null> {
  const person = await claimablePerson(siteId, personId, database)
  if ((await claimState(siteId, personId, userId, database)).claimed) throw new Error(PERSON_CLAIM_ERRORS.taken)
  const { token, link } = freshLink(now())
  const [row] = await database
    .update(directoryPersonClaims)
    .set({ ...(input ? readTyped(input, person.website) : {}), ...link })
    .where(theirUnconfirmed(siteId, personId, userId))
    .returning({ contactEmail: directoryPersonClaims.contactEmail })
  return row ? { contactEmail: row.contactEmail, token, personName: person.name } : null
}

export type VerifiedPersonClaim =
  | { outcome: "verified" | "expired"; siteId: string; personName: string; slug: string }
  | { outcome: "unknown" }
  /** `waiting` is whether an admin still has it to answer. */
  | { outcome: "already"; waiting: boolean }

/** The link in the email was clicked. */
export async function verifyPersonClaim(token: string, database: CustomShellDb = db): Promise<VerifiedPersonClaim> {
  const [row] = await database
    .select({ claim: directoryPersonClaims, person: directoryPeople })
    .from(directoryPersonClaims)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
    .where(eq(directoryPersonClaims.verifyTokenHash, hashToken(token)))
    .limit(1)
  if (!row) return { outcome: "unknown" }
  const { claim } = row
  if (claim.status !== "pending_verification") return { outcome: "already", waiting: claim.status === "pending_review" }
  const about = { siteId: claim.workspaceId, personName: personName(row.person), slug: row.person.slug }
  const at = now()
  if (!claim.verifyExpiresAt || claim.verifyExpiresAt <= at) return { outcome: "expired", ...about }
  // Two clicks at the same moment: only one of them confirms it.
  const [confirmed] = await database
    .update(directoryPersonClaims)
    .set({ status: "pending_review", verifiedAt: at, verifyExpiresAt: null, updatedAt: at })
    .where(and(eq(directoryPersonClaims.id, claim.id), eq(directoryPersonClaims.status, "pending_verification")))
    .returning({ id: directoryPersonClaims.id })
  return confirmed ? { outcome: "verified", ...about } : { outcome: "already", waiting: true }
}

/** "This is me", from somebody who looks after a listing this person works at. No email: that claim proved them. */
export async function claimPersonThroughListing(
  siteId: string,
  personId: string,
  user: { id: string; email: string },
  listingId: string,
  database: CustomShellDb = db
): Promise<{ personName: string; listingTitle: string }> {
  const person = await claimablePerson(siteId, personId, database)
  const listing = await ownListingOf(siteId, personId, user.id, listingId, database)
  if (!listing) throw new Error("You do not look after a listing they work at.")
  // Their unconfirmed claim by email, if there is one, gives way to this better proof.
  const state = await claimState(siteId, personId, user.id, database)
  if (state.claimed) throw new Error(PERSON_CLAIM_ERRORS.taken)
  if (state.mine === "pending_review") throw new Error(PERSON_CLAIM_ERRORS.asked)
  const [proved] = await database
    .select({ email: directoryClaims.contactEmail })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.listingId, listing.id), eq(directoryClaims.userId, user.id), eq(directoryClaims.status, "approved")))
    .limit(1)
  const at = now()
  await database.transaction(async (tx) => {
    await tx.delete(directoryPersonClaims).where(theirUnconfirmed(siteId, personId, user.id))
    await tx.insert(directoryPersonClaims).values({
      id: uuid(),
      workspaceId: siteId,
      personId,
      userId: user.id,
      contactEmail: proved?.email ?? user.email,
      provedByListingId: listing.id,
      status: "pending_review",
      verifiedAt: at,
      createdAt: at,
      updatedAt: at,
    })
  })
  return { personName: person.name, listingTitle: listing.title }
}

export type OwnListingPerson = {
  siteId: string
  listingId: string
  listingTitle: string
  personId: string
  name: string
  mine: ReviewStatus | null
}

/**
 * Everybody unclaimed at this account's listings, for "This is me" on My
 * listings. A site where this account has asked for a page, or holds one,
 * offers only that one: a person is one of their staff, not all of them.
 */
export async function peopleAtOwnListings(userId: string, database: CustomShellDb = db): Promise<OwnListingPerson[]> {
  const rows = await database
    .select({
      siteId: directoryListings.workspaceId,
      listingId: directoryListings.id,
      listingTitle: directoryListings.title,
      personId: directoryPeople.id,
      firstName: directoryPeople.firstName,
      lastName: directoryPeople.lastName,
      mine: sql<ReviewStatus | null>`(
        select claim.status from directory_person_claims claim
        where claim.person_id = "directory_people"."id" and claim.user_id = ${userId}
        order by claim.created_at desc, claim.id desc limit 1
      )`,
    })
    .from(directoryClaims)
    .innerJoin(directoryListings, eq(directoryListings.id, directoryClaims.listingId))
    .innerJoin(directoryPersonPlaces, eq(directoryPersonPlaces.listingId, directoryListings.id))
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonPlaces.personId))
    .where(
      and(
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved"),
        inArray(directoryPeople.status, ["published", "left"]),
        sql`${directoryPeople.leftReason} is distinct from 'passed'`,
        sql`not exists (
          select 1 from directory_person_claims taken
          where taken.person_id = "directory_people"."id" and taken.status = 'approved'
        )`,
        sql`not exists (
          select 1 from directory_person_claims other
          where other.workspace_id = "directory_people"."workspace_id" and other.user_id = ${userId}
            and other.person_id <> "directory_people"."id" and other.status in ('pending_review', 'approved')
        )`
      )
    )
    .orderBy(asc(directoryPersonPlaces.listingPosition), asc(directoryPeople.id))
  return rows.map(({ firstName, lastName, ...row }) => ({ ...row, name: personName({ firstName, lastName }) }))
}

// ---------------------------------------------------------------------------
// The admin's side
// ---------------------------------------------------------------------------

export type PersonClaimSummary = {
  id: string
  personId: string
  personName: string
  personSlug: string
  face: { firstName: string; lastName: string; photo: string; photoFocus: PhotoFocus }
  contactEmail: string
  proofUrl: string
  message: string
  emailDomainMatches: boolean
  /** The address is the private email an admin wrote on the page. */
  isPrivateEmail: boolean
  /** The listing whose own claim proved this one, in place of an email. */
  provedBy: { id: string; title: string } | null
  accountName: string
  accountEmail: string
  status: ReviewStatus
  reviewNote: string
  reviewedAt: Date | null
  createdAt: Date
}

function faceOf(person: Parameters<typeof detailsOfRow>[0]): PersonClaimSummary["face"] {
  const { firstName, lastName, photo, photoFocus } = detailsOfRow(person)
  return { firstName, lastName, photo, photoFocus }
}

/** What an admin reads. A claim nobody has confirmed the email of is not work, so it is left out. */
async function readClaims(
  where: SQL | undefined,
  database: CustomShellDb,
  { limit, offset, ...order }: { limit: number; offset: number } & RequestSort
): Promise<PersonClaimSummary[]> {
  const rows = await database
    .select({
      claim: directoryPersonClaims,
      person: directoryPeople,
      listingTitle: directoryListings.title,
      accountName: customShellUsers.name,
      accountEmail: customShellUsers.email,
    })
    .from(directoryPersonClaims)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryPersonClaims.userId))
    .leftJoin(directoryListings, eq(directoryListings.id, directoryPersonClaims.provedByListingId))
    .where(where)
    .orderBy(...requestOrder(order, { name: BY_NAME[0]!, at: directoryPersonClaims.createdAt, id: directoryPersonClaims.id }))
    .limit(limit)
    .offset(offset)
  return rows.map(({ claim, person, listingTitle, accountName, accountEmail }) => ({
    id: claim.id,
    personId: person.id,
    personName: personName(person),
    personSlug: person.slug,
    face: faceOf(person),
    contactEmail: claim.contactEmail,
    proofUrl: claim.proofUrl,
    message: claim.message,
    emailDomainMatches: claim.emailDomainMatches,
    isPrivateEmail: Boolean(person.privateEmail) && person.privateEmail === claim.contactEmail,
    provedBy: claim.provedByListingId ? { id: claim.provedByListingId, title: listingTitle ?? "" } : null,
    accountName,
    accountEmail,
    status: claim.status as ReviewStatus,
    reviewNote: claim.reviewNote,
    reviewedAt: claim.reviewedAt,
    createdAt: claim.createdAt,
  }))
}

const ANSWERABLE = ["pending_review", "approved", "rejected"]

/** Who looks after somebody's page, for the open person's panel. */
export async function approvedPersonClaim(siteId: string, personId: string, database: CustomShellDb = db): Promise<PersonClaimSummary | null> {
  const where = and(
    eq(directoryPersonClaims.workspaceId, siteId),
    eq(directoryPersonClaims.personId, personId),
    eq(directoryPersonClaims.status, "approved")
  )
  return (await readClaims(where, database, { limit: 1, offset: 0 }))[0] ?? null
}

export async function listPersonClaims(
  siteId: string,
  options: { status?: Exclude<ReviewStatus, "pending_verification">; search?: string; limit?: number; offset?: number } & RequestSort = {},
  database: CustomShellDb = db
): Promise<{ claims: PersonClaimSummary[]; total: number }> {
  const search = options.search?.trim()
  const pattern = `%${search}%`
  const where = and(
    eq(directoryPersonClaims.workspaceId, siteId),
    options.status ? eq(directoryPersonClaims.status, options.status) : inArray(directoryPersonClaims.status, ANSWERABLE),
    search
      ? or(
          matchesPersonName(search),
          ilike(directoryPersonClaims.contactEmail, pattern),
          ilike(customShellUsers.name, pattern),
          ilike(customShellUsers.email, pattern)
        )
      : undefined
  )
  const [claims, [counted]] = await Promise.all([
    readClaims(where, database, { sort: options.sort, direction: options.direction, limit: Math.min(Math.max(options.limit ?? 50, 1), 200), offset: Math.max(options.offset ?? 0, 0) }),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(directoryPersonClaims)
      .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
      .innerJoin(customShellUsers, eq(customShellUsers.id, directoryPersonClaims.userId))
      .where(where),
  ])
  return { claims, total: counted?.total ?? 0 }
}

/** One claim for Needs you, or null once it is gone. */
export async function findPersonClaim(siteId: string, id: string, database: CustomShellDb = db): Promise<PersonClaimSummary | null> {
  const where = and(
    eq(directoryPersonClaims.workspaceId, siteId),
    eq(directoryPersonClaims.id, id),
    inArray(directoryPersonClaims.status, ANSWERABLE)
  )
  const [claim] = await readClaims(where, database, { limit: 1, offset: 0 })
  return claim ?? null
}

export type ClaimAnswer = { decision: "approve" | "reject"; note?: string; reviewerId: string }

/** The columns an answer writes, for a claim, a change and a suggestion alike. */
export function answerColumns(input: Pick<ClaimAnswer, "note" | "reviewerId">, at: Date) {
  return { reviewedAt: at, reviewedByUserId: input.reviewerId, reviewNote: (input.note ?? "").trim().slice(0, 500), updatedAt: at }
}

/** The one-approved-claim index, told in a sentence. Anything else that failed is thrown as it is. */
export function refuseSecondClaim(error: unknown): never {
  if (isUniqueClash(error, APPROVED_INDEX)) throw new Error("Somebody else has already been given this page.")
  throw error
}

/** An admin's answer. The status is part of the match, so two admins never both answer one claim. */
export async function reviewPersonClaim(
  siteId: string,
  id: string,
  input: ClaimAnswer,
  database: CustomShellDb = db
): Promise<{ claim: DirectoryPersonClaimRow; personName: string; slug: string }> {
  const at = now()
  const [updated] = await database
    .update(directoryPersonClaims)
    .set({ status: input.decision === "approve" ? "approved" : "rejected", ...answerColumns(input, at) })
    .where(
      and(
        eq(directoryPersonClaims.id, id),
        eq(directoryPersonClaims.workspaceId, siteId),
        eq(directoryPersonClaims.status, "pending_review")
      )
    )
    .returning()
    .catch(refuseSecondClaim)
  if (!updated) throw new Error(PERSON_CLAIM_ERRORS.answered)
  const [person] = await database.select().from(directoryPeople).where(eq(directoryPeople.id, updated.personId)).limit(1)
  clearPublicDirectoryCache(siteId)
  return { claim: updated, personName: person ? personName(person) : "", slug: person?.slug ?? "" }
}

/** A person's approved claim held by this account, or null. The one check every door of theirs starts with. */
export async function ownPersonClaim(userId: string, claimId: string, database: Pick<CustomShellDb, "select"> = db) {
  const [row] = await database
    .select({ claim: directoryPersonClaims, person: directoryPeople })
    .from(directoryPersonClaims)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
    .where(
      and(
        eq(directoryPersonClaims.id, claimId),
        eq(directoryPersonClaims.userId, userId),
        eq(directoryPersonClaims.status, "approved")
      )
    )
    .limit(1)
  return row ?? null
}
