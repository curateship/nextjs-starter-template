import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm"

import { standingLabel, type TrackerFace } from "@/lib/city-tracker/tracker-fields"
import { standingDateText } from "@/lib/city-tracker/tracker-timeline"
import { cleanContactLinks } from "@/lib/directory/contact-links"
import { cleanListingHours, listingHoursStatus } from "@/lib/directory/listing-details"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import { LEFT_REASON_PAGE_WORDS, personFullName, type PhotoFocus } from "@/lib/directory-people/person-fields"
import { wallClockAt } from "@/lib/events/event-time"
import { endedWordsFor, priceText, shownAddressText } from "@/lib/real-estate/real-estate-fields"
import { now, uuid } from "@/server/auth/security"
import { placesByIds } from "@/server/city-tracker/places"
import { cityTrackerPlaces } from "@/server/city-tracker/schema"
import { trackerToday } from "@/server/city-tracker/status-now"
import { db, type CustomShellDb } from "@/server/db"
import {
  directoryListings,
  directorySaveCollections,
  directorySaveItems,
} from "@/server/directory/schema"
import { customShellContacts, customShellUsers, customShellWorkspaces } from "@/server/schema"
import { siteTimeZone } from "@/server/directory/settings"
import { directorySiteUrl } from "@/server/directory/site-url"
import { isUniqueClash } from "@/server/directory/unique-clash"
import {
  publicListingCardsByIds,
  type PublicListingCard,
  type PublicSite,
} from "@/server/directory/public"
import { readPeople } from "@/server/directory-people/people"
import { directoryPeople } from "@/server/directory-people/schema"
import { memberChoices } from "@/server/my-dashboard/choices"
import { isAProperty } from "@/server/real-estate/lister"
import { siteRealEstate } from "@/server/real-estate/schema"

/**
 * What one saved item holds: one of the site's listings, a property (task
 * real-estate/01, Part 39), a person (task people/01, Part 37) or a City
 * tracker place (task city-tracker/01, Part 46). Each has a `saves.ts` of its
 * own that checks it and calls the three `...Of`, `...Subject...` and
 * `...Holding` functions below with one.
 */
export type SaveSubject = { listingId: string } | { propertyId: string } | { personId: string } | { trackerPlaceId: string }

const itemHolds = (subject: SaveSubject) =>
  "propertyId" in subject
    ? eq(directorySaveItems.propertyId, subject.propertyId)
    : "personId" in subject
      ? eq(directorySaveItems.personId, subject.personId)
      : "trackerPlaceId" in subject
        ? eq(directorySaveItems.trackerPlaceId, subject.trackerPlaceId)
        : eq(directorySaveItems.listingId, subject.listingId)

export type SaveCollectionState = {
  id: string
  name: string
  saved: boolean
  itemCount: number
}

export type SavedListing = {
  id: string
  title: string
  slug: string
  /** The listing's page on its own site, which may not be the one visited. */
  url: string
  featuredImage: string
  address: string
  /** "Open now · closes 10 PM" by the site's clock. Empty for a place with no hours. */
  openText: string
  /** Where its pin goes. Null for a place with no spot on the map. */
  pin: { latitude: number; longitude: number } | null
  savedAt: Date
}

/**
 * A saved property. It stays in the list after it ends, saying so, and only
 * its owner and an admin ever see it: a public profile leaves properties out.
 */
export type SavedProperty = {
  id: string
  title: string
  /** Its page on its own site, which says so once it has ended. */
  url: string
  image: string
  /** Without the street number when its poster hid the address. */
  address: string
  price: string
  /** Empty while it is up. Then "Sold", "Rented" or "No longer available", as its own page says. */
  ended: string
  savedAt: Date
}

/**
 * A saved person. Somebody off the lists stays in the list, greyed, with the
 * reason. Only its owner and an admin ever see it: a public profile leaves
 * people out.
 */
export type SavedPerson = {
  id: string
  name: string
  /** Their page on their own site. */
  url: string
  photo: string
  photoFocus: PhotoFocus
  firstName: string
  lastName: string
  color: ListingTypeColor
  /** Their main role, or empty. */
  role: string
  /** Empty while they are on the lists. Then "Retired" or whatever their page says. */
  left: string
  savedAt: Date
}

/**
 * A saved City tracker place, saying how it stands today. One that is
 * unpublished drops out and comes back with its page. Only its owner and an
 * admin ever see it: a public profile leaves places out.
 */
export type SavedTrackerPlace = {
  id: string
  name: string
  /** Its page on its own site. */
  url: string
  place: TrackerFace
  /** "Opening soon · Opening March 2027". */
  line: string
  savedAt: Date
}

export type SavedCollection = {
  id: string
  name: string
  isPublic: boolean
  siteId: string
  siteName: string
  /** The site's own address, where its listings and profile pages live. */
  siteUrl: string
  profileUrl: string
  items: SavedListing[]
  properties: SavedProperty[]
  people: SavedPerson[]
  places: SavedTrackerPlace[]
}

export type PublicSavedCollection = {
  id: string
  name: string
  listings: PublicListingCard[]
}

