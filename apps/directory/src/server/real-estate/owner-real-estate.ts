import { isDeepStrictEqual } from "node:util"

import { and, desc, eq, inArray, isNotNull } from "drizzle-orm"

import {
  agentPublishProblem,
  buildingPriceCents,
  copyOfDetails,
  type EndReason,
  type RealEstateCounts,
  type RealEstateDetails,
  type RealEstateStatus,
  type RealEstateUnit,
} from "@/lib/real-estate/real-estate-fields"
import type { RealEstateUnitInput } from "@/lib/real-estate/real-estate-input"
import type { PostingTerms } from "@/lib/real-estate/real-estate-settings"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { now, uuid } from "@/server/auth/security"
import { readPageVisibility } from "@/server/content/pages"
import { db, type CustomShellDb } from "@/server/db"
import { featuredPropertyIds } from "@/server/directory/featured"
import { directoryClaims, directoryListings } from "@/server/directory/schema"
import { isOwnedImageUrl } from "@/server/media/library"
import { isAProperty } from "@/server/real-estate/lister"
import { realEstateCountsFor } from "@/server/real-estate/property-counts"
import { postingTermsFor, settleOpenCheckout } from "@/server/real-estate/posting-fee"
import {
  detailsForSave,
  freeRealEstateSlug,
  locateRealEstate,
  markRealEstateEnded,
  readRealEstate,
  REAL_ESTATE_ERRORS,
  realEstatePublishProblem,
  type SiteRealEstate,
  stopShowingAsEnded,
  withdrawRealEstate,
} from "@/server/real-estate/real-estate"
import { siteRealEstate } from "@/server/real-estate/schema"
import { listingMayPostRealEstate, listingsThatMayPost } from "@/server/real-estate/settings"
import { replaceUnits, unitsProblem } from "@/server/real-estate/units"

/**
 * Properties an agent posts from the business dashboard (task real-estate/01, Part 10),
 * the same rules as an owner's jobs (`server/jobs/owner-jobs.ts`).
 *
 * Every new property and every change waits for an admin. Mark as sold, Mark
 * as rented and Take it down are the things that do not. The listing always
 * comes from the agent's approved claim, looked up by the claim **and** the
 * account, so an id from somebody else's claim is simply not found. A
 * property can be opened only by the account that posted it, and only while
 * that account still looks after the listing, so a listing's new owner never
 * sees the old owner's.
 */

/** How many properties and changes one agent may send in an hour. */
const OWNER_SENDS_PER_HOUR = 20

const NOT_YOURS = "That property is not one of yours."
const PAGE_OFF = "This site has its Real estate page switched off, so there is nowhere for the property to appear."

/** What an agent sends: the property, its units, and the tick Ontario asks for. */
export type OwnerRealEstateInput = {
  details: RealEstateDetails
  units: RealEstateUnitInput[]
  /** "The owner agreed in writing to this ad." */
  consent: boolean
}

export type OwnerRealEstateSend =
  | {
      outcome: "sent"
      id: string
      workspaceId: string
      title: string
      listerName: string
      kind: "new" | "change"
      /** Whether this one will cost something once it is approved. */
      terms: PostingTerms
    }
  | { outcome: "refused"; problem: string }

const refused = (problem: string): OwnerRealEstateSend => ({ outcome: "refused", problem })

/** The agent's approved claim on one listing, with the listing and the site. */
async function ownerClaim(
  userId: string,
  claim: { claimId: string } | { listingId: string },
  database: CustomShellDb
) {
  const [row] = await database
    .select({
      claimId: directoryClaims.id,
      workspaceId: directoryClaims.workspaceId,
      listingId: directoryListings.id,
      listingTitle: directoryListings.title,
      listingStatus: directoryListings.status,
    })
    .from(directoryClaims)
    .innerJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directoryClaims.listingId),
        eq(directoryListings.workspaceId, directoryClaims.workspaceId)
      )
    )
    .where(
      and(
        "claimId" in claim ? eq(directoryClaims.id, claim.claimId) : eq(directoryClaims.listingId, claim.listingId),
        eq(directoryClaims.userId, userId),
        eq(directoryClaims.status, "approved")
      )
    )
    .limit(1)
  return row ?? null
}

