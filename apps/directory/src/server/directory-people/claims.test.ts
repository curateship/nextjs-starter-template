import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { cleanWrittenPageBody } from "@/lib/pages/written-page-body"
import { uuid } from "@/server/auth/security"
import { setPageVisibility } from "@/server/content/pages"
import {
  claimPersonThroughListing,
  createPersonClaim,
  listPersonClaims,
  peopleAtOwnListings,
  personClaimDoor,
  resendPersonClaim,
  reviewPersonClaim,
  verifyPersonClaim,
} from "@/server/directory-people/claims"
import { personTakesMessages, sendPersonMessage, setTakesMessages } from "@/server/directory-people/messages"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { claimableAtOwnListings, ownPersonViews, personPagesOf, placesToPick } from "@/server/directory-people/own-pages"
import { findPerson, listPeople, takePersonOffLists } from "@/server/directory-people/people"
import { findPersonEdit, requestPersonEdit, reviewPersonEdit, withdrawPersonEdit } from "@/server/directory-people/person-edits"
import { readPublicPerson } from "@/server/directory-people/public"
import { directoryPeople } from "@/server/directory-people/schema"
import { savePeopleSettings } from "@/server/directory-people/settings"
import { addPerson, closePeopleWorld, peopleWorld, publishedListing, type PeopleWorld } from "@/server/directory-people/test-people"
import { personBadgeResponse } from "@/server/directory/badge"
import { createCategory } from "@/server/directory/categories"
import { createCustomSection, updateCustomSection } from "@/server/directory/custom-sections"
import { updateListing } from "@/server/directory/listings"
import type { DirectoryEmail } from "@/server/directory/mail"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { siteById } from "@/server/directory/public"
import { directoryClaims } from "@/server/directory/schema"
import { saveDirectoryNeighbourhoodCategory, saveDirectorySettings } from "@/server/directory/settings"
import { customShellMedia } from "@/server/schema"
import { insertUser } from "@/server/test-support"

vi.mock("@/server/media/storage", async (original) => ({
  ...(await original<typeof import("@/server/media/storage")>()),
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
}))

/** Claims, page changes, messages and the badge (task people/01, Parts 49 to 51, 54 and 56). */

let world: PeopleWorld
let ada: Awaited<ReturnType<typeof insertUser>>

beforeEach(async () => {
  world = await peopleWorld()
  ada = await insertUser(world.database, { email: `ada-${uuid()}@ada.test` })
  await peoplePage("everyone")
})
afterAll(closePeopleWorld)

const peoplePage = async (visibility: "everyone" | "members" | "off") => {
  await setPageVisibility(world.alpha, { path: "/people", visibility }, world.database)
  clearPublicDirectoryCache(world.alpha)
}

/** Asks for a page, confirms the email and says yes, the way a visitor and an admin would. */
async function claimed(name = "Ada Lovelace", options: Parameters<typeof addPerson>[2] = {}, user = ada) {
  const person = await addPerson(world, name, options)
  const sent = await createPersonClaim(world.alpha, person.id, user.id, { contactEmail: user.email }, world.database)
  await verifyPersonClaim(sent.token, world.database)
  const { claims } = await listPersonClaims(world.alpha, { status: "pending_review", search: user.email }, world.database)
  await reviewPersonClaim(world.alpha, claims[0]!.id, { decision: "approve", reviewerId: world.admin.id }, world.database)
  return { person, claimId: claims[0]!.id }
}

const ownsListing = (userId: string, listingId: string) =>
  world.database.insert(directoryClaims).values({
    id: uuid(),
    workspaceId: world.alpha,
    listingId,
    userId,
    status: "approved",
    contactEmail: "owner@smile.test",
    claimantName: "Owner",
    createdAt: new Date(),
    updatedAt: new Date(),
  })

const row = async (id: string) => (await world.database.select().from(directoryPeople).where(eq(directoryPeople.id, id)))[0]!

