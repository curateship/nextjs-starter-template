import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { setPageVisibility } from "@/server/content/pages"
import { readDirectoryFeed } from "@/server/directory/feed"
import { directorySearchResults, readDirectorySuggestions, readPublicBrowse, siteById, type VisitorSite } from "@/server/directory/public"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { publicPeopleView } from "@/server/directory-people/access"
import { takePersonOffLists, updatePerson } from "@/server/directory-people/people"
import { previewPerson, readPeoplePage, readPublicPerson } from "@/server/directory-people/public"
import {
  namesAtListing,
  newestPeopleForFeed,
  peopleAtListing,
  peopleInCategory,
  peopleRoleSitemapEntries,
  peopleSearchResults,
  peopleSitemapFile,
  readPeopleSuggestions,
} from "@/server/directory-people/public-lists"
import { directoryPeople } from "@/server/directory-people/schema"
import { personShareImageResponse } from "@/server/directory-people/share-image"
import { searchLinkTargets } from "@/server/posts/own-links"
import { addPerson, AT, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { withPeopleOnCards } from "@/server/directory-people/works-here"

let world: PeopleWorld
let alpha: VisitorSite
let beta: VisitorSite
const open = { directoryOpen: true }

beforeEach(async () => {
  world = await peopleWorld()
  await setPeoplePage("everyone")
  alpha = (await siteById(world.alpha, world.database))!
  beta = (await siteById(world.beta, world.database))!
})
afterAll(closePeopleWorld)

async function setPeoplePage(visibility: "everyone" | "members" | "off") {
  await setPageVisibility(world.alpha, { path: "/people", visibility }, world.database)
  clearPublicDirectoryCache(world.alpha)
}

/** Everything a visitor nobody can sign in could be sent about people, as one piece of text. */
async function everythingPublic(site: VisitorSite, words: string) {
  const { database } = world
  const view = await publicPeopleView(site.id, database)
  const page = view ? await readPeoplePage(site, {}, view, null, database, AT) : null
  return JSON.stringify([
    page,
    view ? await readPeoplePage(site, { q: words }, view, null, database, AT) : null,
    await peopleSearchResults(site.id, words, 10, database),
    await directorySearchResults(site.id, words, 10, database),
    await newestPeopleForFeed(site.id, 10, database),
    await readDirectoryFeed(site.id, database),
    await peopleSitemapFile(site.id, 0, database),
    await peopleRoleSitemapEntries(site.id, database),
    view ? await readPeopleSuggestions(site.id, words, 5, database) : null,
    view ? await peopleAtListing(site.id, world.smile.id, view, database, AT) : null,
  ])
}

const at = (id: string) => [{ listingId: id }]

describe("who a visitor can find", () => {
  it("shows somebody published everywhere, and only on their own site", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id) })
    expect((await everythingPublic(alpha, "anna")).match(/anna-lee/g)!.length).toBeGreaterThan(6)
    expect(await everythingPublic(beta, "anna")).not.toContain("anna-lee")
    expect(await readPublicPerson(beta, "anna-lee", open, world.database, AT)).toBeNull()
  })

  it("never shows a draft, by any road", async () => {
    const draft = await addPerson(world, "Dana Draft", { status: "draft", places: at(world.smile.id) })
    expect(await everythingPublic(alpha, "dana")).not.toMatch(/dana/i)
    expect(await readPublicPerson(alpha, "dana-draft", open, world.database, AT)).toBeNull()
    // An admin's preview is the one way to see it.
    expect((await previewPerson(alpha, draft.id, world.database, AT))?.person.name).toBe("Dana Draft")
    expect(await previewPerson(beta, draft.id, world.database, AT)).toBeNull()
  })

  it("never sends the private email", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id), privateEmail: "anna.private@example.com" })
    const person = await readPublicPerson(alpha, "anna-lee", open, world.database, AT)
    expect(person?.person.name).toBe("Anna Lee")
    expect(JSON.stringify(person) + (await everythingPublic(alpha, "anna"))).not.toContain("anna.private")
  })

  it("answers nothing at all while the People page is off, or kept for members", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id) })
    for (const visibility of ["off", "members"] as const) {
      await setPeoplePage(visibility)
      expect(await everythingPublic(alpha, "anna"), visibility).not.toMatch(/anna/i)
    }
  })
})