type Claim = NonNullable<Awaited<ReturnType<typeof ownerClaim>>>

/** One of this agent's own properties, while they still look after its listing. */
async function ownersProperty(userId: string, propertyId: string, database: CustomShellDb) {
  const [property] = await readRealEstate(
    and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.ownerUserId, userId), isAProperty),
    database,
    { limit: 1 }
  )
  if (!property?.lister.listingId) return null
  const claim = await ownerClaim(userId, { listingId: property.lister.listingId }, database)
  return claim && claim.workspaceId === property.workspaceId ? { property, claim } : null
}

/** The site one of this agent's own claims or properties is on, or null when it is not theirs. */
export async function ownerRealEstateSite(
  userId: string,
  of: { claimId: string } | { propertyId: string },
  database: CustomShellDb = db
): Promise<{ workspaceId: string; listingId: string } | null> {
  const claim =
    "propertyId" in of ? (await ownersProperty(userId, of.propertyId, database))?.claim : await ownerClaim(userId, of, database)
  return claim ? { workspaceId: claim.workspaceId, listingId: claim.listingId } : null
}

/** One of this agent's own properties, for a payment or a look, or null when it is not theirs. */
export async function ownerRealEstate(userId: string, propertyId: string, database: CustomShellDb = db) {
  return (await ownersProperty(userId, propertyId, database))?.property ?? null
}

/**
 * The pictures somebody else's account could have slipped in: every photo and
 * floor plan must be one this account uploaded, or one already on the
 * property being changed.
 */
async function strangersPicture(
  userId: string,
  details: RealEstateDetails,
  already: RealEstateDetails | null,
  database: CustomShellDb
): Promise<boolean> {
  const known = new Set(already ? [already.featuredImage, ...already.gallery, ...already.floorPlans] : [])
  const fresh = [details.featuredImage, ...details.gallery, ...details.floorPlans].filter((url) => url && !known.has(url))
  for (const url of new Set(fresh)) {
    if (!(await isOwnedImageUrl(userId, url, database))) return true
  }
  return false
}

type Checked = { ok: true; details: RealEstateDetails } | { ok: false; problem: string }

/** The refusals every send shares: the page switch, the details, what Ontario asks, the pictures, the limit. */
async function checkOwnerSend(
  userId: string,
  claim: Claim,
  input: OwnerRealEstateInput,
  already: RealEstateDetails | null,
  database: CustomShellDb
): Promise<Checked> {
  if ((await readPageVisibility(claim.workspaceId, "/real-estate", database)) === "off") {
    return { ok: false, problem: PAGE_OFF }
  }
  const wrongUnits = unitsProblem(input.units, input.details.deal)
  if (wrongUnits) return { ok: false, problem: wrongUnits }
  let details: RealEstateDetails
  try {
    details = await detailsForSave(
      claim.workspaceId,
      // A building's rent is its cheapest free unit's, as it is in the dashboard.
      { ...input.details, priceCents: buildingPriceCents(input.units) ?? input.details.priceCents },
      database
    )
  } catch (error) {
    return { ok: false, problem: (error as Error).message }
  }
  const problem =
    realEstatePublishProblem({ ...details, lister: { listingStatus: claim.listingStatus } }) ??
    agentPublishProblem(details, input.consent)
  if (problem) return { ok: false, problem }
  if (await strangersPicture(userId, details, already, database)) {
    return { ok: false, problem: "One of those pictures is not yours. Pick it again from your own uploads." }
  }
  try {
    await enforceRateLimit(
      `real-estate-owner-send:${userId}`,
      { maxAttempts: OWNER_SENDS_PER_HOUR, windowSeconds: 60 * 60 },
      database
    )
  } catch (error) {
    if (error instanceof RateLimitError) {
      return {
        ok: false,
        problem: `You have sent ${OWNER_SENDS_PER_HOUR} properties and changes in the last hour. Please send the rest in an hour.`,
      }
    }
    throw error
  }
  return { ok: true, details }
}

