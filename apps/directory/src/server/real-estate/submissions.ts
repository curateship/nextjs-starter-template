import { createHmac, timingSafeEqual } from "node:crypto"

import { and, desc, eq, gt, sql } from "drizzle-orm"

import { looksLikeEmail } from "@/lib/directory/submission-fields"
import {
  CONFIRM_DAYS,
  POST_PHOTOS_MAX,
  POSTS_PER_HOUR,
  postPhotoProblem,
  SITE_POSTS_PER_HOUR,
} from "@/lib/real-estate/post-a-property"
import {
  OWNER_TICK_MISSING,
  REAL_ESTATE_EMAIL_MAX,
  REAL_ESTATE_POSTER_NAME_MAX,
  readDeal,
  type EndReason,
  type RealEstateDetails,
} from "@/lib/real-estate/real-estate-fields"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { createSecretToken, hashToken, now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { linkSigningKey } from "@/server/promotions/follows"
import { isAProperty } from "@/server/real-estate/lister"
import { postingTermsFor, settleOpenCheckout, type PostingStripe } from "@/server/real-estate/posting-fee"
import {
  detailsForSave,
  findRealEstate,
  freeRealEstateSlug,
  locateRealEstate,
  markRealEstateEnded,
  realEstatePublishProblem,
  type SiteRealEstate,
  stopShowingAsEnded,
  withdrawRealEstate,
  REAL_ESTATE_ERRORS,
} from "@/server/real-estate/real-estate"
import { mailConfirmRealEstate, type SendRealEstateMail } from "@/server/real-estate/real-estate-mail"
import { siteRealEstate } from "@/server/real-estate/schema"
import { deleteUploads, photoContentProblem, storeUploads, type UploadedPhoto } from "@/server/real-estate/uploads"

/**
 * Post a property, for an owner or a landlord with no listing and no account
 * (task real-estate/01, Part 13), and the private link they look after it
 * with.
 *
 * A property sent through the form is `unconfirmed` until its sender opens
 * the link in their email. Only then does it reach the admin's Waiting tab,
 * because an address typed into a public form is nobody's until it is proved.
 */

const DAY_MS = 24 * 60 * 60 * 1000

export type PostedRealEstate =
  | { outcome: "sent"; id: string; title: string; email: string; token: string }
  /** The same property from the same address, sent twice inside a day: taken as a double click. */
  | { outcome: "merged" }
  | { outcome: "refused"; problem: string }

const refused = (problem: string): PostedRealEstate => ({ outcome: "refused", problem })

export type PostedRealEstateInput = {
  details: RealEstateDetails
  posterName: string
  posterEmail: string
  /** "I own this property, or I am its landlord." */
  owns: boolean
  photos: UploadedPhoto[]
}

/**
 * A new property from the form. In this order: the answers, the photos, then
 * the hourly limits, so somebody fixing a typo does not use up their five. The
 * photos are stored last, so nothing is stored for a property that was
 * refused.
 *
 * It takes its address and leaves any old address that forwards from it
 * alone. Nobody has read it yet, and what a stranger types must not be able
 * to take a forward away. The approval does that (`approveRealEstate`).
 */
export async function postRealEstate(
  workspaceId: string,
  input: PostedRealEstateInput,
  context: { ip: string; at?: Date },
  database: CustomShellDb = db,
  store: (photos: UploadedPhoto[]) => ReturnType<typeof storeUploads> = storeUploads
): Promise<PostedRealEstate> {
  const posterName = input.posterName.replace(/\s+/g, " ").trim().slice(0, REAL_ESTATE_POSTER_NAME_MAX)
  const posterEmail = input.posterEmail.trim().toLowerCase().slice(0, REAL_ESTATE_EMAIL_MAX)
  if (!posterName) return refused("Add your name, so the admin knows who sent this.")
  if (!looksLikeEmail(posterEmail)) return refused("That does not look like an email address.")
  if (!input.owns) return refused(OWNER_TICK_MISSING)

  const terms = await postingTermsFor(workspaceId, "form", input.details.deal, database)
  if (terms.kind === "full") return refused(terms.words)

  let details: RealEstateDetails
  try {
    details = await detailsForSave(
      workspaceId,
      {
        ...input.details,
        // Enquiries go to the address that is about to be proved, and the
        // photos are the form's own, never a link somebody typed.
        enquiryEmail: posterEmail,
        featuredImage: "",
        gallery: [],
        floorPlans: [],
        // An agent claims their listing instead, so there is no brokerage here.
        brokerageName: "",
        agentTitle: null,
      },
      database
    )
  } catch (error) {
    return refused((error as Error).message)
  }
  const problem = realEstatePublishProblem({ ...details, lister: { listingStatus: null } })
  if (problem) return refused(problem)

  if (input.photos.length > POST_PHOTOS_MAX) return refused(`Send up to ${POST_PHOTOS_MAX} photos.`)
  for (const photo of input.photos) {
    const wrong =
      postPhotoProblem({ name: photo.name, type: photo.type, size: photo.bytes.byteLength }) ?? photoContentProblem(photo)
    if (wrong) return refused(wrong)
  }

  // Three counts, each over an hour. One visitor, so nobody papers the queue.
  // One email address, because every send emails it a link, and a sender who
  // changes their own address between sends is still writing to the one
  // inbox. And the site as a whole, so it cannot be used to send a burst of
  // mail from its own sender. The listing form counts the last two as well.
  const limits = [
    {
      key: `real-estate-post:${workspaceId}:${context.ip}`,
      most: POSTS_PER_HOUR,
      words: `You have sent ${POSTS_PER_HOUR} properties in the last hour, which is as many as this site takes. Please try again in an hour.`,
    },
    {
      key: `real-estate-post-email:${workspaceId}:${posterEmail}`,
      most: POSTS_PER_HOUR,
      words: `${POSTS_PER_HOUR} properties came from that email address in the last hour, which is as many as this site takes. Please try again in an hour.`,
    },
    {
      key: `real-estate-post-site:${workspaceId}`,
      most: SITE_POSTS_PER_HOUR,
      words: "This site has taken as many properties as it can for now. Please try again in an hour.",
    },
  ]
  for (const limit of limits) {
    try {
      await enforceRateLimit(limit.key, { maxAttempts: limit.most, windowSeconds: 60 * 60 }, database)
    } catch (error) {
      if (error instanceof RateLimitError) return refused(limit.words)
      throw error
    }
  }

  const at = context.at ?? now()
  const [twin] = await database
    .select({ id: siteRealEstate.id })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, workspaceId),
        eq(siteRealEstate.source, "form"),
        eq(siteRealEstate.posterEmail, posterEmail),
        eq(siteRealEstate.status, "unconfirmed"),
        sql`lower(${siteRealEstate.title}) = ${details.title.toLowerCase()}`,
        gt(siteRealEstate.createdAt, new Date(at.getTime() - DAY_MS))
      )
    )
    .limit(1)
  if (twin) return { outcome: "merged" }

  let uploads: Awaited<ReturnType<typeof storeUploads>>
  try {
    uploads = await store(input.photos)
  } catch {
    return refused("The photos could not be saved. Try again, or send the property with fewer of them.")
  }

  const id = uuid()
  const token = createSecretToken()
  const slug = await freeRealEstateSlug(workspaceId, details.title, database)
  try {
    await database.insert(siteRealEstate).values({
      ...details,
      featuredImage: uploads[0]?.url ?? "",
      gallery: uploads.slice(1).map((upload) => upload.url),
      id,
      workspaceId,
      slug,
      listerName: posterName,
      status: "unconfirmed",
      source: "form",
      posterName,
      posterEmail,
      consentAt: at,
      confirmTokenHash: hashToken(token),
      confirmExpiresAt: new Date(at.getTime() + CONFIRM_DAYS * DAY_MS),
      manageKey: createSecretToken(),
      uploads,
      pays: terms.kind === "pays",
      createdAt: at,
      updatedAt: at,
    })
  } catch (error) {
    // Photos with no row would never be found again.
    await deleteUploads(uploads)
    throw error
  }
  return { outcome: "sent", id, title: details.title, email: posterEmail, token }
}

