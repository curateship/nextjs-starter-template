import { and, desc, eq, inArray, ne, sql } from "drizzle-orm"

import { sectionsFor, type CustomFieldValue, type CustomSection } from "@/lib/directory/custom-fields"
import { readListingStatus } from "@/lib/directory/listing-status"
import type { EditRequestStatus } from "@/lib/directory/review-status"
import { cleanOtherNames, PERSON_PLACES_MAX, personName } from "@/lib/directory-people/person-fields"
import {
  isHiddenPlace,
  ownerAnswers,
  ownerAreas,
  ownerChangesBetween,
  ownerDetailsOf,
  ownerPlace,
  type OwnerChoices,
  type OwnerPlace,
  type PersonOwnerChanges,
  type PersonOwnerDetails,
} from "@/lib/directory-people/person-owner"
import { cleanWrittenPageBody } from "@/lib/pages/written-page-body"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { answerColumns, ownPersonClaim, PERSON_CLAIM_ERRORS, type ClaimAnswer } from "@/server/directory-people/claims"
import {
  cleanPersonDetails,
  cleanSocialLinks,
  findPerson,
  locatePersonPlaces,
  siteNeighbourhoods,
  updatePerson,
  writePersonPlaces,
  type PersonPlace,
  type SitePerson,
} from "@/server/directory-people/people"
import { directoryPeople, directoryPersonClaims, directoryPersonEdits } from "@/server/directory-people/schema"
import { listCustomSections } from "@/server/directory/custom-sections"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { isOwnedImageUrl } from "@/server/media/library"
import { customShellUsers } from "@/server/schema"

/**
 * What somebody with a claimed page asks to change on it (task people/01, Part
 * 49). Nothing goes live until an admin says yes, and one change waits at a
 * time: sending again replaces it. A change holds only the boxes that differ
 * from the page, cleaned at the door by the same rules the dashboard saves by,
 * so what the admin reads is what would go live.
 */

/** What the site offers in this person's boxes. */
export async function ownerChoicesFor(person: Pick<SitePerson, "workspaceId" | "roles">, database: CustomShellDb): Promise<OwnerChoices> {
  const [sections, neighbourhoods] = await Promise.all([
    listCustomSections(person.workspaceId, database, "person"),
    siteNeighbourhoods(person.workspaceId, database),
  ])
  return { fields: sectionsFor(sections, person.roles.map((role) => role.id)), neighbourhoods }
}

/**
 * A stored change read back. The database hands a tree's keys back in an order
 * of its own, and the card compares as text, so everything holding a tree goes
 * through its cleaner again.
 */
export function readOwnerChanges(stored: unknown, choices: OwnerChoices): PersonOwnerChanges {
  const changes = { ...(stored as PersonOwnerChanges) }
  if (changes.body) changes.body = cleanWrittenPageBody(changes.body)
  if (changes.socialLinks) changes.socialLinks = cleanSocialLinks(changes.socialLinks)
  if (changes.otherNames) changes.otherNames = cleanOtherNames(changes.otherNames)
  if (changes.places) changes.places = changes.places.map(ownerPlace)
  if (changes.areaIds) changes.areaIds = ownerAreas(choices, changes.areaIds)
  if (changes.customValues) changes.customValues = ownerAnswers(choices, changes.customValues)
  return changes
}

/** The listings these places name, as the boxes and the admin's "Before and after" show them. One not published is left out. */
export async function placesNamed(siteId: string, places: readonly OwnerPlace[], database: CustomShellDb): Promise<PersonPlace[]> {
  const ids = [...new Set(places.flatMap((place) => place.listingId ?? []))]
  if (!ids.length) return []
  const rows = await database
    .select({
      id: directoryListings.id,
      slug: directoryListings.slug,
      status: directoryListings.status,
      image: directoryListings.featuredImage,
      name: directoryListings.title,
      address: sql<string>`coalesce(${directoryListings.contactLinks}->>'address', '')`,
    })
    .from(directoryListings)
    .where(and(eq(directoryListings.workspaceId, siteId), inArray(directoryListings.id, ids), ne(directoryListings.status, "draft")))
  return rows.map(({ id, slug, status, image, name, address }) => ({
    id,
    listingId: id,
    listingSlug: slug,
    listingStatus: readListingStatus(status),
    image,
    name,
    address,
    latitude: null,
    longitude: null,
  }))
}

/** The places asked for. One that is new to the page has to be a listing visitors can open. */
async function askedPlaces(person: SitePerson, asked: OwnerPlace[], database: CustomShellDb): Promise<OwnerPlace[]> {
  const places: OwnerPlace[] = []
  for (const place of asked) {
    const next = ownerPlace({ ...place, name: place.name.replace(/\s+/g, " ").trim(), address: place.address.replace(/\s+/g, " ").trim() })
    if (!next.listingId && !next.name) continue
    if (!places.some((each) => JSON.stringify(each) === JSON.stringify(next))) places.push(next)
  }
  const hidden = person.places.filter(isHiddenPlace)
  if (places.length + hidden.length > PERSON_PLACES_MAX) throw new Error(`A page can have up to ${PERSON_PLACES_MAX} places.`)
  const held = new Set(person.places.filter((place) => !isHiddenPlace(place)).map((place) => place.listingId))
  const added = places.filter((place) => place.listingId && !held.has(place.listingId))
  const found = await placesNamed(person.workspaceId, added, database)
  if (found.filter((place) => place.listingStatus === "published").length !== added.length) {
    throw new Error("One of those places is not on this site any more. Take it off, or type its name instead.")
  }
  return places
}