/**
 * An agent's new property, onto the Waiting tab. `copyOf` is the ended
 * property "Post again" copies. Its pictures are on the site already, so they
 * need not be the agent's own uploads: an admin may have added one.
 */
export async function sendOwnerRealEstate(
  userId: string,
  claimId: string,
  input: OwnerRealEstateInput,
  database: CustomShellDb = db,
  copyOf: RealEstateDetails | null = null
): Promise<OwnerRealEstateSend> {
  const claim = await ownerClaim(userId, { claimId }, database)
  if (!claim) return refused("You do not look after that listing.")
  if (!(await listingMayPostRealEstate(claim.workspaceId, claim.listingId, database))) {
    return refused("This site does not take properties from this kind of listing.")
  }
  const checked = await checkOwnerSend(userId, claim, input, copyOf, database)
  if (!checked.ok) return refused(checked.problem)
  const terms = await postingTermsFor(claim.workspaceId, { listingId: claim.listingId }, checked.details.deal, database)
  if (terms.kind === "full") return refused(terms.words)

  const at = now()
  const id = uuid()
  const slug = await freeRealEstateSlug(claim.workspaceId, checked.details.title, database)
  await database.transaction(async (tx) => {
    await tx.insert(siteRealEstate).values({
      ...checked.details,
      id,
      workspaceId: claim.workspaceId,
      slug,
      listingId: claim.listingId,
      status: "waiting",
      submittedAt: at,
      source: "listing",
      createdByUserId: userId,
      ownerUserId: userId,
      consentAt: at,
      pays: terms.kind === "pays",
      createdAt: at,
      updatedAt: at,
    })
    await replaceUnits(tx, claim.workspaceId, id, input.units, at)
  })
  await locateRealEstate(claim.workspaceId, id, database)
  return {
    outcome: "sent",
    id,
    workspaceId: claim.workspaceId,
    title: checked.details.title,
    listerName: claim.listingTitle,
    kind: "new",
    terms,
  }
}

/** A building's units as they are compared: what was typed, without the ids. */
const unitsAsSent = (units: readonly (RealEstateUnit | RealEstateUnitInput)[]) =>
  units.map((unit) => ({
    name: unit.name.replace(/\s+/g, " ").trim(),
    rentCents: unit.rentCents,
    beds: unit.beds,
    baths: unit.baths,
    sizeSqft: unit.sizeSqft,
    freeFrom: unit.freeFrom,
    rented: unit.rented,
  }))

/**
 * New details for one of the agent's properties. One that was not approved,
 * or went back unpaid, is fixed and waits again. One that is active stays
 * exactly as it is, and the change waits beside it: one at a time, and it
 * never adds days.
 */