/**
 * Takes back a property whose confirming email could not be sent, with its
 * photos. Without the email it can never be confirmed, and the same form sent
 * again that day would be taken as a double click and email nobody. Only one
 * nobody has confirmed is ever taken back.
 */
export async function forgetPostedRealEstate(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const gone = await database
    .delete(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.id, id),
        eq(siteRealEstate.workspaceId, workspaceId),
        eq(siteRealEstate.source, "form"),
        eq(siteRealEstate.status, "unconfirmed")
      )
    )
    .returning({ uploads: siteRealEstate.uploads })
  await deleteUploads(gone.flatMap((row) => row.uploads))
}

/** The link that proves a poster's address. Only its hash is kept. */
export function confirmUrlFor(siteUrl: string, token: string) {
  return `${siteUrl}/api/directory-verify?kind=property&token=${encodeURIComponent(token)}`
}

/**
 * "Send it again" on the Check your email card: a new link for the property
 * still waiting for its sender to confirm it, found by the address and the
 * title they just sent. Nothing says whether there was one, so nobody can use
 * it to ask who has posted here.
 *
 * The new link takes the old one's place only once its email has gone. When
 * the email fails, the link already in the inbox still works.
 */
export async function resendConfirmLink(
  site: { id: string; name: string; url: string },
  sent: { email: string; title: string },
  options: { database?: CustomShellDb; send?: SendRealEstateMail; at?: Date } = {}
): Promise<void> {
  const { database = db, at = now() } = options
  const [row] = await database
    .select({ id: siteRealEstate.id, title: siteRealEstate.title, deal: siteRealEstate.deal, email: siteRealEstate.posterEmail })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.workspaceId, site.id),
        eq(siteRealEstate.source, "form"),
        eq(siteRealEstate.status, "unconfirmed"),
        eq(siteRealEstate.posterEmail, sent.email.trim().toLowerCase()),
        sql`lower(${siteRealEstate.title}) = ${sent.title.replace(/\s+/g, " ").trim().toLowerCase()}`
      )
    )
    .orderBy(desc(siteRealEstate.createdAt))
    .limit(1)
  if (!row?.email) return
  const token = createSecretToken()
  await mailConfirmRealEstate(
    {
      site,
      property: { workspaceId: site.id, title: row.title, deal: readDeal(row.deal) },
      to: row.email,
      confirmUrl: confirmUrlFor(site.url, token),
    },
    options.send,
    database
  )
  await database
    .update(siteRealEstate)
    .set({ confirmTokenHash: hashToken(token), confirmExpiresAt: new Date(at.getTime() + CONFIRM_DAYS * DAY_MS), updatedAt: at })
    .where(and(eq(siteRealEstate.id, row.id), eq(siteRealEstate.status, "unconfirmed")))
}