describe("somebody off the lists", () => {
  it("keeps a page that says why, with no phone, main button or hours", async () => {
    const { id } = await addPerson(world, "Harold Finch", { places: at(world.smile.id), phone: "416-555-0100", mainButton: "call" })
    expect((await readPublicPerson(alpha, "harold-finch", open, world.database, AT))?.person).toMatchObject({
      phone: "416-555-0100",
      mainButton: { kind: "call" },
      left: null,
    })
    await takePersonOffLists(world.alpha, id, "retired", world.admin.id, world.database)
    const { person } = (await readPublicPerson(alpha, "harold-finch", open, world.database, AT))!
    expect(person).toMatchObject({ phone: "", phoneHref: "", mainButton: null, left: { reason: "retired", words: "Retired" } })
    expect(person.places.every((place) => place.hours === null)).toBe(true)
    expect(JSON.stringify(person)).not.toContain("555-0100")
  })

  it("leaves every list and keeps its place in the sitemap", async () => {
    const { id } = await addPerson(world, "Harold Finch", { places: at(world.smile.id) })
    await takePersonOffLists(world.alpha, id, "passed", world.admin.id, world.database)
    const { database } = world
    expect((await readPeoplePage(alpha, {}, open, null, database, AT))?.total).toBe(0)
    expect(await peopleSearchResults(world.alpha, "harold", 5, database)).toEqual([])
    expect(await readPeopleSuggestions(world.alpha, "harold", 5, database)).toEqual([])
    expect((await peopleAtListing(world.alpha, world.smile.id, open, database, AT)).total).toBe(0)
    expect(await newestPeopleForFeed(world.alpha, 5, database)).toEqual([])
    expect(await peopleSitemapFile(world.alpha, 0, database)).toMatchObject([{ path: "/people/harold-finch" }])
  })
})

describe("the People page", () => {
  it("groups people by main role, and one list once anything is searched", async () => {
    await addPerson(world, "Anna Lee", { roleIds: [world.dentist, world.chef] })
    await addPerson(world, "Sam Cho", { roleIds: [world.chef] })
    const { database } = world
    const page = (await readPeoplePage(alpha, {}, open, null, database, AT))!
    expect(page.groups?.map((group) => [group.role?.name, group.people.map((each) => each.name), group.total])).toEqual([
      ["Dentist", ["Anna Lee"], 1],
      // Anna is a chef too: under her main role here, and on the chefs' own page.
      ["Chef", ["Sam Cho"], 2],
    ])
    const chefs = (await readPeoplePage(alpha, {}, open, "chefs", database, AT))!
    expect(chefs.people.map((each) => each.name)).toEqual(["Sam Cho", "Anna Lee"])
    const found = (await readPeoplePage(alpha, { q: "chef" }, open, null, database, AT))!
    expect(found.groups).toBeNull()
    expect(found.total).toBe(2)
    expect(await readPeoplePage(alpha, {}, open, "no-such-role", database, AT)).toBeNull()
  })

  it("narrows to one listing's people", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id) })
    await addPerson(world, "Sam Cho", { places: at(world.bistro.id) })
    const page = (await readPeoplePage(alpha, { at: world.smile.slug }, open, null, world.database, AT))!
    expect(page.people.map((each) => each.name)).toEqual(["Anna Lee"])
    expect(page.listing?.name).toBe("Bright Smile Dental")
    // With the Directory page closed, no listing is named and none can be asked about.
    const closed = (await readPeoplePage(alpha, { at: world.smile.slug }, { directoryOpen: false }, null, world.database, AT))!
    expect(closed.listing).toBeNull()
    expect(JSON.stringify(closed)).not.toContain("Bright Smile")
  })

  it("lists a role's page with search engines from three people", async () => {
    await addPerson(world, "Anna Lee")
    await addPerson(world, "Sam Cho")
    expect(await peopleRoleSitemapEntries(world.alpha, world.database)).toEqual([])
    await addPerson(world, "Mo Park")
    expect(await peopleRoleSitemapEntries(world.alpha, world.database)).toMatchObject([{ path: "/people/role/dentists" }])
  })
})