describe("claiming your own page", () => {
  it("waits for the emailed link, then for an admin, and shows as Confirmed after", async () => {
    const { database, alpha, admin } = world
    const person = await addPerson(world, "Ada Lovelace", { website: "https://ada.test" })
    const sent = await createPersonClaim(alpha, person.id, ada.id, { contactEmail: ada.email, proofUrl: "javascript:alert(1)" }, database)
    expect((await peopleNeedingYou(alpha, database)).length).toBe(0)
    expect((await personClaimDoor(alpha, person.id, ada.id, database)).mine).toBe("pending_verification")

    expect(await verifyPersonClaim(sent.token, database)).toMatchObject({ outcome: "verified", personName: "Ada Lovelace" })
    expect(await verifyPersonClaim(sent.token, database)).toEqual({ outcome: "already", waiting: true })
    const [claim] = (await listPersonClaims(alpha, {}, database)).claims
    expect(claim).toMatchObject({ emailDomainMatches: true, proofUrl: "", status: "pending_review" })
    expect(await peopleNeedingYou(alpha, database)).toMatchObject([{ kind: "claim", id: claim!.id }])

    const site = (await siteById(alpha, database))!
    expect((await readPublicPerson(site, person.slug, { directoryOpen: true }, database))?.person.confirmed).toBe(false)
    await reviewPersonClaim(alpha, claim!.id, { decision: "approve", reviewerId: admin.id }, database)
    const page = await readPublicPerson(site, person.slug, { directoryOpen: true }, database)
    expect(page?.person.confirmed).toBe(true)
    // The address is for the admin alone.
    expect(JSON.stringify(page)).not.toContain(ada.email)
  })

  it("stops the older link when a new one is sent, and takes the corrected address", async () => {
    const { database, alpha } = world
    const person = await addPerson(world, "Ada Lovelace")
    const first = await createPersonClaim(alpha, person.id, ada.id, { contactEmail: "typo@ada.test" }, database)
    const again = await resendPersonClaim(alpha, person.id, ada.id, { contactEmail: "right@ada.test" }, database)
    expect(again?.contactEmail).toBe("right@ada.test")
    expect(await verifyPersonClaim(first.token, database)).toEqual({ outcome: "unknown" })
    expect(await verifyPersonClaim(again!.token, database)).toMatchObject({ outcome: "verified" })
  })

  it("gives a page to one person only, even when two claims waited", async () => {
    const { database, alpha, admin } = world
    const person = await addPerson(world, "Ada Lovelace")
    const eve = await insertUser(database)
    for (const user of [ada, eve]) {
      await verifyPersonClaim((await createPersonClaim(alpha, person.id, user.id, { contactEmail: user.email }, database)).token, database)
    }
    const { claims } = await listPersonClaims(alpha, { status: "pending_review" }, database)
    const yes = { decision: "approve" as const, reviewerId: admin.id }
    await reviewPersonClaim(alpha, claims[0]!.id, yes, database)
    await expect(reviewPersonClaim(alpha, claims[1]!.id, yes, database)).rejects.toThrow("Somebody else has already been given this page.")
    await expect(reviewPersonClaim(alpha, claims[0]!.id, yes, database)).rejects.toThrow("already dealt with")
    const late = await insertUser(database)
    await expect(createPersonClaim(alpha, person.id, late.id, { contactEmail: late.email }, database)).rejects.toThrow("already looks after")
    // It says taken, and never who by.
    expect(await personClaimDoor(alpha, person.id, late.id, database)).toEqual({ claimed: true, mine: null, signedIn: true, through: null })
  })

  it("is closed for a draft, somebody who passed away and another site's person", async () => {
    const { database, alpha, beta, admin } = world
    const draft = await addPerson(world, "Dee Draft", { status: "draft" })
    const gone = await addPerson(world, "Pat Past")
    await takePersonOffLists(alpha, gone.id, "passed", admin.id, database)
    const theirs = await addPerson(world, "Bea Beta", { site: beta })
    for (const id of [draft.id, gone.id, theirs.id]) {
      await expect(createPersonClaim(alpha, id, ada.id, { contactEmail: ada.email }, database)).rejects.toThrow("no longer exists")
    }
  })

  it("keeps an admin's answer to their own site", async () => {
    const { database, alpha, beta, admin } = world
    const person = await addPerson(world, "Ada Lovelace")
    await verifyPersonClaim((await createPersonClaim(alpha, person.id, ada.id, { contactEmail: ada.email }, database)).token, database)
    const [claim] = (await listPersonClaims(alpha, {}, database)).claims
    expect((await listPersonClaims(beta, {}, database)).total).toBe(0)
    await expect(reviewPersonClaim(beta, claim!.id, { decision: "approve", reviewerId: admin.id }, database)).rejects.toThrow()
  })
})