export type ConfirmedRealEstate =
  | { outcome: "confirmed"; workspaceId: string; id: string; title: string; deal: "sale" | "rent"; posterName: string }
  | { outcome: "already" }
  | { outcome: "expired" }
  | { outcome: "unknown" }

/**
 * Somebody opened the link in the email. The link is looked up by its hash
 * across every site, because a link in an inbox carries no host. Using it
 * clears the hash, so the same link cannot be used twice, and the property
 * joins the Waiting tab.
 */
export async function confirmPostedRealEstate(
  token: string,
  database: CustomShellDb = db,
  at: Date = now()
): Promise<ConfirmedRealEstate> {
  const [row] = await database
    .select({
      id: siteRealEstate.id,
      workspaceId: siteRealEstate.workspaceId,
      status: siteRealEstate.status,
      expiresAt: siteRealEstate.confirmExpiresAt,
    })
    .from(siteRealEstate)
    .where(eq(siteRealEstate.confirmTokenHash, hashToken(token)))
    .limit(1)
  if (!row) return { outcome: "unknown" }
  if (row.status !== "unconfirmed") return { outcome: "already" }
  if (!row.expiresAt || row.expiresAt <= at) return { outcome: "expired" }
  const [confirmed] = await database
    .update(siteRealEstate)
    .set({ status: "waiting", submittedAt: at, confirmExpiresAt: null, updatedAt: at })
    .where(and(eq(siteRealEstate.id, row.id), eq(siteRealEstate.status, "unconfirmed")))
    .returning({
      title: siteRealEstate.title,
      deal: siteRealEstate.deal,
      posterName: siteRealEstate.posterName,
    })
  if (!confirmed) return { outcome: "already" }
  await locateRealEstate(row.workspaceId, row.id, database)
  return {
    outcome: "confirmed",
    workspaceId: row.workspaceId,
    id: row.id,
    title: confirmed.title,
    deal: confirmed.deal === "rent" ? "rent" : "sale",
    posterName: confirmed.posterName,
  }
}