export async function changeOwnerRealEstate(
  userId: string,
  propertyId: string,
  input: OwnerRealEstateInput,
  database: CustomShellDb = db
): Promise<OwnerRealEstateSend> {
  const found = await ownersProperty(userId, propertyId, database)
  if (!found) return refused(NOT_YOURS)
  const { property, claim } = found
  const again = property.status === "refused" || property.status === "draft"
  if (property.status !== "active" && !again) {
    return refused(
      property.status === "ended"
        ? "That property has ended. Post it again instead."
        : "That property is still waiting. You can change it once it has been read."
    )
  }
  const [change] =
    property.status === "active"
      ? await database
          .select({ id: siteRealEstate.id, status: siteRealEstate.status })
          .from(siteRealEstate)
          .where(eq(siteRealEstate.changesPropertyId, property.id))
          .limit(1)
      : []
  const CHANGE_WAITS =
    "Your last change to this property is still waiting for the admin. You can send another once it has been read."
  if (change?.status === "waiting") return refused(CHANGE_WAITS)
  const checked = await checkOwnerSend(userId, claim, input, property, database)
  if (!checked.ok) return refused(checked.problem)
  const { details } = checked

  const at = now()
  const sent = { workspaceId: property.workspaceId, title: details.title, listerName: claim.listingTitle }

  if (again) {
    if (await settleOpenCheckout(property.workspaceId, property.id, { database })) {
      return refused("That property was paid for a moment ago and is on the site.")
    }
    // Sent again, so it is counted again: a free place may have opened since.
    const terms = await postingTermsFor(
      claim.workspaceId,
      { listingId: claim.listingId, exceptId: property.id },
      details.deal,
      database
    )
    if (terms.kind === "full") return refused(terms.words)
    const row = await database.transaction(async (tx) => {
      const [updated] = await tx
        .update(siteRealEstate)
        .set({
          ...details,
          status: "waiting",
          reviewNote: "",
          submittedAt: at,
          consentAt: at,
          pays: terms.kind === "pays",
          feeCents: null,
          feeCurrency: null,
          stripeSessionId: null,
          updatedAt: at,
        })
        .where(and(eq(siteRealEstate.id, property.id), inArray(siteRealEstate.status, ["refused", "draft"])))
        .returning({ id: siteRealEstate.id })
      if (updated) await replaceUnits(tx, property.workspaceId, property.id, input.units, at)
      return updated
    })
    if (!row) return refused(REAL_ESTATE_ERRORS.dealtWith)
    await locateRealEstate(property.workspaceId, property.id, database)
    return { outcome: "sent", id: row.id, ...sent, kind: "new", terms }
  }

  if (
    isDeepStrictEqual(copyOfDetails(property), details) &&
    isDeepStrictEqual(unitsAsSent(property.units), unitsAsSent(input.units))
  ) {
    return refused("Nothing is different from the property on the site.")
  }
  const id = uuid()
  const saved = await database.transaction(async (tx) => {
    // The answer to the last change goes, because this one takes its place.
    if (change) {
      await tx.delete(siteRealEstate).where(and(eq(siteRealEstate.id, change.id), eq(siteRealEstate.status, "refused")))
    }
    const [row] = await tx
      .insert(siteRealEstate)
      .values({
        ...details,
        id,
        workspaceId: property.workspaceId,
        listingId: property.lister.listingId,
        status: "waiting",
        submittedAt: at,
        source: "listing",
        createdByUserId: userId,
        ownerUserId: userId,
        consentAt: at,
        changesPropertyId: property.id,
        createdAt: at,
        updatedAt: at,
      })
      // Sent twice at once: the property has room for one.
      .onConflictDoNothing()
      .returning({ id: siteRealEstate.id })
    if (row) await replaceUnits(tx, property.workspaceId, id, input.units, at)
    return row
  })
  return saved ? { outcome: "sent", id, ...sent, kind: "change", terms: { kind: "free" } } : refused(CHANGE_WAITS)
}

/**
 * Mark as sold, Mark as rented and Take it down: the property ends at once
 * with no review, and a change still waiting is answered with a note. Asked
 * twice, the second finds it ended and says so.
 */
export async function endOwnerRealEstate(
  userId: string,
  propertyId: string,
  input: { how: "done" | "down"; showAsEnded: boolean },
  database: CustomShellDb = db
): Promise<{ ended: true; reason: EndReason } | { ended: false; problem: string }> {
  const found = await ownersProperty(userId, propertyId, database)
  if (!found) return { ended: false, problem: NOT_YOURS }
  try {
    const reason = await markRealEstateEnded(
      found.property.workspaceId,
      propertyId,
      { how: input.how, showAsEnded: input.showAsEnded, by: "poster" },
      database
    )
    return { ended: true, reason }
  } catch (error) {
    return { ended: false, problem: (error as Error).message }
  }
}

/**
 * "Withdraw": the agent takes back what still waits for the admin, as an
 * owner can with a job. A new property that waits is deleted with its units,
 * and a change that waits beside an active property is deleted while the
 * property stays as it was. One that was approved and waits for its payment
 * is not taken back here: its Stripe page may be open.
 */