describe("this is me, from a listing's owner", () => {
  it("needs no email, names the listing, and still waits for an admin", async () => {
    const { database, alpha, smile, bistro } = world
    const here = await addPerson(world, "Ada Lovelace", { places: [{ listingId: smile.id }] })
    const other = await addPerson(world, "Olu Other", { places: [{ listingId: smile.id }] })
    const elsewhere = await addPerson(world, "Cy Chef", { places: [{ listingId: bistro.id }] })
    await ownsListing(ada.id, smile.id)

    expect((await personClaimDoor(alpha, here.id, ada.id, database)).through).toEqual({ id: smile.id, title: "Bright Smile Dental" })
    // Nobody else is told a listing has an owner.
    expect((await personClaimDoor(alpha, here.id, (await insertUser(database)).id, database)).through).toBeNull()
    expect((await claimableAtOwnListings(ada.id, database)).map((each) => each.name).sort()).toEqual(["Ada Lovelace", "Olu Other"])
    await expect(claimPersonThroughListing(alpha, elsewhere.id, ada, smile.id, database)).rejects.toThrow("You do not look after a listing they work at.")

    await claimPersonThroughListing(alpha, here.id, ada, smile.id, database)
    const [claim] = (await listPersonClaims(alpha, {}, database)).claims
    expect(claim).toMatchObject({ status: "pending_review", contactEmail: "owner@smile.test", provedBy: { id: smile.id, title: "Bright Smile Dental" } })
    // One of the staff is them, not all of them.
    expect((await peopleAtOwnListings(ada.id, database)).map((each) => [each.personId, each.mine])).toEqual([[here.id, "pending_review"]])
    await expect(claimPersonThroughListing(alpha, other.id, { id: uuid(), email: "x@x.test" }, smile.id, database)).rejects.toThrow()
  })

  it("offers nobody while the site takes no claims or its People page is off", async () => {
    const { database, alpha, smile } = world
    await addPerson(world, "Ada Lovelace", { places: [{ listingId: smile.id }] })
    await ownsListing(ada.id, smile.id)
    await peoplePage("off")
    expect(await claimableAtOwnListings(ada.id, database)).toEqual([])
    await peoplePage("members")
    expect(await claimableAtOwnListings(ada.id, database)).toHaveLength(1)
    await saveDirectorySettings(alpha, { claimsEnabled: false }, database)
    expect(await claimableAtOwnListings(ada.id, database)).toEqual([])
  })
})