/**
 * Deletes what nobody confirmed: a property from the form whose link ran out
 * four days ago, with its photos. Answers how many went.
 */
export async function sweepUnconfirmedRealEstate(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const gone = await database
    .delete(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.status, "unconfirmed"),
        sql`${siteRealEstate.confirmExpiresAt} < ${new Date(at.getTime() - 4 * DAY_MS).toISOString()}::timestamptz`
      )
    )
    .returning({ uploads: siteRealEstate.uploads })
  await deleteUploads(gone.flatMap((row) => row.uploads))
  return gone.length
}

// ---------------------------------------------------------------------------
// The private link
// ---------------------------------------------------------------------------

function manageToken(propertyId: string, manageKey: string) {
  return createHmac("sha256", linkSigningKey())
    .update(`real-estate-manage:${propertyId}:${manageKey}`, "utf8")
    .digest("hex")
    .slice(0, 40)
}

/**
 * The private link for one property, on its own site. It is signed with a
 * value kept on the property, so the link itself is stored nowhere, a new
 * value ends every link sent before, and clearing it ends them all.
 */
function buildManageUrl(siteUrl: string, propertyId: string, manageKey: string) {
  const params = new URLSearchParams({ p: propertyId, t: manageToken(propertyId, manageKey) })
  return `${siteUrl}/real-estate/manage?${params.toString()}`
}

/** The private link of a property from the form, or empty for any other. */
export async function manageUrlFor(siteUrl: string, workspaceId: string, propertyId: string, database: CustomShellDb = db) {
  const [row] = await database
    .select({ manageKey: siteRealEstate.manageKey, source: siteRealEstate.source })
    .from(siteRealEstate)
    .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, workspaceId)))
    .limit(1)
  return row?.manageKey && row.source === "form" ? buildManageUrl(siteUrl, propertyId, row.manageKey) : ""
}

/** The property a private link opens, or null for a link nobody sent, an old one, or another site's. */
export async function realEstateByManageLink(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db
): Promise<SiteRealEstate | null> {
  const [row] = await database
    .select({ manageKey: siteRealEstate.manageKey })
    .from(siteRealEstate)
    .where(
      and(
        eq(siteRealEstate.id, propertyId),
        eq(siteRealEstate.workspaceId, siteId),
        eq(siteRealEstate.source, "form"),
        isAProperty
      )
    )
    .limit(1)
  if (!row?.manageKey) return null
  const expected = Buffer.from(manageToken(propertyId, row.manageKey), "utf8")
  const provided = Buffer.from(token, "utf8")
  // Constant time, so the answer cannot be worked out a character at a time.
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null
  return findRealEstate(siteId, propertyId, database)
}