describe("people around the directory", () => {
  it("finds a place by who works there, after one whose own words match", async () => {
    const { database } = world
    await addPerson(world, "Harbour Jones", { nameBefore: "Dr.", places: at(world.smile.id) })
    const options = { search: "harbour", page: 1 }
    const titles = async (people: boolean) =>
      (await readPublicBrowse(alpha, { ...options, people }, database)).listings.map((each) => each.title)
    expect(await titles(false)).toEqual(["Harbour Bistro"])
    expect(await titles(true)).toEqual(["Harbour Bistro", "Bright Smile Dental"])
    expect(await directorySearchResults(world.alpha, "harbour", 5, database)).toMatchObject([
      { title: "Harbour Bistro" },
      { title: "Bright Smile Dental", snippet: "Dr. Harbour Jones works here" },
    ])
    const suggested = async (people: boolean) => (await readDirectorySuggestions(world.alpha, "harbour", database, people)).listings
    expect(await suggested(false)).toHaveLength(1)
    expect(await suggested(true)).toMatchObject([{ title: "Harbour Bistro" }, { worksHere: "Dr. Harbour Jones works here" }])
  })

  it("puts up to three faces on a card, counting everybody else there", async () => {
    const { database } = world
    const smile = { places: at(world.smile.id) }
    for (const name of ["Ann Able", "Ben Best", "Cy Cole", "Di Dean"]) await addPerson(world, name, { ...smile, photo: `/media/${name[0]}.jpg` })
    await addPerson(world, "Abe Aarons", smile)
    await addPerson(world, "Zed Draft", { ...smile, status: "draft", photo: "/media/z.jpg" })
    const cards = [{ id: world.smile.id }, { id: world.bistro.id }]
    const [first, second] = await withPeopleOnCards(world.alpha, cards, { open: true, faces: true }, database)
    expect(first!.faces!.map((face) => face.firstName)).toEqual(["Ann", "Ben", "Cy"])
    expect(first!.morePeople).toBe(2)
    expect(second).toEqual({ id: world.bistro.id })
    expect(await withPeopleOnCards(world.alpha, cards, { open: false, faces: true }, database)).toEqual(cards)
    expect(await withPeopleOnCards(world.beta, cards, { open: true, faces: true }, database)).toEqual(cards)
  })

  it("gives a write-up only the names of listed people at that place", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id), otherNames: [{ name: "Annie Leigh", shown: false }] })
    await addPerson(world, "Dana Draft", { places: at(world.smile.id), status: "draft" })
    await addPerson(world, "Sam Cho", { places: at(world.bistro.id) })
    expect(await namesAtListing(world.alpha, world.smile.id, world.database)).toEqual([
      { path: "/people/anna-lee", names: ["Anna Lee", "Annie Leigh"] },
    ])
  })

  it("shows nobody on a category nobody is in", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id) })
    expect(await peopleInCategory(world.alpha, "no-such-category", open, world.database, AT)).toMatchObject({ people: [], total: 0 })
  })
})

describe("the link box in a post", () => {
  it("finds somebody by a name their title doesn't hold, and nobody while the People page is closed", async () => {
    await addPerson(world, "Samantha Reid", { otherNames: [{ name: "Sam the Baker", shown: false }] })
    const found = () => searchLinkTargets(world.alpha, "baker", world.database)
    expect(await found()).toEqual([{ type: "Dentist", title: "Samantha Reid", path: "/people/samantha-reid" }])
    await setPeoplePage("off")
    expect(await found()).toEqual([])
  })
})

describe("the share picture", () => {
  const ask = async (slug: string, readPhoto = async () => null as Uint8Array | null) =>
    personShareImageResponse({
      request: new Request(`https://alpha.test/people/share-image/${slug}`),
      site: alpha,
      slug,
      requestAddress: "203.0.113.9",
      database: world.database,
      limit: async () => {},
      readPhoto,
    })
  /** A picture asked for by an older address is sent on to the current one. */
  const drawn = async (slug: string) => {
    const first = await ask(slug)
    return first.status === 200 ? first.text() : `${first.status}`
  }

  it("is drawn for listed people only, and not while the page is closed", async () => {
    await addPerson(world, "Anna Lee", { places: at(world.smile.id) })
    await addPerson(world, "Dana Draft", { status: "draft" })
    const version = (await readPublicPerson(alpha, "anna-lee", open, world.database, AT))!.shareImageVersion
    const answer = await personShareImageResponse({
      request: new Request(`https://alpha.test/people/share-image/anna-lee?v=${version}`),
      site: alpha,
      slug: "anna-lee",
      requestAddress: "203.0.113.9",
      database: world.database,
      limit: async () => {},
    })
    expect(answer.status).toBe(200)
    const svg = await answer.text()
    expect(svg).toContain("Anna Lee")
    expect(svg).toContain("Bright Smile Dental")
    expect(svg).toContain(">AL<")
    expect(await drawn("dana-draft")).toBe("404")
    await setPeoplePage("members")
    expect(await drawn("anna-lee")).toBe("404")
  })
})

it("forgets the public pages when a person changes", async () => {
  const { id } = await addPerson(world, "Anna Lee")
  expect((await readPeoplePage(alpha, { q: "lee" }, open, null, world.database, AT))?.total).toBe(1)
  await updatePerson(world.alpha, id, { lastName: "Cho" }, world.database)
  expect((await readPeoplePage(alpha, { q: "lee" }, open, null, world.database, AT))?.total).toBe(0)
  const [row] = await world.database.select().from(directoryPeople).where(eq(directoryPeople.id, id))
  expect(row?.lastName).toBe("Cho")
})
