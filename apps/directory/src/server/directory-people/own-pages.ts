import { and, asc, eq, inArray } from "drizzle-orm"

import { personName, type PersonStatus } from "@/lib/directory-people/person-fields"
import type { PersonFeaturedState } from "@/lib/directory-people/featured-people"
import { ownerDetailsOf, type OwnerChoices, type PersonOwnerChanges, type PersonOwnerDetails } from "@/lib/directory-people/person-owner"
import { db, type CustomShellDb } from "@/server/db"
import { peopleAccessFor, peopleViewFor } from "@/server/directory-people/access"
import { ownPersonClaim, peopleAtOwnListings, PERSON_CLAIM_ERRORS, type OwnListingPerson } from "@/server/directory-people/claims"
import { personFeaturedState } from "@/server/directory-people/featured-people"
import { readPeople, type PersonPlace } from "@/server/directory-people/people"
import { newestEdits, ownerChoicesFor, placesNamed, readOwnerChanges } from "@/server/directory-people/person-edits"
import { directoryPeople, directoryPersonClaims } from "@/server/directory-people/schema"
import { readPeopleSettings } from "@/server/directory-people/settings"
import { readPersonViews } from "@/server/directory-people/views"
import { directorySettingsFor } from "@/server/directory/settings"
import { directorySiteUrl } from "@/server/directory/site-url"
import { searchListingChoices, type ListingChoice } from "@/server/posts/posts"
import { customShellWorkspaces } from "@/server/schema"

/** "Your page" on the business dashboard (task people/01, Part 49): everything this account's claimed pages show there. */

export type OwnPersonPage = {
  claimId: string
  personId: string
  name: string
  slug: string
  status: PersonStatus
  /** What the page says today, in the boxes they may change. */
  details: PersonOwnerDetails
  /** The site's own fields for their roles, and its neighbourhoods. */
  choices: OwnerChoices
  /** The listings named in the places, today's and the waiting change's. */
  listings: PersonPlace[]
  siteId: string
  siteName: string
  siteUrl: string
  /** Whether visitors can open the page: published or off the lists, on a site whose People page is on. */
  onTheSite: boolean
  pendingEditId: string | null
  /** What a waiting change asks for, so the boxes open with it. */
  pendingChanges: PersonOwnerChanges | null
  /** The admin's note when the newest change was not made, "" with no note. Null otherwise. */
  changeRefused: string | null
  /** Their own switch for messages, or null while the site has messages off (Part 54). */
  takesMessages: boolean | null
  /** Whether the site lets them put its badge on their website (Part 56). */
  badge: boolean
  featured: PersonFeaturedState
}