/** An admin's "Send a new private link": the old link stops working at once. Answers the new one. */
export async function renewManageLink(
  site: { id: string; url: string },
  propertyId: string,
  database: CustomShellDb = db
): Promise<{ url: string; to: string; title: string; deal: "sale" | "rent" } | null> {
  const manageKey = createSecretToken()
  const [row] = await database
    .update(siteRealEstate)
    .set({ manageKey, updatedAt: now() })
    .where(
      and(
        eq(siteRealEstate.id, propertyId),
        eq(siteRealEstate.workspaceId, site.id),
        eq(siteRealEstate.source, "form"),
        isAProperty
      )
    )
    .returning({ to: siteRealEstate.posterEmail, title: siteRealEstate.title, deal: siteRealEstate.deal })
  if (!row?.to) return null
  return {
    url: buildManageUrl(site.url, propertyId, manageKey),
    to: row.to,
    title: row.title,
    deal: row.deal === "rent" ? "rent" : "sale",
  }
}

/** Mark as sold, Mark as rented and Take it down, from the private page. */
export async function endPostedRealEstate(
  siteId: string,
  propertyId: string,
  token: string,
  input: { how: "done" | "down"; showAsEnded: boolean },
  database: CustomShellDb = db
): Promise<{ ended: true; reason: EndReason } | { ended: false; problem: string }> {
  const property = await realEstateByManageLink(siteId, propertyId, token, database)
  if (!property) return { ended: false, problem: "This link no longer works." }
  try {
    const reason = await markRealEstateEnded(
      siteId,
      propertyId,
      { how: input.how, showAsEnded: input.showAsEnded, by: "poster" },
      database
    )
    return { ended: true, reason }
  } catch (error) {
    return { ended: false, problem: (error as Error).message }
  }
}

/** "Withdraw", from the private page: a property still waiting for the admin is deleted with its photos. */
export async function withdrawPostedRealEstate(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db
): Promise<{ withdrawn: true } | { withdrawn: false; problem: string }> {
  const property = await realEstateByManageLink(siteId, propertyId, token, database)
  if (!property) return { withdrawn: false, problem: "That link no longer works." }
  return (await withdrawRealEstate(siteId, { propertyId }, "form", database))
    ? { withdrawn: true }
    : { withdrawn: false, problem: REAL_ESTATE_ERRORS.dealtWith }
}

/** "Stop showing it as sold", from the private page (Part 23). */
export async function hidePostedSoldRealEstate(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db
): Promise<{ hidden: boolean }> {
  const property = await realEstateByManageLink(siteId, propertyId, token, database)
  return { hidden: property ? await stopShowingAsEnded(siteId, propertyId, database) : false }
}

/**
 * "Send it again", for a property that went back unpaid after its 14 days:
 * it joins the Waiting tab as it is, and is read again.
 */
export async function resendPostedRealEstate(
  siteId: string,
  propertyId: string,
  token: string,
  database: CustomShellDb = db,
  at: Date = now(),
  client?: PostingStripe
): Promise<{ sent: true; title: string } | { sent: false; problem: string }> {
  const property = await realEstateByManageLink(siteId, propertyId, token, database)
  if (!property) return { sent: false, problem: "That link no longer works." }
  // Paid for a moment ago on a page that was still open: it is up, and there is nothing to send.
  if (await settleOpenCheckout(siteId, propertyId, { database, client, at })) {
    return { sent: false, problem: "That property was paid for a moment ago and is on the site." }
  }
  const terms = await postingTermsFor(siteId, "form", property.deal, database)
  if (terms.kind === "full") return { sent: false, problem: terms.words }
  const [row] = await database
    .update(siteRealEstate)
    .set({
      status: "waiting",
      submittedAt: at,
      reviewNote: "",
      pays: true,
      feeCents: null,
      feeCurrency: null,
      stripeSessionId: null,
      updatedAt: at,
    })
    .where(and(eq(siteRealEstate.id, propertyId), eq(siteRealEstate.workspaceId, siteId), eq(siteRealEstate.status, "draft")))
    .returning({ id: siteRealEstate.id })
  return row
    ? { sent: true, title: property.title }
    : { sent: false, problem: "That property could not be sent again. It may already be waiting." }
}