/** Every picture in the answers to the site's own fields, rows of a repeating field included. */
function picturesInAnswers(fields: CustomSection[], answers: PersonOwnerDetails["customValues"]): string[] {
  const text = (value: CustomFieldValue | undefined) => (typeof value === "string" ? [value] : [])
  return fields.flatMap((section) =>
    section.fields.flatMap((field) => {
      const answer = answers[section.slug]?.[field.key]
      if (field.type === "image") return text(answer)
      if (field.type !== "repeater" || !Array.isArray(answer)) return []
      const pictures = field.fields.filter((each) => each.type === "image")
      return answer.flatMap((row) => (typeof row === "object" ? pictures.flatMap((each) => text(row[each.key])) : []))
    })
  )
}

/** The pictures in a set of boxes. */
const picturesOf = (details: PersonOwnerDetails, { fields }: OwnerChoices) =>
  [details.photo, ...details.gallery, ...picturesInAnswers(fields, details.customValues)].filter(Boolean)

export async function requestPersonEdit(
  userId: string,
  claimId: string,
  sent: PersonOwnerChanges,
  database: CustomShellDb = db
): Promise<{ id: string; siteId: string; personName: string }> {
  const own = await ownPersonClaim(userId, claimId, database)
  if (!own) throw new Error(PERSON_CLAIM_ERRORS.notYours)
  const siteId = own.claim.workspaceId
  const person = await findPerson(siteId, own.person.id, database)
  if (!person) throw new Error(PERSON_CLAIM_ERRORS.gone)
  const choices = await ownerChoicesFor(person, database)
  const before = ownerDetailsOf(person, choices)
  const { places, areaIds, ...details } = sent
  const next: PersonOwnerDetails = {
    ...ownerDetailsOf({ ...person, ...(await cleanPersonDetails(siteId, { ...person, ...details }, database)) }, choices),
    places: places ? await askedPlaces(person, places, database) : before.places,
    areaIds: areaIds ? ownerAreas(choices, areaIds) : before.areaIds,
  }
  if (!personName(next)) throw new Error("Your page needs a first or last name.")
  const changes = ownerChangesBetween(before, next)
  if (!Object.keys(changes).length) throw new Error("Nothing has been changed yet.")

  // A picture already on the page may stay. A new one has to be their own upload.
  const onThePage = new Set(picturesOf(before, choices))
  for (const url of new Set(picturesOf(next, choices))) {
    if (!onThePage.has(url) && !(await isOwnedImageUrl(userId, url, database))) {
      throw new Error("One of those pictures is not yours. Pick it again from your own uploads.")
    }
  }

  const at = now()
  const id = uuid()
  await database.transaction(async (tx) => {
    await tx
      .delete(directoryPersonEdits)
      .where(and(eq(directoryPersonEdits.personId, person.id), eq(directoryPersonEdits.status, "pending")))
    await tx.insert(directoryPersonEdits).values({
      id,
      workspaceId: siteId,
      personId: person.id,
      claimId: own.claim.id,
      changes,
      createdAt: at,
      updatedAt: at,
    })
  })
  return { id, siteId, personName: personName(person) }
}

/**
 * Takes back a change that still waits. The delete checks both that it waits
 * and that this account holds the page, so an approval at the same moment and
 * somebody else's id both delete nothing.
 */
export async function withdrawPersonEdit(
  userId: string,
  editId: string,
  database: CustomShellDb = db
): Promise<{ withdrawn: true } | { withdrawn: false; problem: string }> {
  const theirs = database
    .select({ id: directoryPersonClaims.id })
    .from(directoryPersonClaims)
    .where(and(eq(directoryPersonClaims.userId, userId), eq(directoryPersonClaims.status, "approved")))
  const gone = await database
    .delete(directoryPersonEdits)
    .where(
      and(eq(directoryPersonEdits.id, editId), eq(directoryPersonEdits.status, "pending"), inArray(directoryPersonEdits.claimId, theirs))
    )
    .returning({ id: directoryPersonEdits.id })
  return gone.length ? { withdrawn: true } : { withdrawn: false, problem: "That change is not waiting any more." }
}

export type PersonEditSummary = {
  id: string
  personId: string
  personName: string
  photo: string
  ownerName: string
  ownerEmail: string
  /** The boxes asked for, and what the page says in the same boxes today. */
  changes: PersonOwnerChanges
  now: PersonOwnerDetails
  /** What the ids in both stand for. A listing or area that is gone is in neither. */
  choices: OwnerChoices
  listings: PersonPlace[]
  status: EditRequestStatus
  reviewNote: string
  reviewedAt: Date | null
  createdAt: Date
}