/** Every page this account looks after, on every site, each with its site named. */
export async function personPagesOf(userId: string, database: CustomShellDb = db): Promise<OwnPersonPage[]> {
  const rows = await database
    .select({
      claimId: directoryPersonClaims.id,
      takesMessages: directoryPersonClaims.takesMessages,
      person: directoryPeople,
      siteName: customShellWorkspaces.name,
      subdomain: customShellWorkspaces.subdomain,
      customDomain: customShellWorkspaces.customDomain,
    })
    .from(directoryPersonClaims)
    .innerJoin(directoryPeople, eq(directoryPeople.id, directoryPersonClaims.personId))
    .innerJoin(customShellWorkspaces, eq(customShellWorkspaces.id, directoryPersonClaims.workspaceId))
    .where(and(eq(directoryPersonClaims.userId, userId), eq(directoryPersonClaims.status, "approved")))
    .orderBy(asc(customShellWorkspaces.name), asc(directoryPeople.lastName), asc(directoryPeople.id))
  if (!rows.length) return []
  const siteIds = [...new Set(rows.map((row) => row.person.workspaceId))]
  const [people, edits, open, settings, featured] = await Promise.all([
    readPeople(inArray(directoryPeople.id, rows.map((row) => row.person.id)), database),
    newestEdits(rows.map((row) => row.claimId), database),
    // They are signed in, so a page kept for members is one they can open.
    Promise.all(siteIds.map(async (id) => [id, Boolean(await peopleAccessFor(id, async () => true, database))] as const)),
    Promise.all(siteIds.map(async (id) => [id, await readPeopleSettings(id, database)] as const)),
    Promise.all(rows.map((row) => personFeaturedState(row.person.workspaceId, row.person.id, database))),
  ])
  const isOpen = new Map(open)
  const settingsOf = new Map(settings)
  const wholePerson = new Map(people.map((person) => [person.id, person]))
  const pages = rows.map(async ({ claimId, takesMessages, person: { id }, siteName, subdomain, customDomain }, index) => {
    const person = wholePerson.get(id)
    // Deleted between the two reads.
    if (!person) return []
    const choices = await ownerChoicesFor(person, database)
    const details = ownerDetailsOf(person, choices)
    const edit = edits.get(claimId)
    const waiting = edit?.status === "pending"
    const pendingChanges = waiting ? readOwnerChanges(edit.changes, choices) : null
    const listings = await placesNamed(person.workspaceId, [...details.places, ...(pendingChanges?.places ?? [])], database)
    // One deleted or unpublished since has no row to take off, so it can't stay in the boxes.
    if (pendingChanges?.places) {
      pendingChanges.places = pendingChanges.places.filter(
        (place) => !place.listingId || listings.some((listing) => listing.listingId === place.listingId)
      )
    }
    const page: OwnPersonPage = {
      claimId,
      personId: person.id,
      name: personName(person),
      slug: person.slug,
      status: person.status,
      details,
      choices,
      listings,
      siteId: person.workspaceId,
      siteName,
      siteUrl: directorySiteUrl({ subdomain, customDomain: customDomain || null }),
      onTheSite: person.status !== "draft" && Boolean(isOpen.get(person.workspaceId)),
      pendingEditId: waiting ? edit.id : null,
      pendingChanges,
      changeRefused: edit?.status === "rejected" ? edit.reviewNote : null,
      takesMessages: settingsOf.get(person.workspaceId)?.messages ? takesMessages : null,
      badge: Boolean(settingsOf.get(person.workspaceId)?.badges),
      featured: featured[index]!,
    }
    return [page]
  })
  return (await Promise.all(pages)).flat()
}

/** Who on this account's own listings it can say "This is me" about, on the sites that take claims and show people. */
export async function claimableAtOwnListings(userId: string, database: CustomShellDb = db): Promise<OwnListingPerson[]> {
  const people = await peopleAtOwnListings(userId, database)
  const siteIds = [...new Set(people.map((person) => person.siteId))]
  const open = await Promise.all(
    siteIds.map(async (id) => {
      const [access, settings] = await Promise.all([peopleAccessFor(id, async () => true, database), directorySettingsFor(id, database)])
      return access && settings.claimsEnabled ? [id] : []
    })
  )
  const takes = new Set(open.flat())
  return people.filter((person) => takes.has(person.siteId))
}

/** The views of one page of theirs, day by day. */
export async function ownPersonViews(userId: string, claimId: string, days: 7 | 30 | 365, database: CustomShellDb = db) {
  const own = await ownPersonClaim(userId, claimId, database)
  if (!own) throw new Error(PERSON_CLAIM_ERRORS.notYours)
  return readPersonViews(own.claim.workspaceId, own.person.slug, days, database)
}

/** The published listings they can add as a place. None while the Directory page is off. */
export async function placesToPick(userId: string, claimId: string, search: string, database: CustomShellDb = db): Promise<ListingChoice[]> {
  const own = await ownPersonClaim(userId, claimId, database)
  if (!own) throw new Error(PERSON_CLAIM_ERRORS.notYours)
  const view = await peopleViewFor(own.claim.workspaceId, async () => true, database)
  return view?.directoryOpen ? searchListingChoices(own.claim.workspaceId, search, database, "published") : []
}