export type PublicSavedProfile = {
  site: PublicSite
  /** Whose lists these are, once they chose to say so on their Profile. */
  owner: { name: string; photo: string } | null
  collections: PublicSavedCollection[]
}

export type AdminSavedCollection = SavedCollection & {
  ownerId: string
  ownerName: string
  ownerEmail: string
}

export type AdminSavedCollectionSummary = {
  /** The person who made it, where they are one of the CRM's subscribers. An account alone is not. */
  ownerContactId: string | null
  id: string
  name: string
  isPublic: boolean
  ownerId: string
  ownerName: string
  ownerEmail: string
  itemCount: number
}

export type SavedCollectionSortColumn =
  "name" | "owner" | "visibility" | "listings"

async function publishedListing(
  workspaceId: string,
  listingId: string,
  database: CustomShellDb
) {
  const [listing] = await database
    .select({ id: directoryListings.id })
    .from(directoryListings)
    .where(
      and(
        eq(directoryListings.id, listingId),
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.status, "published")
      )
    )
    .limit(1)
  if (!listing) throw new Error("That listing is not available to save.")
  return listing
}

async function ensureFirstCollection(
  workspaceId: string,
  userId: string,
  database: CustomShellDb
) {
  const [existing] = await database
    .select({ id: directorySaveCollections.id })
    .from(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.userId, userId)
      )
    )
    .limit(1)
  if (existing) return

  const at = now()
  await database
    .insert(directorySaveCollections)
    .values({
      id: uuid(),
      workspaceId,
      userId,
      name: "Saved",
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing()
}

/** A listing's save folders for this account and this site only. */
export async function saveStateFor(
  workspaceId: string,
  userId: string,
  listingId: string,
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await publishedListing(workspaceId, listingId, database)
  return saveStateOf(workspaceId, userId, { listingId }, database)
}

/** The same for anything a saved item can hold. The caller has checked the thing itself. */
export async function saveStateOf(
  workspaceId: string,
  userId: string,
  subject: SaveSubject,
  database: CustomShellDb = db
): Promise<SaveCollectionState[]> {
  await ensureFirstCollection(workspaceId, userId, database)

  const rows = await database
    .select({
      id: directorySaveCollections.id,
      name: directorySaveCollections.name,
      saved: sql<boolean>`coalesce(bool_or(${itemHolds(subject)}), false)`,
      itemCount: sql<number>`count(${directorySaveItems.id})::int`,
    })
    .from(directorySaveCollections)
    .leftJoin(
      directorySaveItems,
      and(
        eq(directorySaveItems.collectionId, directorySaveCollections.id),
        eq(directorySaveItems.userId, userId),
        eq(directorySaveItems.workspaceId, workspaceId)
      )
    )
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.userId, userId)
      )
    )
    .groupBy(directorySaveCollections.id)
    .orderBy(
      asc(directorySaveCollections.createdAt),
      asc(directorySaveCollections.name)
    )

  return rows
}

/**
 * Which of these listings, properties, people and City tracker places are in
 * any of this account's lists on this site. For the bookmarks on a public page, which ask once it has drawn.
 */
export async function savedAmong(
  workspaceId: string,
  userId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<string[]> {
  if (!ids.length) return []
  const rows = await database
    .select({
      listingId: directorySaveItems.listingId,
      propertyId: directorySaveItems.propertyId,
      personId: directorySaveItems.personId,
      trackerPlaceId: directorySaveItems.trackerPlaceId,
    })
    .from(directorySaveItems)
    .where(
      and(
        eq(directorySaveItems.workspaceId, workspaceId),
        eq(directorySaveItems.userId, userId),
        or(
          inArray(directorySaveItems.listingId, ids),
          inArray(directorySaveItems.propertyId, ids),
          inArray(directorySaveItems.personId, ids),
          inArray(directorySaveItems.trackerPlaceId, ids)
        )
      )
    )
  return [...new Set(rows.map((row) => row.listingId ?? row.propertyId ?? row.personId ?? row.trackerPlaceId!))]
}

/** Add or remove one listing. Every id is checked against the account and site. */
export async function setListingSaved(
  workspaceId: string,
  userId: string,
  input: { collectionId: string; listingId: string; saved: boolean },
  database: CustomShellDb = db
) {
  await publishedListing(workspaceId, input.listingId, database)
  return setSubjectSaved(workspaceId, userId, input, { listingId: input.listingId }, database)
}

/** The same for anything a saved item can hold. The caller has checked the thing itself. */
export async function setSubjectSaved(
  workspaceId: string,
  userId: string,
  input: { collectionId: string; saved: boolean },
  subject: SaveSubject,
  database: CustomShellDb = db
) {
  const [collection] = await database
    .select({ id: directorySaveCollections.id })
    .from(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.id, input.collectionId),
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.userId, userId)
      )
    )
    .limit(1)
  if (!collection) throw new Error("That saved list no longer exists.")

  if (input.saved) {
    await database
      .insert(directorySaveItems)
      .values({
        id: uuid(),
        workspaceId,
        userId,
        collectionId: collection.id,
        ...subject,
        createdAt: now(),
      })
      .onConflictDoNothing()
  } else {
    await database
      .delete(directorySaveItems)
      .where(
        and(
          eq(directorySaveItems.workspaceId, workspaceId),
          eq(directorySaveItems.userId, userId),
          eq(directorySaveItems.collectionId, collection.id),
          itemHolds(subject)
        )
      )
  }

  await database
    .update(directorySaveCollections)
    .set({ updatedAt: now() })
    .where(eq(directorySaveCollections.id, collection.id))
  return saveStateOf(workspaceId, userId, subject, database)
}

