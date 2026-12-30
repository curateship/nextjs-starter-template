import { and, countDistinct, eq, inArray, sql } from "drizzle-orm"

import { PERSON_PLACES_MAX, personFullName, readPersonStatus, type PersonStatus, type PhotoFocus } from "@/lib/directory-people/person-fields"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { directoryListings } from "@/server/directory/schema"
import { peopleAtEachListing } from "@/server/directory-people/cards"
import { readPeople } from "@/server/directory-people/people"
import { directoryPeople, directoryPersonPlaces } from "@/server/directory-people/schema"

/**
 * The People card on an open listing in Admin (task people/01, Parts 10 to
 * 12): who is there, drafts and people off the lists included, and the order
 * the admin drags them into. The order is kept on the link, so it differs
 * from place to place.
 */

/** Somebody picked for a listing, an event or a post, as Admin draws them. Never sent to a visitor. */
export type PickedPerson = {
  id: string
  name: string
  firstName: string
  lastName: string
  photo: string
  photoFocus: PhotoFocus
  role: string
  color: ListingTypeColor | null
  status: PersonStatus
}

/** The most one listing's card reads. A hospital with more still shows them all on its public page. */
const MOST = 200

export async function peopleOfListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<PickedPerson[]> {
  const there = (await peopleAtEachListing(workspaceId, [listingId], { limit: MOST, everybody: true }, database)).get(listingId)
  return pickedPeople(workspaceId, there?.ids ?? [], database)
}

/** These people in the order asked, drafts and people off the lists included. Somebody deleted drops out. */
export async function pickedPeople(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<PickedPerson[]> {
  if (!ids.length) return []
  const people = await readPeople(
    and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, ids)),
    database
  )
  const byId = new Map(people.map((person) => [person.id, person]))
  return ids.flatMap((id) => {
    const person = byId.get(id)
    if (!person) return []
    return [
      {
        id,
        name: personFullName(person),
        firstName: person.firstName,
        lastName: person.lastName,
        photo: person.photo,
        photoFocus: person.photoFocus,
        role: person.roles[0]?.name ?? "",
        color: person.roles[0]?.color ?? null,
        status: readPersonStatus(person.status),
      },
    ]
  })
}

/** Both must be this site's, or an id from another site could tie the two together. */
async function requireBoth(tx: CustomShellDb, workspaceId: string, listingId: string, personId: string) {
  const [person] = await tx
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(and(eq(directoryPeople.workspaceId, workspaceId), eq(directoryPeople.id, personId)))
    .for("update")
  if (!person) throw new Error("That person no longer exists.")
  const [listing] = await tx
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(and(eq(directoryListings.workspaceId, workspaceId), eq(directoryListings.id, listingId)))
  if (!listing) throw new Error("That listing no longer exists.")
}

const touch = (tx: CustomShellDb, personId: string) =>
  tx.update(directoryPeople).set({ updatedAt: now() }).where(eq(directoryPeople.id, personId))

/** Adds the listing to the end of the person's places. Somebody there already stays as they are. */
export async function linkPersonToListing(
  workspaceId: string,
  listingId: string,
  personId: string,
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    await requireBoth(tx, workspaceId, listingId, personId)
    const places = await tx.select().from(directoryPersonPlaces).where(eq(directoryPersonPlaces.personId, personId))
    if (places.some((place) => place.listingId === listingId)) return
    if (places.length >= PERSON_PLACES_MAX) throw new Error(`They have ${PERSON_PLACES_MAX} places already. Take one off to add this one.`)
    await tx.insert(directoryPersonPlaces).values({
      id: uuid(),
      workspaceId,
      personId,
      listingId,
      placeName: "",
      placeAddress: "",
      position: places.reduce((last, place) => Math.max(last, place.position + 1), 0),
    })
    await touch(tx, personId)
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Takes the listing off the person. Neither of them is deleted. */
export async function unlinkPersonFromListing(
  workspaceId: string,
  listingId: string,
  personId: string,
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    const gone = await tx
      .delete(directoryPersonPlaces)
      .where(
        and(
          eq(directoryPersonPlaces.workspaceId, workspaceId),
          eq(directoryPersonPlaces.listingId, listingId),
          eq(directoryPersonPlaces.personId, personId)
        )
      )
      .returning({ id: directoryPersonPlaces.id })
    if (gone.length) await touch(tx, personId)
  })
  clearPublicDirectoryCache(workspaceId)
}

/** Keeps the dragged order. Somebody linked since the card was drawn keeps no number, so they follow by role and name. */
export async function orderPeopleAtListing(
  workspaceId: string,
  listingId: string,
  personIds: string[],
  database: CustomShellDb = db
): Promise<void> {
  const ids = [...new Set(personIds)]
  if (!ids.length) return
  await database.execute(sql`
    update directory_person_places spot set listing_position = wanted.place
    from (values ${sql.join(ids.map((id, index) => sql`(${id}::text, ${index}::int)`), sql`, `)}) as wanted(person_id, place)
    where spot.workspace_id = ${workspaceId} and spot.listing_id = ${listingId} and spot.person_id = wanted.person_id
  `)
  clearPublicDirectoryCache(workspaceId)
}

/** How many people lose a place when these listings are deleted, for the warning. The people stay. */
export async function peopleImpactForListings(workspaceId: string, listingIds: string[], database: CustomShellDb = db): Promise<{ people: number }> {
  if (!listingIds.length) return { people: 0 }
  const [row] = await database
    .select({ people: countDistinct(directoryPersonPlaces.personId) })
    .from(directoryPersonPlaces)
    .where(and(eq(directoryPersonPlaces.workspaceId, workspaceId), inArray(directoryPersonPlaces.listingId, listingIds)))
  return { people: row?.people ?? 0 }
}