async function readEdit(siteId: string, id: string, database: CustomShellDb) {
  const [row] = await database
    .select({ edit: directoryPersonEdits, person: directoryPeople, claim: directoryPersonClaims, name: customShellUsers.name, email: customShellUsers.email })
    .from(directoryPersonEdits)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonEdits.personId))
    .innerJoin(directoryPersonClaims, eq(directoryPersonClaims.id, directoryPersonEdits.claimId))
    .innerJoin(customShellUsers, eq(customShellUsers.id, directoryPersonClaims.userId))
    .where(and(eq(directoryPersonEdits.workspaceId, siteId), eq(directoryPersonEdits.id, id)))
    .limit(1)
  return row ?? null
}

/** One change for Needs you and Waiting, or null once it is gone. */
export async function findPersonEdit(siteId: string, id: string, database: CustomShellDb = db): Promise<PersonEditSummary | null> {
  const row = await readEdit(siteId, id, database)
  const person = row && (await findPerson(siteId, row.person.id, database))
  if (!row || !person) return null
  const choices = await ownerChoicesFor(person, database)
  const changes = readOwnerChanges(row.edit.changes, choices)
  const today = ownerDetailsOf(person, choices)
  return {
    id: row.edit.id,
    personId: row.person.id,
    personName: personName(row.person),
    photo: row.person.photo,
    ownerName: row.name,
    ownerEmail: row.email,
    changes,
    now: today,
    choices,
    listings: await placesNamed(siteId, [...today.places, ...(changes.places ?? [])], database),
    status: row.edit.status as EditRequestStatus,
    reviewNote: row.edit.reviewNote,
    reviewedAt: row.edit.reviewedAt,
    createdAt: row.edit.createdAt,
  }
}

/** New answers over the old ones. An answer to a field of a role they lost stays, hidden. */
function withAnswers(before: SitePerson["customValues"], answers: SitePerson["customValues"]): SitePerson["customValues"] {
  const next = { ...before }
  for (const [section, fields] of Object.entries(answers)) next[section] = { ...next[section], ...fields }
  return next
}

/** An admin's answer. Yes goes through the dashboard's own save, in one step with the answer. */
export async function reviewPersonEdit(
  siteId: string,
  id: string,
  input: ClaimAnswer,
  database: CustomShellDb = db
): Promise<{ personId: string; personName: string; contactEmail: string; userId: string }> {
  const row = await readEdit(siteId, id, database)
  if (!row) throw new Error("That change is gone. They may have taken it back.")
  await database.transaction(async (tx) => {
    const [answered] = await tx
      .update(directoryPersonEdits)
      .set({ status: input.decision === "approve" ? "approved" : "rejected", ...answerColumns(input, now()) })
      .where(and(eq(directoryPersonEdits.id, id), eq(directoryPersonEdits.status, "pending")))
      .returning({ id: directoryPersonEdits.id })
    if (!answered) throw new Error(PERSON_CLAIM_ERRORS.answered)
    if (input.decision === "reject") return
    const person = await findPerson(siteId, row.person.id, tx)
    if (!person) throw new Error(PERSON_CLAIM_ERRORS.gone)
    const { places, customValues, ...changes } = readOwnerChanges(row.edit.changes, await ownerChoicesFor(person, tx))
    await updatePerson(
      siteId,
      person.id,
      {
        ...changes,
        // A focus picked for the old photo means nothing on a new one.
        ...(changes.photo === undefined ? {} : { photoFocus: null }),
        ...(customValues ? { customValues: withAnswers(person.customValues, customValues) } : {}),
      },
      tx
    )
    if (places) {
      // A listing deleted since is left out, and one they were never shown stays.
      const there = new Set((await placesNamed(siteId, places, tx)).map((place) => place.listingId))
      const kept = places.filter((place) => !place.listingId || there.has(place.listingId))
      const ids = new Set(kept.map((place) => place.listingId))
      const hidden = person.places.filter((place) => isHiddenPlace(place) && !ids.has(place.listingId)).map(ownerPlace)
      await writePersonPlaces(tx, siteId, person.id, [...kept, ...hidden])
    }
  })
  if (input.decision === "approve") {
    clearPublicDirectoryCache(siteId)
    // After the answer is saved, because it asks another service and may take a while.
    await locatePersonPlaces(siteId, row.person.id, database)
  }
  return { personId: row.person.id, personName: personName(row.person), contactEmail: row.claim.contactEmail, userId: row.claim.userId }
}

/** The newest change on each of these claims: still waiting, or answered and how. */
export async function newestEdits(claimIds: string[], database: CustomShellDb = db) {
  if (!claimIds.length) return new Map<string, typeof directoryPersonEdits.$inferSelect>()
  const rows = await database
    .selectDistinctOn([directoryPersonEdits.claimId])
    .from(directoryPersonEdits)
    .where(inArray(directoryPersonEdits.claimId, claimIds))
    .orderBy(directoryPersonEdits.claimId, desc(directoryPersonEdits.createdAt), desc(directoryPersonEdits.id))
  return new Map(rows.map((row) => [row.claimId, row]))
}
