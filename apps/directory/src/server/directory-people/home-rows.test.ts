import { afterAll, beforeEach, describe, expect, it } from "vitest"

import { startOfWords } from "@/lib/directory-people/person-card"
import { setPageVisibility } from "@/server/content/pages"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { mondayOf, readPeopleRow, readRolesRow, readSpotlightRow, spotlightOfWeek } from "@/server/directory-people/home-rows"
import { takePersonOffLists } from "@/server/directory-people/people"
import { addPerson, closePeopleWorld, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { customShellTrafficDailyFacts } from "@/server/schema"
import { trafficDay } from "@/server/traffic"

let world: PeopleWorld
const show = (visibility: "everyone" | "members" | "off") =>
  setPageVisibility(world.alpha, { path: "/people", visibility }, world.database)
beforeEach(async () => {
  world = await peopleWorld()
  await show("everyone")
})
afterAll(closePeopleWorld)

const out = async () => false
const PHOTO = "/api/v1/media/photo.webp"
const words = (text: string) => ({ type: "doc" as const, content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }] })
const ready = (name: string, more: Parameters<typeof addPerson>[2] = {}) =>
  addPerson(world, name, { photo: PHOTO, body: words(`${name} cooks.`), ...more })
const viewed = (slug: string, views: number) =>
  world.database
    .insert(customShellTrafficDailyFacts)
    .values({ workspaceId: world.alpha, day: trafficDay(new Date()), dimension: "path", key: `/people/${slug}`, views })

describe("the People row", () => {
  const names = async (settings: Record<string, unknown>) =>
    (await readPeopleRow(world.alpha, settings, world.database, out))?.people.map((person) => person.name)

  it("orders one role or every role, and leaves drafts and other sites out", async () => {
    const zed = await addPerson(world, "Mo Zed", { at: new Date("2026-12-01T12:00:00Z") })
    await addPerson(world, "Ann Baker", { roleIds: [world.chef], at: new Date("2026-12-20T12:00:00Z") })
    await addPerson(world, "Dee Draft", { status: "draft" })
    await addPerson(world, "Bea Beta", { site: world.beta })
    await viewed(zed.slug, 9)
    expect(await names({})).toEqual(["Ann Baker", "Mo Zed"])
    expect(await names({ order: "most-viewed" })).toEqual(["Mo Zed", "Ann Baker"])
    expect(await names({ order: "name", count: 1 })).toEqual(["Ann Baker"])
    expect(await names({ roleId: world.dentist })).toEqual(["Mo Zed"])
    expect((await readPeopleRow(world.alpha, { roleId: world.dentist }, world.database, out))?.action).toEqual({
      label: "Browse dentists",
      href: "/people/role/dentists",
    })
  })

  it("is off with nobody in the role, a deleted role, or a People page closed to the visitor", async () => {
    await addPerson(world, "Mo Zed")
    expect(await names({ roleId: world.chef })).toBeUndefined()
    expect(await names({ roleId: "deleted" })).toBeUndefined()
    for (const visibility of ["members", "off"] as const) {
      await show(visibility)
      expect(await names({})).toBeUndefined()
      expect(await readRolesRow(world.alpha, world.database, out)).toBeNull()
      expect(await readSpotlightRow(world.alpha, {}, world.database, new Date(), out)).toBeNull()
    }
  })
})

describe("the Spotlight", () => {
  it("starts its weeks on Monday", () => {
    expect(["2026-12-28", "2026-12-29", "2027-01-03", "2027-01-04"].map(mondayOf)).toEqual([
      "2026-12-28",
      "2026-12-28",
      "2026-12-28",
      "2027-01-04",
    ])
  })

  it("keeps the week's person when somebody new arrives, and gives everybody a turn first", async () => {
    await ready("One Person")
    await ready("Two Person")
    await addPerson(world, "No Photo", { body: words("Hello.") })
    await addPerson(world, "No Words", { photo: PHOTO })
    const week = (monday: string) => spotlightOfWeek(world.alpha, monday, world.database)
    const first = await week("2026-12-28")
    const third = await ready("Three Person")
    expect(await week("2026-12-28")).toBe(first)
    const second = await week("2027-01-04")
    const last = await week("2027-01-11")
    expect(new Set([first, second, last]).size).toBe(3)
    expect([second, last]).toContain(third.id)
    // Round again, longest ago first, so never the same person twice running.
    expect(await week("2027-01-18")).toBe(first)
  })

  it("hands the week on when its person leaves the lists, and shows the only one there is", async () => {
    const only = await ready("One Person")
    const week = () => spotlightOfWeek(world.alpha, "2026-12-28", world.database)
    expect(await week()).toBe(only.id)
    const next = await ready("Two Person")
    await takePersonOffLists(world.alpha, only.id, "moved", world.admin.id, world.database)
    expect(await week()).toBe(next.id)
    expect(await spotlightOfWeek(world.beta, "2026-12-28", world.database)).toBeNull()
  })

  it("turns at midnight on the site's own clock", async () => {
    await ready("One Person")
    await ready("Two Person")
    const at = async (when: string) => {
      resetPublicDirectoryCacheForTests()
      return (await readSpotlightRow(world.alpha, {}, world.database, new Date(when), out))?.person.name
    }
    // Sunday evening in Toronto is Monday already in UTC.
    const before = await at("2027-01-04T02:00:00Z")
    expect(await at("2027-01-02T17:00:00Z")).toBe(before)
    expect(await at("2027-01-04T06:00:00Z")).not.toBe(before)
  })

  it("shows his pick with nothing but a name, and goes back to the week's own once they leave", async () => {
    const pick = await addPerson(world, "No Photo")
    await ready("One Person")
    const read = () => readSpotlightRow(world.alpha, { personId: pick.id }, world.database, new Date(), out)
    expect(await read()).toMatchObject({ person: { name: "No Photo" }, words: "" })
    await takePersonOffLists(world.alpha, pick.id, "moved", world.admin.id, world.database)
    expect(await read()).toMatchObject({ person: { name: "One Person" }, words: "One Person cooks." })
  })

  it("cuts a long write-up between two words", () => {
    expect(startOfWords("Anna fixes teeth, and more", 18)).toBe("Anna fixes teeth…")
    expect(startOfWords("  Short  one ", 18)).toBe("Short one")
  })
})

describe("role cards", () => {
  it("count the published, skip an empty role, and take the most viewed person's photo", async () => {
    await addPerson(world, "Mo Zed", { photo: "/api/v1/media/mo.webp" })
    const ann = await addPerson(world, "Ann Baker", { photo: "/api/v1/media/ann.webp", photoFocus: { x: 10, y: 30 } })
    const most = await addPerson(world, "Most Viewed")
    await addPerson(world, "Dee Draft", { status: "draft", roleIds: [world.chef], photo: PHOTO })
    await viewed(ann.slug, 5)
    await viewed(most.slug, 50)
    expect((await readRolesRow(world.alpha, world.database, out))?.roles).toEqual([
      expect.objectContaining({
        pluralName: "Dentists",
        people: 3,
        photo: "/api/v1/media/ann.webp",
        photoFocus: { x: 10, y: 30 },
      }),
    ])
  })
})