describe("changing your own page", () => {
  const upload = async (userId: string, file: string) => {
    await world.database.insert(customShellMedia).values({
      workspaceId: world.alpha,
      id: uuid(),
      userId,
      filename: file,
      originalName: file,
      altText: "",
      fileSize: 1,
      mimeType: "image/png",
      fileType: "image",
      storagePath: `${userId}/${file}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    return `https://media.test/${userId}/${file}`
  }

  it("changes nothing until an admin says yes, and holds only what differs", async () => {
    const { database, alpha, admin } = world
    const { person, claimId } = await claimed("Ada Lovelace", { tagline: "Before", phone: "416 555 0100" })
    const body = cleanWrittenPageBody({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello." }] }] })
    const { id } = await requestPersonEdit(ada.id, claimId, { tagline: "After", phone: "416 555 0100", body }, database)
    expect((await row(person.id)).tagline).toBe("Before")
    const [page] = await personPagesOf(ada.id, database)
    expect(Object.keys(page!.pendingChanges!).sort()).toEqual(["body", "tagline"])
    // Compared as text on the card, so the same words have to come back in the same order.
    expect(JSON.stringify(page!.pendingChanges!.body)).toBe(JSON.stringify(body))

    await reviewPersonEdit(alpha, id, { decision: "approve", reviewerId: admin.id }, database)
    expect(await row(person.id)).toMatchObject({ tagline: "After", phone: "416 555 0100" })
    expect((await personPagesOf(ada.id, database))[0]).toMatchObject({ pendingEditId: null, changeRefused: null })
  })

  it("keeps one change waiting, and says why the last one was turned down", async () => {
    const { database, alpha, admin } = world
    const { claimId } = await claimed()
    const first = await requestPersonEdit(ada.id, claimId, { tagline: "One" }, database)
    const second = await requestPersonEdit(ada.id, claimId, { tagline: "Two" }, database)
    const no = { decision: "reject" as const, note: "Too short.", reviewerId: admin.id }
    await expect(reviewPersonEdit(alpha, first.id, no, database)).rejects.toThrow("That change is gone")
    await reviewPersonEdit(alpha, second.id, no, database)
    expect((await personPagesOf(ada.id, database))[0]).toMatchObject({ pendingEditId: null, changeRefused: "Too short." })
    expect(await withdrawPersonEdit(ada.id, second.id, database)).toMatchObject({ withdrawn: false })
  })

  it("takes only the account's own pictures", async () => {
    const { database } = world
    const { claimId } = await claimed("Ada Lovelace", { photo: "https://elsewhere.test/admin.png" })
    const stranger = await insertUser(database)
    await expect(requestPersonEdit(ada.id, claimId, { photo: await upload(stranger.id, "a.png") }, database)).rejects.toThrow("not yours")
    await expect(requestPersonEdit(ada.id, claimId, { gallery: ["https://evil.test/x.png"] }, database)).rejects.toThrow("not yours")
    await requestPersonEdit(ada.id, claimId, { gallery: [await upload(ada.id, "b.png")] }, database)
  })

  it("moves their places on a yes, and keeps one on a hidden listing that they were never shown", async () => {
    const { database, alpha, admin, smile, bistro, betaPlace } = world
    const hidden = await publishedListing(database, alpha, "Closed Kitchen")
    const { person, claimId } = await claimed("Ada Lovelace", { places: [{ listingId: smile.id }, { listingId: hidden.id }] })
    await updateListing(alpha, hidden.id, { status: "draft" }, database)
    const [page] = await personPagesOf(ada.id, database)
    expect(page!.details.places).toEqual([{ listingId: smile.id, name: "", address: "" }])
    expect(JSON.stringify(page)).not.toContain("Closed Kitchen")

    const at = (listingId: string) => ({ listingId, name: "", address: "" })
    const typed = { listingId: null, name: "Pop-up", address: "" }
    for (const id of [betaPlace.id, hidden.id]) {
      await expect(requestPersonEdit(ada.id, claimId, { places: [at(id)] }, database)).rejects.toThrow("not on this site")
    }
    const { id } = await requestPersonEdit(ada.id, claimId, { places: [at(bistro.id), typed] }, database)
    expect((await findPersonEdit(alpha, id, database))!.listings.map((place) => place.name).sort()).toEqual(["Bright Smile Dental", "Harbour Bistro"])
    const names = async () => (await findPerson(alpha, person.id, database))!.places.map((place) => place.name)
    expect(await names()).toEqual(["Bright Smile Dental", "Closed Kitchen"])
    await reviewPersonEdit(alpha, id, { decision: "approve", reviewerId: admin.id }, database)
    expect(await names()).toEqual(["Harbour Bistro", "Pop-up", "Closed Kitchen"])
  })

  it("leaves out a place whose listing went away while the change waited", async () => {
    const { database, alpha, admin, smile, bistro } = world
    const { person, claimId } = await claimed("Ada Lovelace", { places: [{ listingId: smile.id }] })
    const places = [smile.id, bistro.id].map((listingId) => ({ listingId, name: "", address: "" }))
    const { id } = await requestPersonEdit(ada.id, claimId, { places }, database)
    await updateListing(alpha, bistro.id, { status: "draft" }, database)
    expect((await personPagesOf(ada.id, database))[0]!.pendingChanges!.places).toEqual([places[0]])
    await reviewPersonEdit(alpha, id, { decision: "approve", reviewerId: admin.id }, database)
    expect((await findPerson(alpha, person.id, database))!.places.map((place) => place.name)).toEqual(["Bright Smile Dental"])
  })

  it("offers the site's published listings to the page's holder alone", async () => {
    const { database, alpha, bistro } = world
    const { claimId } = await claimed()
    const found = async () => (await placesToPick(ada.id, claimId, "", database)).map((listing) => listing.title)
    expect(await found()).toEqual(["Bright Smile Dental", "Harbour Bistro"])
    await updateListing(alpha, bistro.id, { status: "draft" }, database)
    expect(await found()).toEqual(["Bright Smile Dental"])
    await setPageVisibility(alpha, { path: "/directory", visibility: "off" }, database)
    expect(await found()).toEqual([])
    const eve = await insertUser(database)
    await expect(placesToPick(eve.id, claimId, "", database)).rejects.toThrow("do not look after")
  })

  it("moves areas and the site's own fields, and neither shows nor loses the answers of a role they don't hold", async () => {
    const { database, alpha, admin, chef, dentist } = world
    const area = async (name: string, parentId: string | null) => (await createCategory(alpha, { name, parentId }, database)).id
    const parent = await area("Areas", null)
    const [north, south] = [await area("North", parent), await area("South", parent)]
    await saveDirectoryNeighbourhoodCategory(alpha, parent, database)
    const made = await createCustomSection(alpha, { name: "Practice", kind: "person" }, database)
    const section = await updateCustomSection(
      alpha,
      made.id,
      {
        fields: [
          { id: "f1", key: "", label: "Languages", type: "text", roles: [dentist] },
          { id: "f2", key: "", label: "Kitchen secret", type: "text", roles: [chef] },
          { id: "f3", key: "", label: "Certificate", type: "image" },
        ],
      },
      database
    )
    const [languages, secret, certificate] = section.fields.map((field) => field.key) as [string, string, string]
    const { person, claimId } = await claimed("Ada Lovelace", {
      areaIds: [north],
      customValues: { [section.slug]: { [languages]: "French", [secret]: "Hidden stove" } },
    })
    const [page] = await personPagesOf(ada.id, database)
    expect(JSON.stringify(page)).not.toMatch(/Hidden stove|Kitchen secret/)

    const answers = (values: Record<string, string>) => ({ customValues: { [section.slug]: values } })
    await expect(
      requestPersonEdit(ada.id, claimId, answers({ [certificate]: "https://evil.test/x.png" }), database)
    ).rejects.toThrow("not yours")
    await expect(
      requestPersonEdit(ada.id, claimId, answers({ [languages]: "French", [secret]: "Mine now" }), database)
    ).rejects.toThrow("Nothing has been changed")

    const { id } = await requestPersonEdit(
      ada.id,
      claimId,
      { areaIds: [south, "not-an-area"], ...answers({ [languages]: "French and Dutch", [secret]: "Mine now" }) },
      database
    )
    const asked = (await findPersonEdit(alpha, id, database))!
    expect(Object.keys(asked.changes).sort()).toEqual(["areaIds", "customValues"])
    expect(asked.changes.areaIds).toEqual([south])
    await reviewPersonEdit(alpha, id, { decision: "approve", reviewerId: admin.id }, database)
    const after = (await findPerson(alpha, person.id, database))!
    expect(after.areas.map((area) => area.name)).toEqual(["South"])
    expect(after.customValues[section.slug]).toMatchObject({ [languages]: "French and Dutch", [secret]: "Hidden stove" })
  })

  it("is what the Filter's Looked after by finds", async () => {
    const { database, alpha } = world
    await claimed()
    await addPerson(world, "Grace Hopper")
    const names = async (held: boolean) =>
      (await listPeople(alpha, { tab: "published", claimed: held }, database)).people.map((person) => person.name)
    expect(await names(true)).toEqual(["Ada Lovelace"])
    expect(await names(false)).toEqual(["Grace Hopper"])
  })

  it("changes the other names, shown ones and searched ones", async () => {
    const { database, alpha, admin } = world
    const { claimId, person } = await claimed()
    const otherNames = [{ name: "Ada Byron", shown: true }, { name: "", shown: false }]
    const { id } = await requestPersonEdit(ada.id, claimId, { otherNames }, database)
    await reviewPersonEdit(alpha, id, { decision: "approve", reviewerId: admin.id }, database)
    expect((await findPerson(alpha, person.id, database))?.otherNames).toEqual([{ name: "Ada Byron", shown: true }])
  })

  it("refuses everybody but the one who holds the page", async () => {
    const { database, beta, admin } = world
    const { claimId } = await claimed()
    const { id } = await requestPersonEdit(ada.id, claimId, { tagline: "Mine" }, database)
    const eve = await insertUser(database)
    await expect(requestPersonEdit(eve.id, claimId, { tagline: "Hers" }, database)).rejects.toThrow("do not look after")
    await expect(ownPersonViews(eve.id, claimId, 30, database)).rejects.toThrow("do not look after")
    await expect(setTakesMessages(eve.id, claimId, false, database)).rejects.toThrow("do not look after")
    expect(await withdrawPersonEdit(eve.id, id, database)).toMatchObject({ withdrawn: false })
    await expect(reviewPersonEdit(beta, id, { decision: "approve", reviewerId: admin.id }, database)).rejects.toThrow()
    expect(await withdrawPersonEdit(ada.id, id, database)).toEqual({ withdrawn: true })
  })
})

describe("messaging a person", () => {
  const typed = { name: "Vera Visitor", email: "vera@visitor.test", message: "Are you taking clients?" }

  it("reaches the claimed page's own address, once the site and the person allow it", async () => {
    const { database, alpha } = world
    const { person, claimId } = await claimed()
    const nobody = await addPerson(world, "Una Unclaimed")
    const site = (await siteById(alpha, database))!
    const sent: DirectoryEmail[] = []
    const send = (async (message: DirectoryEmail) => {
      sent.push(message)
      return { delivered: true }
    }) as unknown as NonNullable<Parameters<typeof sendPersonMessage>[3]>["send"]
    const takes = (id: string) => personTakesMessages(alpha, id, database)

    expect(await takes(person.id)).toBe(false)
    await expect(sendPersonMessage(site, person.id, typed, { database, send })).rejects.toThrow()
    await savePeopleSettings(alpha, { messages: true }, database)
    expect([await takes(person.id), await takes(nobody.id)]).toEqual([true, false])
    await sendPersonMessage(site, person.id, typed, { database, send })
    expect(sent[0]).toMatchObject({ to: ada.email })
    expect(JSON.stringify(sent[0]!.lines)).toContain(typed.message)
    // The visitor's copy never repeats their words, and never gives the address away.
    expect(JSON.stringify(sent.slice(1))).not.toContain(typed.message)
    expect(JSON.stringify(sent.slice(1))).not.toContain(ada.email)

    await setTakesMessages(ada.id, claimId, false, database)
    expect(await takes(person.id)).toBe(false)
    await expect(sendPersonMessage(site, person.id, typed, { database, send })).rejects.toThrow()
  })
})

describe("the badge for their website", () => {
  const badge = async (personId: string) => {
    const response = await personBadgeResponse({
      request: new Request(`https://town.test/embed/person/${personId}?theme=dark`),
      site: { id: world.alpha, name: "Alpha" },
      personId,
      requestAddress: "203.0.113.7",
      database: world.database,
      limit: vi.fn(async () => {}),
    })
    return { status: response.status, html: await response.text() }
  }

  it("shows while the switch is on and they are on the lists, and never as a script", async () => {
    const { database, alpha, beta, admin } = world
    const { person } = await claimed("Ada <b>Lovelace", { photo: "https://media.test/ada.png" })
    expect((await badge(person.id)).status).toBe(404)
    await savePeopleSettings(alpha, { badges: true }, database)
    const { status, html } = await badge(person.id)
    expect(status).toBe(200)
    expect(html).toContain(`/people/${person.slug}`)
    expect(html).toContain("&lt;b&gt;")
    expect(html).not.toMatch(/<script|<b>/)
    const plain = await addPerson(world, "Grace Hopper", { nameBefore: "Dr." })
    expect((await badge(plain.id)).html).toContain(">GH</span>")
    expect((await badge((await addPerson(world, "Bea Beta", { site: beta })).id)).status).toBe(404)
    await peoplePage("members")
    expect((await badge(person.id)).status).toBe(404)
    await peoplePage("everyone")
    await takePersonOffLists(alpha, person.id, "moved", admin.id, database)
    expect((await badge(person.id)).status).toBe(404)
  })
})