/** Create a named list and put this listing in it as one transaction. */
export async function createSaveCollection(
  workspaceId: string,
  userId: string,
  input: { listingId: string; name: string },
  database: CustomShellDb = db
) {
  await publishedListing(workspaceId, input.listingId, database)
  return createSaveCollectionHolding(workspaceId, userId, input.name, { listingId: input.listingId }, database)
}

/** The same for anything a saved item can hold. The caller has checked the thing itself. */
export async function createSaveCollectionHolding(
  workspaceId: string,
  userId: string,
  nameInput: string,
  subject: SaveSubject,
  database: CustomShellDb = db
) {
  const name = nameInput.trim().replace(/\s+/g, " ").slice(0, 80)
  if (!name) throw new Error("Give the saved list a name.")

  const [duplicate] = await database
    .select({ id: directorySaveCollections.id })
    .from(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.userId, userId),
        sql`lower(${directorySaveCollections.name}) = ${name.toLowerCase()}`
      )
    )
    .limit(1)
  if (duplicate)
    throw new Error("You already have a saved list with that name.")

  const at = now()
  await database.transaction(async (tx) => {
    const collectionId = uuid()
    const [created] = await tx
      .insert(directorySaveCollections)
      .values({
        id: collectionId,
        workspaceId,
        userId,
        name,
        createdAt: at,
        updatedAt: at,
      })
      .onConflictDoNothing()
      .returning({ id: directorySaveCollections.id })
    if (!created)
      throw new Error("You already have a saved list with that name.")
    await tx.insert(directorySaveItems).values({
      id: uuid(),
      workspaceId,
      userId,
      collectionId,
      ...subject,
      createdAt: at,
    })
  })
  return saveStateOf(workspaceId, userId, subject, database)
}

/**
 * The saved properties in these lists, newest first, by list. One that ended
 * stays and says so, in the words its own page uses, and keeps its photo only
 * while that page does. One that is neither up nor ended is left out.
 */
async function savedPropertiesIn(
  siteUrls: ReadonlyMap<string, string>,
  database: CustomShellDb,
  at: Date = now()
): Promise<Map<string, SavedProperty[]>> {
  const found = new Map<string, SavedProperty[]>()
  if (siteUrls.size === 0) return found
  const rows = await database
    .select({
      collectionId: directorySaveItems.collectionId,
      id: siteRealEstate.id,
      title: siteRealEstate.title,
      slug: siteRealEstate.slug,
      deal: siteRealEstate.deal,
      priceCents: siteRealEstate.priceCents,
      address: siteRealEstate.address,
      unit: siteRealEstate.unit,
      hideAddress: siteRealEstate.hideAddress,
      featuredImage: siteRealEstate.featuredImage,
      gallery: siteRealEstate.gallery,
      status: siteRealEstate.status,
      endsAt: siteRealEstate.endsAt,
      endReason: siteRealEstate.endReason,
      showAsEnded: siteRealEstate.showAsEnded,
      savedAt: directorySaveItems.createdAt,
    })
    .from(directorySaveItems)
    .innerJoin(
      siteRealEstate,
      and(
        eq(siteRealEstate.id, directorySaveItems.propertyId),
        eq(siteRealEstate.workspaceId, directorySaveItems.workspaceId),
        isAProperty,
        inArray(siteRealEstate.status, ["active", "ended"])
      )
    )
    .where(inArray(directorySaveItems.collectionId, [...siteUrls.keys()]))
    .orderBy(desc(directorySaveItems.createdAt), asc(directorySaveItems.id))
  for (const row of rows) {
    const up = row.status === "active" && row.endsAt !== null && row.endsAt > at
    const list = found.get(row.collectionId) ?? []
    list.push({
      id: row.id,
      title: row.title,
      url: `${siteUrls.get(row.collectionId)}/real-estate/${row.slug}`,
      image: up || row.showAsEnded ? row.featuredImage || row.gallery[0] || "" : "",
      address: shownAddressText(row),
      price: up ? priceText({ deal: row.deal === "rent" ? "rent" : "sale", priceCents: row.priceCents }) : "",
      ended: up ? "" : endedWordsFor(row),
      savedAt: row.savedAt,
    })
    found.set(row.collectionId, list)
  }
  return found
}