export async function withdrawOwnerRealEstate(
  userId: string,
  propertyId: string,
  database: CustomShellDb = db
): Promise<{ withdrawn: true } | { withdrawn: false; problem: string }> {
  const found = await ownersProperty(userId, propertyId, database)
  if (!found) return { withdrawn: false, problem: NOT_YOURS }
  const { id, workspaceId, status } = found.property
  const gone = await withdrawRealEstate(
    workspaceId,
    status === "active" ? { changeTo: id } : { propertyId: id },
    { userId },
    database
  )
  return gone ? { withdrawn: true } : { withdrawn: false, problem: REAL_ESTATE_ERRORS.dealtWith }
}

/**
 * Takes one of the agent's sold or rented properties off the site's sold
 * pages: the owner's consent to advertise the sale can end (Part 23). Its
 * page then says "No longer available".
 */
export async function hideOwnerSoldRealEstate(
  userId: string,
  propertyId: string,
  database: CustomShellDb = db
): Promise<{ hidden: boolean }> {
  const found = await ownersProperty(userId, propertyId, database)
  if (!found) return { hidden: false }
  return { hidden: await stopShowingAsEnded(found.property.workspaceId, propertyId, database) }
}

/**
 * "Post again": a new property with an ended one's details and units, onto
 * the Waiting tab like any other. A free day that has been is left out.
 */
export async function postOwnerRealEstateAgain(
  userId: string,
  propertyId: string,
  today: string,
  database: CustomShellDb = db
): Promise<OwnerRealEstateSend> {
  const found = await ownersProperty(userId, propertyId, database)
  if (!found) return refused(NOT_YOURS)
  if (found.property.status !== "ended") return refused("That property has not ended, so there is nothing to post again.")
  const details = copyOfDetails(found.property)
  const stillAhead = (day: string | null) => (day && day >= today ? day : null)
  return sendOwnerRealEstate(
    userId,
    found.claim.claimId,
    {
      details: { ...details, freeFrom: stillAhead(details.freeFrom) },
      units: found.property.units.map(({ id: _id, ...unit }) => ({ ...unit, freeFrom: stillAhead(unit.freeFrom) })),
      // They ticked it for this property once, and sending it again says it again.
      consent: true,
    },
    database,
    found.property
  )
}

// ---------------------------------------------------------------------------
// The card on the business dashboard
// ---------------------------------------------------------------------------

/** One of the agent's properties, as the "Properties at" card shows it. */
export type OwnerProperty = {
  id: string
  slug: string
  status: RealEstateStatus
  endReason: EndReason | null
  showAsEnded: boolean
  listedAt: Date | null
  endsAt: Date | null
  endedAt: Date | null
  /** The admin's note on a property that was not approved. */
  reviewNote: string
  /** When the admin turned down the property, or its change. */
  refusedAt: Date | null
  /** The price waiting to be paid, once it is approved. */
  feeCents: number | null
  feeCurrency: string | null
  /** A change to this live property: waiting, or turned down with its note. */
  change: { status: "waiting" | "refused"; note: string } | null
  details: RealEstateDetails
  units: RealEstateUnit[]
  /** Its page's views, and how many asked, booked and applied (Part 38). Null for one that was never up. */
  counts: RealEstateCounts | null
  /** Featured now, by an admin's switch or a spot this account paid for (Part 42). */
  featured: boolean
}

export type OwnerProperties = {
  /** By listing id, newest first. */
  properties: Record<string, OwnerProperty[]>
  /** The listings whose Type is ticked, so they get the card and its Add button. */
  mayPost: string[]
  /** By site id: whether the Real estate page is on. */
  sites: Record<string, { on: boolean }>
}

/** How many properties the business dashboard shows for one listing. */
const OWNER_PROPERTIES_SHOWN = 30

const CARD_ORDER: Record<RealEstateStatus, number> = {
  unpaid: 0,
  active: 1,
  waiting: 2,
  refused: 3,
  draft: 3,
  ended: 4,
  unconfirmed: 5,
}

