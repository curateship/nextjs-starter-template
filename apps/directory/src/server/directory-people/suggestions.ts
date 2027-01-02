import { and, desc, eq, exists, gt, inArray, isNotNull, isNull, not, or, sql } from "drizzle-orm"

import { looksLikeEmail } from "@/lib/directory/submission-fields"
import type { ReviewStatus } from "@/lib/directory/review-status"
import {
  PERSON_EMAIL_MAX,
  PERSON_NAME_MAX,
  PERSON_PHONE_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_TAGLINE_MAX,
  personName,
  personFullName,
} from "@/lib/directory-people/person-fields"
import { postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { hashToken, now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { listedPeopleOnSite, peopleArePublic } from "@/server/directory-people/access"
import { answerColumns, PERSON_CLAIM_ERRORS, type ClaimAnswer } from "@/server/directory-people/claims"
import { cleanPersonLink, emptyPersonDetails, isClaimed, locatePersonPlaces, publishPerson, writeNewPerson, type PersonPlaceInput } from "@/server/directory-people/people"
import { listPeopleRoles } from "@/server/directory-people/roles"
import {
  directoryPeople,
  directoryPeopleRoles,
  directoryPersonClaims,
  directoryPersonSuggestions,
} from "@/server/directory-people/schema"
import { freshLink } from "@/server/directory/claims"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { directorySettingsFor } from "@/server/directory/settings"
import { getMediaFileType } from "@/server/media/library"
import { deleteFromR2, describeR2Object, getPublicMediaUrl } from "@/server/media/storage"
import { readerSiteUrl } from "@/server/posts/own-links"
import { photoContentProblem, storeUploads, type UploadedPhoto } from "@/server/real-estate/uploads"
import { customShellMedia, customShellUsers, customShellWorkspaces } from "@/server/schema"

/**
 * People sent through /add-person (task people/01, Part 52), by Add your
 * listing's rule: a suggestion is not a person. It is what somebody typed, no
 * admin sees it until its email is confirmed, and it becomes a person once,
 * when an admin says so.
 *
 * - **"This is me"** may bring a photo and a phone number. Accepting it
 *   publishes the page and keeps it for that email: the first account whose
 *   own confirmed address is the same one takes it over (`takeOverPages`).
 * - **Anybody else's** opens a draft, because the person it names knows
 *   nothing about it yet.
 */

const PHOTO_FOLDER = "people-suggestions"
const DAY_MS = 24 * 60 * 60 * 1000

export type PersonSuggestionInput = {
  firstName: string
  lastName: string
  roleId: string
  /** The address of the listing picked, or "" for a place typed as words. */
  listingSlug: string
  placeName: string
  placeAddress: string
  website: string
  tagline: string
  contactEmail: string
  thisIsMe: boolean
  /** Kept only when `thisIsMe`. */
  phone: string
  photo: UploadedPhoto | null
}

const oneLine = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max).trim()

export type SentPersonSuggestion =
  | { outcome: "sent"; id: string; contactEmail: string; token: string; personName: string }
  /** The same person from the same address, still unconfirmed: a double click. */
  | { outcome: "merged"; contactEmail: string }

/** One suggestion, waiting on its email. The plain token is readable only here. */
export async function createPersonSuggestion(
  siteId: string,
  input: PersonSuggestionInput,
  database: CustomShellDb = db,
  store: typeof storeUploads = storeUploads
): Promise<SentPersonSuggestion> {
  const name = { firstName: oneLine(input.firstName, PERSON_NAME_MAX), lastName: oneLine(input.lastName, PERSON_NAME_MAX) }
  if (!personName(name)) throw new Error("Add a first or last name.")
  const contactEmail = input.contactEmail.trim().toLowerCase().slice(0, PERSON_EMAIL_MAX)
  if (!looksLikeEmail(contactEmail)) throw new Error("That does not look like an email address.")
  const [[role], [listing]] = await Promise.all([
    database
      .select({ id: directoryPeopleRoles.id })
      .from(directoryPeopleRoles)
      .where(and(eq(directoryPeopleRoles.workspaceId, siteId), eq(directoryPeopleRoles.id, input.roleId)))
      .limit(1),
    input.listingSlug
      ? database
          .select({ id: directoryListings.id })
          .from(directoryListings)
          .where(
            and(
              eq(directoryListings.workspaceId, siteId),
              eq(directoryListings.slug, input.listingSlug),
              eq(directoryListings.status, "published")
            )
          )
          .limit(1)
      : [],
  ])
  if (!role) throw new Error("Pick what they do.")
  if (input.listingSlug && !listing) throw new Error("That place is not on this site any more. Type its name instead.")

  const photo = input.thisIsMe ? input.photo : null
  const wrong = photo
    ? (postPhotoProblem({ name: photo.name, type: photo.type, size: photo.bytes.byteLength }) ?? photoContentProblem(photo))
    : null
  if (wrong) throw new Error(wrong)

  const at = now()
  const [twin] = await database
    .select({ id: directoryPersonSuggestions.id })
    .from(directoryPersonSuggestions)
    .where(and(unconfirmedFrom(siteId, contactEmail, personName(name)), gt(directoryPersonSuggestions.createdAt, new Date(at.getTime() - DAY_MS))))
    .limit(1)
  if (twin) return { outcome: "merged", contactEmail }

  // Stored last, so nothing is stored for a form that is refused.
  const [stored] = photo
    ? await store([photo], PHOTO_FOLDER).catch(() => {
        throw new Error("The photo could not be saved. Try again, or send the form without it.")
      })
    : []
  const id = uuid()
  const { token, link } = freshLink(at)
  try {
    await database.insert(directoryPersonSuggestions).values({
      id,
      workspaceId: siteId,
      ...name,
      roleId: role.id,
      listingId: listing?.id ?? null,
      placeName: listing ? "" : oneLine(input.placeName, PERSON_PLACE_NAME_MAX),
      placeAddress: listing || !input.placeName.trim() ? "" : oneLine(input.placeAddress, PERSON_PLACE_ADDRESS_MAX),
      website: cleanPersonLink(input.website),
      tagline: oneLine(input.tagline, PERSON_TAGLINE_MAX),
      contactEmail,
      thisIsMe: input.thisIsMe,
      photo: stored?.path ?? "",
      phone: input.thisIsMe ? oneLine(input.phone, PERSON_PHONE_MAX) : "",
      ...link,
      createdAt: at,
    })
  } catch (error) {
    // A photo with no row would never be found again.
    if (stored) await deletePhoto(stored.path)
    throw error
  }
  return { outcome: "sent", id, contactEmail, token, personName: personName(name) }
}

/** Never throws: what the photo belonged to is gone or answered already. City tracker's tips use it too. */
export async function deletePhoto(path: string): Promise<void> {
  if (path) await deleteFromR2(path).catch(() => undefined)
}

function unconfirmedFrom(siteId: string, email: string, name: string) {
  return and(
    eq(directoryPersonSuggestions.workspaceId, siteId),
    eq(directoryPersonSuggestions.status, "pending_verification"),
    eq(directoryPersonSuggestions.contactEmail, email.trim().toLowerCase()),
    sql`lower(trim(${directoryPersonSuggestions.firstName} || ' ' || ${directoryPersonSuggestions.lastName})) = ${name.toLowerCase()}`
  )
}

/** "Send it again": a new link for the newest one still unconfirmed, or null when there is none. */
export async function resendPersonSuggestion(
  siteId: string,
  sent: { email: string; name: string },
  database: CustomShellDb = db
): Promise<{ contactEmail: string; token: string; personName: string } | null> {
  const [row] = await database
    .select()
    .from(directoryPersonSuggestions)
    .where(unconfirmedFrom(siteId, sent.email, oneLine(sent.name, PERSON_NAME_MAX * 2 + 1)))
    .orderBy(desc(directoryPersonSuggestions.createdAt))
    .limit(1)
  if (!row) return null
  const { token, link } = freshLink(now())
  const [fresh] = await database
    .update(directoryPersonSuggestions)
    .set(link)
    .where(and(eq(directoryPersonSuggestions.id, row.id), eq(directoryPersonSuggestions.status, "pending_verification")))
    .returning({ id: directoryPersonSuggestions.id })
  return fresh ? { contactEmail: row.contactEmail, token, personName: personName(row) } : null
}

/** Takes back one whose link could not be emailed: it could never be confirmed. */
export async function forgetPersonSuggestion(siteId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .delete(directoryPersonSuggestions)
    .where(
      and(
        eq(directoryPersonSuggestions.workspaceId, siteId),
        eq(directoryPersonSuggestions.id, id),
        eq(directoryPersonSuggestions.status, "pending_verification")
      )
    )
    .returning({ photo: directoryPersonSuggestions.photo })
  if (gone) await deletePhoto(gone.photo)
}

/** Deletes what nobody confirmed, with its photo, four days after its link ran out. Answers how many went. */
export async function sweepUnconfirmedSuggestions(database: CustomShellDb = db, at: Date = now()): Promise<number> {
  const gone = await database
    .delete(directoryPersonSuggestions)
    .where(
      and(
        eq(directoryPersonSuggestions.status, "pending_verification"),
        sql`${directoryPersonSuggestions.verifyExpiresAt} < ${new Date(at.getTime() - 4 * DAY_MS).toISOString()}::timestamptz`
      )
    )
    .returning({ photo: directoryPersonSuggestions.photo })
  await Promise.all(gone.map((row) => deletePhoto(row.photo)))
  return gone.length
}

let lastSweptAt = 0
const SWEEP_EVERY_MS = 60 * 60 * 1000

/** The background ticker's turn, at most once an hour on this server. */
export async function peopleTick(): Promise<void> {
  const at = Date.now()
  if (at - lastSweptAt < SWEEP_EVERY_MS) return
  lastSweptAt = at
  await sweepUnconfirmedSuggestions()
}

export type VerifiedPersonSuggestion =
  | { outcome: "verified"; siteId: string; personName: string }
  | { outcome: "expired" }
  | { outcome: "unknown" }
  /** `waiting` is whether an admin still has it to answer. */
  | { outcome: "already"; waiting: boolean }

/** The link in the email was clicked. */
export async function verifyPersonSuggestion(token: string, database: CustomShellDb = db): Promise<VerifiedPersonSuggestion> {
  const [row] = await database
    .select()
    .from(directoryPersonSuggestions)
    .where(eq(directoryPersonSuggestions.verifyTokenHash, hashToken(token)))
    .limit(1)
  if (!row) return { outcome: "unknown" }
  if (row.status !== "pending_verification") return { outcome: "already", waiting: row.status === "pending_review" }
  const at = now()
  if (!row.verifyExpiresAt || row.verifyExpiresAt <= at) return { outcome: "expired" }
  // Two clicks at the same moment: only one of them confirms it.
  const [confirmed] = await database
    .update(directoryPersonSuggestions)
    .set({ status: "pending_review", verifiedAt: at, verifyExpiresAt: null, updatedAt: at })
    .where(and(eq(directoryPersonSuggestions.id, row.id), eq(directoryPersonSuggestions.status, "pending_verification")))
    .returning({ id: directoryPersonSuggestions.id })
  return confirmed
    ? { outcome: "verified", siteId: row.workspaceId, personName: personName(row) }
    : { outcome: "already", waiting: true }
}

// ---------------------------------------------------------------------------
// The admin's side
// ---------------------------------------------------------------------------

export type PersonSuggestion = {
  id: string
  firstName: string
  lastName: string
  name: string
  role: string | null
  /** The listing picked, or the typed place, or null for neither. */
  place: { listingId: string | null; name: string; address: string } | null
  website: string
  tagline: string
  phone: string
  photoUrl: string
  contactEmail: string
  thisIsMe: boolean
  status: ReviewStatus
  reviewNote: string
  reviewedAt: Date | null
  createdAt: Date
}

/** One suggestion for Needs you, or null once it is gone. One nobody confirmed is not work, so it is left out. */
export async function findPersonSuggestion(siteId: string, id: string, database: CustomShellDb = db): Promise<PersonSuggestion | null> {
  const [row] = await database
    .select({
      sent: directoryPersonSuggestions,
      role: directoryPeopleRoles.name,
      listing: directoryListings.title,
    })
    .from(directoryPersonSuggestions)
    .leftJoin(directoryPeopleRoles, eq(directoryPeopleRoles.id, directoryPersonSuggestions.roleId))
    .leftJoin(directoryListings, eq(directoryListings.id, directoryPersonSuggestions.listingId))
    .where(
      and(
        eq(directoryPersonSuggestions.workspaceId, siteId),
        eq(directoryPersonSuggestions.id, id),
        inArray(directoryPersonSuggestions.status, ["pending_review", "approved", "rejected"])
      )
    )
    .limit(1)
  if (!row) return null
  const { sent, role, listing } = row
  return {
    id: sent.id,
    firstName: sent.firstName,
    lastName: sent.lastName,
    name: personName(sent),
    role,
    place: listing
      ? { listingId: sent.listingId, name: listing, address: "" }
      : sent.placeName
        ? { listingId: null, name: sent.placeName, address: sent.placeAddress }
        : null,
    website: sent.website,
    tagline: sent.tagline,
    phone: sent.phone,
    photoUrl: await photoUrlOf(sent.photo),
    contactEmail: sent.contactEmail,
    thisIsMe: sent.thisIsMe,
    status: sent.status as ReviewStatus,
    reviewNote: sent.reviewNote,
    reviewedAt: sent.reviewedAt,
    createdAt: sent.createdAt,
  }
}

/** The address of a sent photo, which is kept as a path until somebody approves it. */
export const photoUrlOf = (path: string) => (path ? getPublicMediaUrl(path).catch(() => "") : "")

export type AnsweredSuggestion = {
  contactEmail: string
  personName: string
  thisIsMe: boolean
  /** What it became, or null when it was turned down. */
  person: { id: string; slug: string; published: boolean } | null
  /** What was said back, and where a rejected sender is sent instead. */
  note: string
  pointTo: { label: string; url: string } | null
}

/**
 * Where a rejected sender is sent when the person is on the site already, as
 * "Reject, point to it" does for a listing. Somebody who said "This is me" and
 * whose page nobody looks after yet is sent to claim it.
 */
async function pointerToPerson(siteId: string, personId: string, thisIsMe: boolean, database: CustomShellDb) {
  const [[site], [found], origin, open, settings] = await Promise.all([
    database.select({ name: customShellWorkspaces.name }).from(customShellWorkspaces).where(eq(customShellWorkspaces.id, siteId)).limit(1),
    database
      .select({ person: directoryPeople, claimed: sql<boolean>`${isClaimed}` })
      .from(directoryPeople)
      .where(and(listedPeopleOnSite(siteId), eq(directoryPeople.id, personId)))
      .limit(1),
    readerSiteUrl(siteId, database),
    peopleArePublic(siteId, database),
    directorySettingsFor(siteId, database),
  ])
  if (!site || !found) throw new Error("That person is not on the site any more. Reject without pointing to them.")
  if (!open) throw new Error("The People page is not open to everyone, so the link would not open. Reject without pointing to it.")
  const name = personFullName(found.person)
  const page = `${origin}/people/${found.person.slug}`
  const sentence = `It looks like ${name}, who is already on ${site.name}.`
  return thisIsMe && settings.claimsEnabled && !found.claimed
    ? { sentence: `${sentence} If that is you, you can look after the page yourself.`, action: { label: "Look after my page", url: `${page}?claim=start` } }
    : { sentence, action: { label: `See ${name}`, url: page } }
}

/**
 * An admin's answer. Yes makes the person, in one step with the answer, so a
 * suggestion never becomes two. "This is me" goes live unless the role picked
 * has been deleted since: with none it opens as a draft like everybody else's.
 */
export async function reviewPersonSuggestion(
  siteId: string,
  id: string,
  input: ClaimAnswer & { alreadyHereId?: string },
  database: CustomShellDb = db
): Promise<AnsweredSuggestion> {
  const at = now()
  const [before] = await database
    .select()
    .from(directoryPersonSuggestions)
    .where(and(eq(directoryPersonSuggestions.workspaceId, siteId), eq(directoryPersonSuggestions.id, id)))
    .limit(1)
  if (!before) throw new Error("That suggestion is gone.")
  const pointer =
    input.decision === "reject" && input.alreadyHereId
      ? await pointerToPerson(siteId, input.alreadyHereId, before.thisIsMe, database)
      : null
  // The sentence is part of the note, so the record and the email say the same words.
  const note = [pointer?.sentence, (input.note ?? "").trim()].filter(Boolean).join("\n\n").slice(0, 500)
  const photo = before.photo && input.decision === "approve" ? await describePhoto(before.photo, PHOTO_FOLDER, personName(before)) : null
  const person = await database.transaction(async (tx) => {
    const [row] = await tx
      .update(directoryPersonSuggestions)
      .set({ status: input.decision === "approve" ? "approved" : "rejected", photo: "", ...answerColumns({ ...input, note }, at) })
      .where(and(eq(directoryPersonSuggestions.id, id), eq(directoryPersonSuggestions.status, "pending_review")))
      .returning()
    if (!row) throw new Error(PERSON_CLAIM_ERRORS.answered)
    if (input.decision === "reject") return null
    if (photo) {
      await tx.insert(customShellMedia).values({ ...photo.media, workspaceId: siteId, userId: input.reviewerId, createdAt: at, updatedAt: at })
    }
    const places: PersonPlaceInput[] = row.listingId
      ? [{ listingId: row.listingId }]
      : row.placeName
        ? [{ listingId: null, name: row.placeName, address: row.placeAddress }]
        : []
    const made = await writeNewPerson(
      tx,
      siteId,
      {
        ...emptyPersonDetails(),
        firstName: row.firstName,
        lastName: row.lastName,
        tagline: row.tagline,
        website: row.website,
        phone: row.phone,
        photo: photo?.url ?? "",
      },
      { roleIds: row.roleId ? [row.roleId] : [], places, areaIds: [], userId: input.reviewerId }
    )
    const published = row.thisIsMe && Boolean(row.roleId)
    if (published) await publishPerson(siteId, made.id, {}, tx, at)
    await tx.update(directoryPersonSuggestions).set({ personId: made.id }).where(eq(directoryPersonSuggestions.id, id))
    return { ...made, published }
  })
  if (person) await locatePersonPlaces(siteId, person.id, database)
  else await deletePhoto(before.photo)
  return { contactEmail: before.contactEmail, personName: personName(before), thisIsMe: before.thisIsMe, person, note, pointTo: pointer?.action ?? null }
}

/** What the Media library writes down about a photo sent with a form, once an admin uses it. */
export async function describePhoto(path: string, folder: string, altText: string) {
  const [url, file] = await Promise.all([getPublicMediaUrl(path), describeR2Object(path)])
  const filename = path.slice(folder.length + 1)
  return {
    url,
    media: {
      id: uuid(),
      filename,
      originalName: filename,
      altText,
      fileSize: file.size,
      mimeType: file.contentType,
      fileType: getMediaFileType(file.contentType),
      storagePath: path,
      emailProtectedAt: null,
    },
  }
}

/** Deletes a suggestion for good, with its photo while it still has one. */
export async function deletePersonSuggestion(siteId: string, id: string, database: CustomShellDb = db): Promise<void> {
  const [gone] = await database
    .delete(directoryPersonSuggestions)
    .where(
      and(
        eq(directoryPersonSuggestions.workspaceId, siteId),
        eq(directoryPersonSuggestions.id, id),
        eq(directoryPersonSuggestions.status, "pending_review")
      )
    )
    .returning({ photo: directoryPersonSuggestions.photo })
  if (!gone) throw new Error(PERSON_CLAIM_ERRORS.answered)
  await deletePhoto(gone.photo)
}

/** The roles the form offers. A person needs one to be published, so a site with none has no form. */
export async function rolesToSuggest(siteId: string, database: CustomShellDb = db): Promise<{ id: string; name: string }[]> {
  return (await listPeopleRoles(siteId, database)).map(({ id, name }) => ({ id, name }))
}

// ---------------------------------------------------------------------------
// Handing the page over
// ---------------------------------------------------------------------------

/**
 * Gives an account the pages accepted from "This is me" under its own
 * confirmed address, on the site the account belongs to. Asked when My
 * listings opens, which is where the approval email sends them. A page
 * somebody else has been given in the meantime stays theirs.
 */
export async function takeOverPages(userId: string, database: CustomShellDb = db): Promise<number> {
  const taken = database
    .select({ id: directoryPersonClaims.id })
    .from(directoryPersonClaims)
    .where(and(eq(directoryPersonClaims.personId, directoryPersonSuggestions.personId), eq(directoryPersonClaims.status, "approved")))
  const waiting = await database
    .select({ sent: directoryPersonSuggestions })
    .from(directoryPersonSuggestions)
    .innerJoin(customShellUsers, sql`lower(${customShellUsers.email}) = ${directoryPersonSuggestions.contactEmail}`)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonSuggestions.personId))
    .where(
      and(
        eq(customShellUsers.id, userId),
        isNotNull(customShellUsers.emailVerifiedAt),
        or(isNull(customShellUsers.siteId), eq(customShellUsers.siteId, directoryPersonSuggestions.workspaceId)),
        eq(directoryPersonSuggestions.status, "approved"),
        eq(directoryPersonSuggestions.thisIsMe, true),
        isNull(directoryPersonSuggestions.handedOverAt),
        not(exists(taken))
      )
    )
  let given = 0
  for (const { sent } of waiting) {
    const at = now()
    given += await database.transaction(async (tx) => {
      // Written first: two tabs opening the business dashboard at once give one claim.
      const [mine] = await tx
        .update(directoryPersonSuggestions)
        .set({ handedOverAt: at })
        .where(and(eq(directoryPersonSuggestions.id, sent.id), isNull(directoryPersonSuggestions.handedOverAt)))
        .returning({ id: directoryPersonSuggestions.id })
      if (!mine) return 0
      const theirs = and(eq(directoryPersonClaims.personId, sent.personId!), eq(directoryPersonClaims.userId, userId))
      await tx.delete(directoryPersonClaims).where(theirs)
      const claimed = await tx
        .insert(directoryPersonClaims)
        .values({
          id: uuid(),
          workspaceId: sent.workspaceId,
          personId: sent.personId!,
          userId,
          contactEmail: sent.contactEmail,
          status: "approved",
          verifiedAt: sent.verifiedAt,
          reviewedAt: sent.reviewedAt,
          reviewedByUserId: sent.reviewedByUserId,
          createdAt: at,
          updatedAt: at,
        })
        .onConflictDoNothing()
        .returning({ id: directoryPersonClaims.id })
      return claimed.length
    })
    clearPublicDirectoryCache(sent.workspaceId)
  }
  return given
}