/** The people in these lists, newest save first. A draft is left out, as a draft listing is. */
async function savedPeopleIn(siteUrls: ReadonlyMap<string, string>, database: CustomShellDb): Promise<Map<string, SavedPerson[]>> {
  const found = new Map<string, SavedPerson[]>()
  if (siteUrls.size === 0) return found
  const rows = await database
    .select({
      collectionId: directorySaveItems.collectionId,
      personId: directoryPeople.id,
      savedAt: directorySaveItems.createdAt,
    })
    .from(directorySaveItems)
    .innerJoin(
      directoryPeople,
      and(
        eq(directoryPeople.id, directorySaveItems.personId),
        eq(directoryPeople.workspaceId, directorySaveItems.workspaceId),
        inArray(directoryPeople.status, ["published", "left"])
      )
    )
    .where(inArray(directorySaveItems.collectionId, [...siteUrls.keys()]))
    .orderBy(desc(directorySaveItems.createdAt), asc(directorySaveItems.id))
  if (!rows.length) return found
  const people = await readPeople(inArray(directoryPeople.id, [...new Set(rows.map((row) => row.personId))]), database)
  const byId = new Map(people.map((person) => [person.id, person]))
  for (const { collectionId, personId, savedAt } of rows) {
    const person = byId.get(personId)
    if (!person) continue
    const [main] = person.roles
    const list = found.get(collectionId) ?? []
    list.push({
      id: person.id,
      name: personFullName(person),
      url: `${siteUrls.get(collectionId)}/people/${person.slug}`,
      photo: person.photo,
      photoFocus: person.photoFocus,
      firstName: person.firstName,
      lastName: person.lastName,
      color: main?.color ?? "slate",
      role: main?.name ?? "",
      left: person.status === "left" ? LEFT_REASON_PAGE_WORDS[person.leftReason ?? "none"] : "",
      savedAt,
    })
    found.set(collectionId, list)
  }
  return found
}

/** The City tracker places in these lists, newest save first, each as it stands on its own site's day. */
async function savedPlacesIn(siteUrls: ReadonlyMap<string, string>, database: CustomShellDb): Promise<Map<string, SavedTrackerPlace[]>> {
  const found = new Map<string, SavedTrackerPlace[]>()
  if (siteUrls.size === 0) return found
  const rows = await database
    .select({
      collectionId: directorySaveItems.collectionId,
      siteId: directorySaveItems.workspaceId,
      placeId: cityTrackerPlaces.id,
      savedAt: directorySaveItems.createdAt,
    })
    .from(directorySaveItems)
    .innerJoin(
      cityTrackerPlaces,
      and(
        eq(cityTrackerPlaces.id, directorySaveItems.trackerPlaceId),
        eq(cityTrackerPlaces.workspaceId, directorySaveItems.workspaceId),
        eq(cityTrackerPlaces.state, "published")
      )
    )
    .where(inArray(directorySaveItems.collectionId, [...siteUrls.keys()]))
    .orderBy(desc(directorySaveItems.createdAt), asc(directorySaveItems.id))
  const sites = [...new Set(rows.map((row) => row.siteId))]
  const read = await Promise.all(
    sites.map(async (siteId) => {
      const today = await trackerToday(siteId, database)
      const ids = [...new Set(rows.filter((row) => row.siteId === siteId).map((row) => row.placeId))]
      return (await placesByIds(siteId, ids, today, database)).map((place) => ({ place, today }))
    })
  )
  const byId = new Map(read.flat().map((each) => [each.place.id, each]))
  for (const { collectionId, placeId, savedAt } of rows) {
    const at = byId.get(placeId)
    if (!at) continue
    const { id, name, slug, status, photo, photoFocus, kind } = at.place
    const list = found.get(collectionId) ?? []
    list.push({
      id,
      name,
      url: `${siteUrls.get(collectionId)}/city-tracker/${slug}`,
      place: { status, photo, photoFocus, kind: kind && { icon: kind.icon } },
      line: [standingLabel(at.place), standingDateText(at.place, at.today)].filter(Boolean).join(" · "),
      savedAt,
    })
    found.set(collectionId, list)
  }
  return found
}

/** The words the listing's own page says, or nothing for one that never gave its hours. */
function openTextOf(stored: unknown, wallClock: string): string {
  const hours = cleanListingHours(stored)
  return Object.values(hours).some(Boolean) ? listingHoursStatus(hours, wallClock) : ""
}