/** The properties this account posted, by listing. A new owner of a listing sees none of the old owner's. */
export async function ownerPropertiesFor(userId: string, database: CustomShellDb = db): Promise<OwnerProperties> {
  const claims = await database
    .selectDistinct({ workspaceId: directoryClaims.workspaceId, listingId: directoryClaims.listingId })
    .from(directoryClaims)
    .where(and(eq(directoryClaims.userId, userId), eq(directoryClaims.status, "approved")))
  if (!claims.length) return { properties: {}, mayPost: [], sites: {} }
  const listingIds = claims.map((claim) => claim.listingId)
  const sites: OwnerProperties["sites"] = {}
  const [mayPost] = await Promise.all([
    listingsThatMayPost(listingIds, database),
    ...[...new Set(claims.map((claim) => claim.workspaceId))].map(async (workspaceId) => {
      sites[workspaceId] = { on: (await readPageVisibility(workspaceId, "/real-estate", database)) !== "off" }
    }),
  ])

  const mine = and(eq(siteRealEstate.ownerUserId, userId), inArray(siteRealEstate.listingId, listingIds))
  const [rows, changes] = await Promise.all([
    readRealEstate(and(mine, isAProperty), database, { order: [desc(siteRealEstate.createdAt)], limit: 500 }),
    database
      .select({ propertyId: siteRealEstate.changesPropertyId, status: siteRealEstate.status, note: siteRealEstate.reviewNote, reviewedAt: siteRealEstate.reviewedAt })
      .from(siteRealEstate)
      .where(and(mine, isNotNull(siteRealEstate.changesPropertyId))),
  ])
  const changeOf = new Map(changes.map((row) => [row.propertyId, row]))
  // Only a property that has, or had, a page on its site has anything to count.
  const shown = rows.filter((row) => row.status === "active" || row.status === "ended")
  const counted = await Promise.all(
    [...new Set(shown.map((row) => row.workspaceId))].map((workspaceId) =>
      realEstateCountsFor(
        workspaceId,
        shown.filter((row) => row.workspaceId === workspaceId),
        database
      )
    )
  )
  const counts: Record<string, RealEstateCounts> = Object.assign({}, ...counted)
  const featured = await featuredPropertyIds(
    rows.filter((row) => row.status === "active").map((row) => row.id),
    "any",
    database
  )

  const properties: OwnerProperties["properties"] = {}
  for (const property of [...rows].sort((a, b) => CARD_ORDER[a.status] - CARD_ORDER[b.status])) {
    const listingId = property.lister.listingId
    if (!listingId) continue
    const list = (properties[listingId] ??= [])
    if (list.length >= OWNER_PROPERTIES_SHOWN) continue
    list.push(
      ownerPropertyOf(property, changeOf.get(property.id) ?? null, counts[property.id] ?? null, featured.has(property.id))
    )
  }
  return { properties, mayPost: [...mayPost], sites }
}

function ownerPropertyOf(
  property: SiteRealEstate,
  change: { status: string; note: string; reviewedAt: Date | null } | null,
  counts: RealEstateCounts | null,
  featured: boolean
): OwnerProperty {
  return {
    featured,
    id: property.id,
    slug: property.slug,
    status: property.status,
    endReason: property.endReason,
    showAsEnded: property.showAsEnded,
    listedAt: property.listedAt,
    endsAt: property.endsAt,
    endedAt: property.endedAt,
    reviewNote: property.status === "refused" ? property.reviewNote : "",
    refusedAt: property.status === "refused" ? property.reviewedAt : change && change.status !== "waiting" ? change.reviewedAt : null,
    feeCents: property.status === "unpaid" ? property.feeCents : null,
    feeCurrency: property.status === "unpaid" ? property.feeCurrency : null,
    change: change ? { status: change.status === "waiting" ? "waiting" : "refused", note: change.note } : null,
    details: copyOfDetails(property),
    units: property.units,
    counts,
  }
}