/** All saved folders for an account, grouped by site by the caller. */
export async function savedCollectionsForUser(
  userId: string,
  database: CustomShellDb = db
): Promise<SavedCollection[]> {
  const rows = await database
    .select({
      collectionId: directorySaveCollections.id,
      collectionName: directorySaveCollections.name,
      isPublic: directorySaveCollections.isPublic,
      siteId: directorySaveCollections.workspaceId,
      siteName: customShellWorkspaces.name,
      siteSubdomain: customShellWorkspaces.subdomain,
      siteCustomDomain: customShellWorkspaces.customDomain,
      listingId: directoryListings.id,
      title: directoryListings.title,
      slug: directoryListings.slug,
      featuredImage: directoryListings.featuredImage,
      contactLinks: directoryListings.contactLinks,
      hours: directoryListings.hours,
      latitude: directoryListings.latitude,
      longitude: directoryListings.longitude,
      savedAt: directorySaveItems.createdAt,
    })
    .from(directorySaveCollections)
    .innerJoin(
      customShellWorkspaces,
      eq(customShellWorkspaces.id, directorySaveCollections.workspaceId)
    )
    .leftJoin(
      directorySaveItems,
      and(
        eq(directorySaveItems.collectionId, directorySaveCollections.id),
        eq(directorySaveItems.userId, userId)
      )
    )
    .leftJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directorySaveItems.listingId),
        eq(directoryListings.workspaceId, directorySaveCollections.workspaceId),
        eq(directoryListings.status, "published")
      )
    )
    .where(eq(directorySaveCollections.userId, userId))
    .orderBy(
      asc(customShellWorkspaces.name),
      asc(directorySaveCollections.createdAt),
      desc(directorySaveItems.createdAt)
    )

  // Each site's own clock: a place is open or not where it is, never where the reader is.
  const at = now()
  const clocks = new Map(
    await Promise.all(
      [...new Set(rows.map((row) => row.siteId))].map(
        async (siteId) => [siteId, wallClockAt(await siteTimeZone(siteId, database), at)] as const
      )
    )
  )
  const collections = new Map<string, SavedCollection>()
  for (const row of rows) {
    let collection = collections.get(row.collectionId)
    if (!collection) {
      const siteUrl = directorySiteUrl({
        subdomain: row.siteSubdomain,
        customDomain: row.siteCustomDomain || null,
      })
      collection = {
        id: row.collectionId,
        name: row.collectionName,
        isPublic: row.isPublic,
        siteId: row.siteId,
        siteName: row.siteName,
        siteUrl,
        profileUrl: `${siteUrl}/profile/${userId}`,
        items: [],
        properties: [],
        people: [],
        places: [],
      }
      collections.set(row.collectionId, collection)
    }
    if (row.listingId && row.title && row.slug && row.savedAt) {
      collection.items.push({
        id: row.listingId,
        title: row.title,
        slug: row.slug,
        url: `${collection.siteUrl}/directory/${row.slug}`,
        featuredImage: row.featuredImage ?? "",
        address: cleanContactLinks(row.contactLinks).address,
        openText: openTextOf(row.hours, clocks.get(row.siteId) ?? ""),
        pin: row.latitude !== null && row.longitude !== null ? { latitude: row.latitude, longitude: row.longitude } : null,
        savedAt: row.savedAt,
      })
    }
  }
  const urls = new Map([...collections.values()].map((collection) => [collection.id, collection.siteUrl]))
  const [properties, people, places] = await Promise.all([
    savedPropertiesIn(urls, database),
    savedPeopleIn(urls, database),
    savedPlacesIn(urls, database),
  ])
  for (const collection of collections.values()) {
    collection.properties = properties.get(collection.id) ?? []
    collection.people = people.get(collection.id) ?? []
    collection.places = places.get(collection.id) ?? []
  }
  return [...collections.values()]
}

/**
 * Moves one saved thing to another of this account's lists, or adds it to a
 * second one with `keep` (task directory/52, Part 26). A new list is named
 * instead of picked. Something already in the other list is there once.
 */
export async function moveSavedItem(
  workspaceId: string,
  userId: string,
  input: { fromId: string; to: { listId: string } | { newName: string }; keep: boolean; subject: SaveSubject },
  database: CustomShellDb = db
): Promise<void> {
  await database.transaction(async (tx) => {
    await editableSaveCollection(workspaceId, input.fromId, tx, userId)
    const mine = and(
      eq(directorySaveItems.workspaceId, workspaceId),
      eq(directorySaveItems.userId, userId),
      eq(directorySaveItems.collectionId, input.fromId),
      itemHolds(input.subject)
    )
    const [item] = await tx.select({ id: directorySaveItems.id }).from(directorySaveItems).where(mine).limit(1)
    if (!item) throw new Error("That is not in this list any more.")
    if ("newName" in input.to) {
      await createSaveCollectionHolding(workspaceId, userId, input.to.newName, input.subject, tx)
    } else {
      await editableSaveCollection(workspaceId, input.to.listId, tx, userId)
      await setSubjectSaved(workspaceId, userId, { collectionId: input.to.listId, saved: true }, input.subject, tx)
    }
    if (!input.keep) await tx.delete(directorySaveItems).where(mine)
  })
}

/** Change one list's public status after checking its owner and site. */
export async function setSaveCollectionPublic(
  workspaceId: string,
  userId: string,
  collectionId: string,
  isPublic: boolean,
  database: CustomShellDb = db
) {
  return updateSaveCollectionPublic(
    workspaceId,
    collectionId,
    isPublic,
    database,
    userId
  )
}

export async function setSaveCollectionPublicAsAdmin(
  workspaceId: string,
  collectionId: string,
  isPublic: boolean,
  database: CustomShellDb = db
) {
  return updateSaveCollectionPublic(
    workspaceId,
    collectionId,
    isPublic,
    database
  )
}

async function updateSaveCollectionPublic(
  workspaceId: string,
  collectionId: string,
  isPublic: boolean,
  database: CustomShellDb,
  userId?: string
) {
  const [updated] = await database
    .update(directorySaveCollections)
    .set({ isPublic, updatedAt: now() })
    .where(
      and(
        eq(directorySaveCollections.id, collectionId),
        eq(directorySaveCollections.workspaceId, workspaceId),
        ...(userId ? [eq(directorySaveCollections.userId, userId)] : [])
      )
    )
    .returning({ id: directorySaveCollections.id })

  if (!updated) throw new Error("That saved list no longer exists.")
  return { collectionId: updated.id, isPublic }
}

async function editableSaveCollection(
  workspaceId: string,
  collectionId: string,
  database: CustomShellDb,
  userId?: string
) {
  const [collection] = await database
    .select({
      id: directorySaveCollections.id,
      userId: directorySaveCollections.userId,
    })
    .from(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.id, collectionId),
        eq(directorySaveCollections.workspaceId, workspaceId),
        ...(userId ? [eq(directorySaveCollections.userId, userId)] : [])
      )
    )
    .limit(1)
  if (!collection) throw new Error("That saved list no longer exists.")
  return collection
}

async function renameEditableSaveCollection(
  workspaceId: string,
  collectionId: string,
  nameInput: string,
  database: CustomShellDb,
  userId?: string
) {
  const collection = await editableSaveCollection(
    workspaceId,
    collectionId,
    database,
    userId
  )
  const name = nameInput.trim().replace(/\s+/g, " ").slice(0, 80)
  if (!name) throw new Error("Give the saved list a name.")

  const [duplicate] = await database
    .select({ id: directorySaveCollections.id })
    .from(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.userId, collection.userId),
        sql`lower(${directorySaveCollections.name}) = ${name.toLowerCase()}`,
        sql`${directorySaveCollections.id} <> ${collection.id}`
      )
    )
    .limit(1)
  if (duplicate)
    throw new Error("That account already has a saved list with that name.")

  try {
    await database
      .update(directorySaveCollections)
      .set({ name, updatedAt: now() })
      .where(eq(directorySaveCollections.id, collection.id))
  } catch (error) {
    if (isUniqueClash(error, SAVED_LIST_NAME_INDEX)) {
      throw new Error("That account already has a saved list with that name.")
    }
    throw error
  }
  return { collectionId: collection.id, name }
}

const SAVED_LIST_NAME_INDEX = "ux_directory_save_collections_site_user_name"

export function renameSaveCollection(
  workspaceId: string,
  userId: string,
  collectionId: string,
  name: string,
  database: CustomShellDb = db
) {
  return renameEditableSaveCollection(
    workspaceId,
    collectionId,
    name,
    database,
    userId
  )
}

export function renameSaveCollectionAsAdmin(
  workspaceId: string,
  collectionId: string,
  name: string,
  database: CustomShellDb = db
) {
  return renameEditableSaveCollection(workspaceId, collectionId, name, database)
}

async function deleteEditableSaveCollection(
  workspaceId: string,
  collectionId: string,
  database: CustomShellDb,
  userId?: string
) {
  const collection = await editableSaveCollection(
    workspaceId,
    collectionId,
    database,
    userId
  )
  await database
    .delete(directorySaveCollections)
    .where(eq(directorySaveCollections.id, collection.id))
  return { collectionId: collection.id }
}

export function deleteSaveCollection(
  workspaceId: string,
  userId: string,
  collectionId: string,
  database: CustomShellDb = db
) {
  return deleteEditableSaveCollection(
    workspaceId,
    collectionId,
    database,
    userId
  )
}

export async function deleteSaveCollectionsAsAdmin(
  workspaceId: string,
  collectionIds: string[],
  database: CustomShellDb = db
) {
  if (collectionIds.length === 0) return { deleted: [] as string[] }
  const deleted = await database
    .delete(directorySaveCollections)
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        inArray(directorySaveCollections.id, collectionIds)
      )
    )
    .returning({ id: directorySaveCollections.id })
  return { deleted: deleted.map((row) => row.id) }
}

export async function removeSavedItemAsAdmin(
  workspaceId: string,
  collectionId: string,
  subject: SaveSubject,
  database: CustomShellDb = db
) {
  const collection = await editableSaveCollection(
    workspaceId,
    collectionId,
    database
  )
  await database
    .delete(directorySaveItems)
    .where(
      and(
        eq(directorySaveItems.workspaceId, workspaceId),
        eq(directorySaveItems.userId, collection.userId),
        eq(directorySaveItems.collectionId, collection.id),
        itemHolds(subject)
      )
    )
  await database
    .update(directorySaveCollections)
    .set({ updatedAt: now() })
    .where(eq(directorySaveCollections.id, collection.id))
  return { collectionId: collection.id, ...subject }
}

/** One bounded page for the admin table. List contents load only when opened. */
export async function savedCollectionPageForWorkspace(
  workspaceId: string,
  options: {
    search?: string
    sort?: SavedCollectionSortColumn
    direction?: "asc" | "desc"
    limit?: number
    offset?: number
  } = {},
  database: CustomShellDb = db
): Promise<{ collections: AdminSavedCollectionSummary[]; total: number }> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100)
  const offset = Math.max(options.offset ?? 0, 0)
  const filters = [eq(directorySaveCollections.workspaceId, workspaceId)]
  const search = options.search?.trim()
  if (search) {
    const pattern = `%${search}%`
    const searchFilter = or(
      ilike(directorySaveCollections.name, pattern),
      ilike(customShellUsers.name, pattern),
      ilike(customShellUsers.email, pattern)
    )
    if (searchFilter) filters.push(searchFilter)
  }
  const where = and(...filters)
  // What the opened list shows: its published listings and places, its properties that are up or ended, and its people with a page.
  const itemCount = sql<number>`(count(${directoryListings.id}) + count(${siteRealEstate.id}) + count(${directoryPeople.id}) + count(${cityTrackerPlaces.id}))::int`
  const order = options.direction === "desc" ? desc : asc
  const column = {
    name: directorySaveCollections.name,
    owner: customShellUsers.name,
    visibility: directorySaveCollections.isPublic,
    listings: itemCount,
  }[options.sort ?? "name"]

  const [collections, [totalRow]] = await Promise.all([
    database
      .select({
        id: directorySaveCollections.id,
        name: directorySaveCollections.name,
        isPublic: directorySaveCollections.isPublic,
        ownerId: directorySaveCollections.userId,
        ownerName: customShellUsers.name,
        ownerEmail: customShellUsers.email,
        ownerContactId: sql<string | null>`(
          select person.id from ${customShellContacts} person
          where person.workspace_id = ${workspaceId} and lower(person.email) = lower(${customShellUsers.email})
          limit 1
        )`,
        itemCount,
      })
      .from(directorySaveCollections)
      .innerJoin(
        customShellUsers,
        eq(customShellUsers.id, directorySaveCollections.userId)
      )
      .leftJoin(
        directorySaveItems,
        and(
          eq(directorySaveItems.collectionId, directorySaveCollections.id),
          eq(directorySaveItems.workspaceId, workspaceId)
        )
      )
      .leftJoin(
        directoryListings,
        and(
          eq(directoryListings.id, directorySaveItems.listingId),
          eq(directoryListings.workspaceId, workspaceId),
          eq(directoryListings.status, "published")
        )
      )
      .leftJoin(
        siteRealEstate,
        and(
          eq(siteRealEstate.id, directorySaveItems.propertyId),
          eq(siteRealEstate.workspaceId, workspaceId),
          isAProperty,
          inArray(siteRealEstate.status, ["active", "ended"])
        )
      )
      .leftJoin(
        directoryPeople,
        and(
          eq(directoryPeople.id, directorySaveItems.personId),
          eq(directoryPeople.workspaceId, workspaceId),
          inArray(directoryPeople.status, ["published", "left"])
        )
      )
      .leftJoin(
        cityTrackerPlaces,
        and(
          eq(cityTrackerPlaces.id, directorySaveItems.trackerPlaceId),
          eq(cityTrackerPlaces.workspaceId, workspaceId),
          eq(cityTrackerPlaces.state, "published")
        )
      )
      .where(where)
      .groupBy(
        directorySaveCollections.id,
        customShellUsers.name,
        customShellUsers.email
      )
      .orderBy(order(column), asc(directorySaveCollections.id))
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(directorySaveCollections)
      .innerJoin(
        customShellUsers,
        eq(customShellUsers.id, directorySaveCollections.userId)
      )
      .where(where),
  ])

  return { collections, total: totalRow?.total ?? 0 }
}

/** The opened list and its published items, still limited to the selected site. */
export async function savedCollectionForWorkspace(
  workspaceId: string,
  collectionId: string,
  database: CustomShellDb = db
): Promise<AdminSavedCollection | null> {
  const rows = await database
    .select({
      collectionId: directorySaveCollections.id,
      collectionName: directorySaveCollections.name,
      isPublic: directorySaveCollections.isPublic,
      ownerId: directorySaveCollections.userId,
      ownerName: customShellUsers.name,
      ownerEmail: customShellUsers.email,
      siteId: directorySaveCollections.workspaceId,
      siteName: customShellWorkspaces.name,
      siteSubdomain: customShellWorkspaces.subdomain,
      siteCustomDomain: customShellWorkspaces.customDomain,
      listingId: directoryListings.id,
      title: directoryListings.title,
      slug: directoryListings.slug,
      featuredImage: directoryListings.featuredImage,
      contactLinks: directoryListings.contactLinks,
      savedAt: directorySaveItems.createdAt,
    })
    .from(directorySaveCollections)
    .innerJoin(
      customShellUsers,
      eq(customShellUsers.id, directorySaveCollections.userId)
    )
    .innerJoin(
      customShellWorkspaces,
      eq(customShellWorkspaces.id, directorySaveCollections.workspaceId)
    )
    .leftJoin(
      directorySaveItems,
      and(
        eq(directorySaveItems.collectionId, directorySaveCollections.id),
        eq(directorySaveItems.workspaceId, workspaceId)
      )
    )
    .leftJoin(
      directoryListings,
      and(
        eq(directoryListings.id, directorySaveItems.listingId),
        eq(directoryListings.workspaceId, workspaceId),
        eq(directoryListings.status, "published")
      )
    )
    .where(
      and(
        eq(directorySaveCollections.workspaceId, workspaceId),
        eq(directorySaveCollections.id, collectionId)
      )
    )
    .orderBy(
      asc(customShellUsers.name),
      asc(directorySaveCollections.createdAt),
      desc(directorySaveItems.createdAt)
    )

  const collections = new Map<string, AdminSavedCollection>()
  for (const row of rows) {
    let collection = collections.get(row.collectionId)
    if (!collection) {
      const siteUrl = directorySiteUrl({
        subdomain: row.siteSubdomain,
        customDomain: row.siteCustomDomain || null,
      })
      collection = {
        id: row.collectionId,
        name: row.collectionName,
        isPublic: row.isPublic,
        ownerId: row.ownerId,
        ownerName: row.ownerName,
        ownerEmail: row.ownerEmail,
        siteId: row.siteId,
        siteName: row.siteName,
        siteUrl,
        profileUrl: `${siteUrl}/profile/${row.ownerId}`,
        items: [],
        properties: [],
        people: [],
        places: [],
      }
      collections.set(row.collectionId, collection)
    }
    if (row.listingId && row.title && row.slug && row.savedAt) {
      collection.items.push({
        id: row.listingId,
        title: row.title,
        slug: row.slug,
        url: `${collection.siteUrl}/directory/${row.slug}`,
        featuredImage: row.featuredImage ?? "",
        address: cleanContactLinks(row.contactLinks).address,
        // An admin's look at somebody's list. The hours and the map are on the member's own page.
        openText: "",
        pin: null,
        savedAt: row.savedAt,
      })
    }
  }
  const collection = collections.get(collectionId)
  if (!collection) return null
  const urls = new Map([[collection.id, collection.siteUrl]])
  const [properties, people, places] = await Promise.all([
    savedPropertiesIn(urls, database),
    savedPeopleIn(urls, database),
    savedPlacesIn(urls, database),
  ])
  collection.properties = properties.get(collection.id) ?? []
  collection.people = people.get(collection.id) ?? []
  collection.places = places.get(collection.id) ?? []
  return collection
}

/** Public lists for one account on the visited site, or the same miss as no account. */
export async function publicSavedProfile(
  site: { id: string; name: string; url: string },
  profileId: string,
  database: CustomShellDb = db
): Promise<PublicSavedProfile | null> {
  const rows = await database
    .select({
      collectionId: directorySaveCollections.id,
      collectionName: directorySaveCollections.name,
      listingId: directorySaveItems.listingId,
    })
    .from(directorySaveCollections)
    .leftJoin(
      directorySaveItems,
      and(
        eq(directorySaveItems.collectionId, directorySaveCollections.id),
        eq(directorySaveItems.workspaceId, site.id),
        eq(directorySaveItems.userId, profileId)
      )
    )
    .where(
      and(
        eq(directorySaveCollections.workspaceId, site.id),
        eq(directorySaveCollections.userId, profileId),
        eq(directorySaveCollections.isPublic, true)
      )
    )
    .orderBy(
      asc(directorySaveCollections.createdAt),
      desc(directorySaveItems.createdAt)
    )

  if (rows.length === 0) return null

  const cards = await publicListingCardsByIds(
    site.id,
    rows.flatMap((row) => (row.listingId ? [row.listingId] : [])),
    database
  )
  const cardsById = new Map(cards.map((card) => [card.id, card]))
  const collections = new Map<string, PublicSavedCollection>()

  for (const row of rows) {
    let collection = collections.get(row.collectionId)
    if (!collection) {
      collection = {
        id: row.collectionId,
        name: row.collectionName,
        listings: [],
      }
      collections.set(row.collectionId, collection)
    }
    if (row.listingId) {
      const card = cardsById.get(row.listingId)
      if (card) collection.listings.push(card)
    }
  }

  return {
    site: { name: site.name, url: site.url },
    owner: await namedOwner(site.id, profileId, database),
    collections: [...collections.values()],
  }
}

async function namedOwner(siteId: string, userId: string, database: CustomShellDb) {
  if (!(await memberChoices(siteId, userId, database)).nameOnLists) return null
  const [account] = await database
    .select({ name: customShellUsers.name, photo: customShellUsers.avatarUrl })
    .from(customShellUsers)
    .where(eq(customShellUsers.id, userId))
    .limit(1)
  return account?.name.trim() ? { name: account.name.trim(), photo: account.photo ?? "" } : null
}

/** What an admin sees: the most-saved listings on the site currently selected. */
export async function mostSavedListings(
  workspaceId: string,
  database: CustomShellDb = db
) {
  return database
    .select({
      id: directoryListings.id,
      title: directoryListings.title,
      slug: directoryListings.slug,
      saves: count(directorySaveItems.id),
      people: sql<number>`count(distinct ${directorySaveItems.userId})::int`,
    })
    .from(directorySaveItems)
    .innerJoin(
      directoryListings,
      eq(directoryListings.id, directorySaveItems.listingId)
    )
    .where(eq(directorySaveItems.workspaceId, workspaceId))
    .groupBy(directoryListings.id)
    .orderBy(desc(count(directorySaveItems.id)), asc(directoryListings.title))
    .limit(100)
}

export async function saveImpactForListings(
  workspaceId: string,
  listingIds: string[],
  database: CustomShellDb = db
) {
  if (listingIds.length === 0) return { saves: 0 }
  const [row] = await database
    .select({ saves: count(directorySaveItems.id) })
    .from(directorySaveItems)
    .where(
      and(
        eq(directorySaveItems.workspaceId, workspaceId),
        inArray(directorySaveItems.listingId, listingIds)
      )
    )
  return { saves: row?.saves ?? 0 }
}
