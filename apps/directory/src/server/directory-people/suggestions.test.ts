import { eq } from "drizzle-orm"
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { setPageVisibility } from "@/server/content/pages"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { personPagesOf } from "@/server/directory-people/own-pages"
import { directoryPeople, directoryPersonSuggestions } from "@/server/directory-people/schema"
import {
  createPersonSuggestion,
  deletePersonSuggestion,
  findPersonSuggestion,
  resendPersonSuggestion,
  reviewPersonSuggestion,
  sweepUnconfirmedSuggestions,
  takeOverPages,
  verifyPersonSuggestion,
  type PersonSuggestionInput,
} from "@/server/directory-people/suggestions"
import { addPerson, closePeopleWorld, DAY_MS, peopleWorld, type PeopleWorld } from "@/server/directory-people/test-people"
import { customShellUsers } from "@/server/schema"
import { insertUser } from "@/server/test-support"

const stored = vi.hoisted(() => ({ deleted: [] as string[] }))
vi.mock("@/server/media/storage", async (original) => ({
  ...(await original<typeof import("@/server/media/storage")>()),
  getPublicMediaUrl: async (path: string) => `https://media.test/${path}`,
  deleteFromR2: async (path: string) => void stored.deleted.push(path),
  describeR2Object: async () => ({ size: 8, contentType: "image/png" }),
}))

/** Suggest a person (task people/01, Part 52). */

let world: PeopleWorld
beforeEach(async () => {
  world = await peopleWorld()
  stored.deleted = []
})
afterAll(closePeopleWorld)

const PNG = { name: "me.png", type: "image/png", bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }
const store = vi.fn(async (_photos: unknown, folder?: string) => [
  { path: `${folder}/${uuid()}.png`, url: "", name: "me.png", type: "image/png", size: 8 },
]) as unknown as Parameters<typeof createPersonSuggestion>[3]

const send = (typed: Partial<PersonSuggestionInput> = {}) =>
  createPersonSuggestion(
    world.alpha,
    {
      firstName: "Nia",
      lastName: "Newcomer",
      roleId: world.dentist,
      listingSlug: "",
      placeName: "",
      placeAddress: "",
      website: "",
      tagline: "",
      contactEmail: "nia@newcomer.test",
      thisIsMe: false,
      phone: "",
      photo: null,
      ...typed,
    },
    world.database,
    store
  )

async function confirmed(typed: Partial<PersonSuggestionInput> = {}) {
  const sent = await send(typed)
  if (sent.outcome !== "sent") throw new Error(sent.outcome)
  await verifyPersonSuggestion(sent.token, world.database)
  return sent.id
}

const answer = (id: string, decision: "approve" | "reject" = "approve") =>
  reviewPersonSuggestion(world.alpha, id, { decision, reviewerId: world.admin.id }, world.database)

describe("sending one in", () => {
  it("reaches an admin only once the email is confirmed, on its own site", async () => {
    const { database, alpha, beta, smile } = world
    const sent = await send({ listingSlug: smile.slug, website: "javascript:alert(1)", tagline: "  Kind   hands " })
    if (sent.outcome !== "sent") throw new Error(sent.outcome)
    expect(await findPersonSuggestion(alpha, sent.id, database)).toBeNull()
    expect(await peopleNeedingYou(alpha, database)).toEqual([])
    expect(await verifyPersonSuggestion(sent.token, database)).toMatchObject({ outcome: "verified", siteId: alpha })
    expect(await findPersonSuggestion(alpha, sent.id, database)).toMatchObject({
      name: "Nia Newcomer",
      place: { listingId: smile.id, name: "Bright Smile Dental" },
      website: "",
      tagline: "Kind hands",
    })
    expect(await peopleNeedingYou(alpha, database)).toMatchObject([{ kind: "suggestion", id: sent.id }])
    expect(await findPersonSuggestion(beta, sent.id, database)).toBeNull()
  })

  it("keeps a double click to one, and a new link stops the old one", async () => {
    const { database, alpha } = world
    const first = await send()
    expect(await send()).toMatchObject({ outcome: "merged" })
    const again = await resendPersonSuggestion(alpha, { email: "NIA@newcomer.test", name: "Nia Newcomer" }, database)
    expect(await verifyPersonSuggestion((first as { token: string }).token, database)).toEqual({ outcome: "unknown" })
    expect(await verifyPersonSuggestion(again!.token, database)).toMatchObject({ outcome: "verified" })
    expect(await resendPersonSuggestion(alpha, { email: "nobody@x.test", name: "Nia Newcomer" }, database)).toBeNull()
  })

  it("refuses another site's role and listing, and a photo that isn't one", async () => {
    const { betaDentist, betaPlace } = world
    await expect(send({ roleId: betaDentist })).rejects.toThrow("Pick what they do.")
    await expect(send({ listingSlug: betaPlace.slug })).rejects.toThrow("not on this site any more")
    await expect(send({ thisIsMe: true, photo: { ...PNG, bytes: new Uint8Array([1, 2, 3, 4]) } })).rejects.toThrow("not the picture")
  })

  it("keeps a phone and a photo only from the person themselves", async () => {
    const { database, alpha } = world
    const about = await confirmed({ phone: "416 555 0100", photo: PNG })
    expect(await findPersonSuggestion(alpha, about, database)).toMatchObject({ phone: "", photoUrl: "" })
    const me = await confirmed({ contactEmail: "me@newcomer.test", thisIsMe: true, phone: "416 555 0100", photo: PNG })
    expect(await findPersonSuggestion(alpha, me, database)).toMatchObject({ phone: "416 555 0100" })
    expect((await findPersonSuggestion(alpha, me, database))?.photoUrl).toContain("https://media.test/people-suggestions/")
  })

  it("forgets what nobody confirmed, with its photo", async () => {
    const { database, alpha } = world
    await send({ thisIsMe: true, photo: PNG })
    const kept = await confirmed({ contactEmail: "kept@newcomer.test" })
    await sweepUnconfirmedSuggestions(database)
    expect(stored.deleted).toEqual([])
    await sweepUnconfirmedSuggestions(database, new Date(Date.now() + 30 * DAY_MS))
    expect(stored.deleted).toHaveLength(1)
    const left = await database.select().from(directoryPersonSuggestions).where(eq(directoryPersonSuggestions.workspaceId, alpha))
    expect(left.map((row) => row.id)).toEqual([kept])
  })
})

describe("answering one", () => {
  it("opens a draft for somebody else's, and publishes “This is me”", async () => {
    const { database, smile } = world
    const about = await answer(await confirmed({ listingSlug: smile.slug }))
    expect(about.person?.published).toBe(false)
    const mine = await answer(await confirmed({ contactEmail: "me@newcomer.test", thisIsMe: true, photo: PNG }))
    expect(mine.person?.published).toBe(true)
    const [row] = await database.select().from(directoryPeople).where(eq(directoryPeople.id, mine.person!.id))
    expect(row).toMatchObject({ status: "published" })
    expect(row!.photo).toContain("https://media.test/people-suggestions/")
    // The photo is the site's now, so nothing deletes it.
    expect(stored.deleted).toEqual([])
  })

  it("is answered once, and a no deletes the photo", async () => {
    const { alpha, beta, database, admin } = world
    const id = await confirmed({ thisIsMe: true, photo: PNG })
    await expect(reviewPersonSuggestion(beta, id, { decision: "approve", reviewerId: admin.id }, database)).rejects.toThrow("gone")
    expect((await answer(id, "reject")).person).toBeNull()
    expect(stored.deleted).toHaveLength(1)
    await expect(answer(id)).rejects.toThrow("already dealt with")
    await expect(deletePersonSuggestion(alpha, id, database)).rejects.toThrow("already dealt with")
  })
})

describe("turning one down because the person is here already", () => {
  const point = (id: string, alreadyHereId: string) =>
    reviewPersonSuggestion(world.alpha, id, { decision: "reject", alreadyHereId, note: "Thanks.", reviewerId: world.admin.id }, world.database)

  it("sends them to the page, and to claim it only when they said it is them", async () => {
    const { alpha, database, betaDentist, beta } = world
    const here = await addPerson(world, "Nia Newcomer")
    const id = await confirmed()
    const elsewhere = await addPerson(world, "Nia Newcomer", { site: beta, roleIds: [betaDentist] })
    const draft = await addPerson(world, "Nia Newcomer", { status: "draft" })
    await setPageVisibility(alpha, { path: "/people", visibility: "everyone" }, database)
    for (const other of [elsewhere.id, draft.id]) await expect(point(id, other)).rejects.toThrow("not on the site any more")

    const other = await point(id, here.id)
    expect(other.person).toBeNull()
    expect(other.note).toBe("It looks like Nia Newcomer, who is already on Alpha.\n\nThanks.")
    expect(other.pointTo).toMatchObject({ label: "See Nia Newcomer", url: expect.stringMatching(/\/people\/nia-newcomer$/) })
    expect((await findPersonSuggestion(alpha, id, database))?.reviewNote).toBe(other.note)

    const self = await confirmed({ thisIsMe: true, contactEmail: "nia2@newcomer.test" })
    expect((await point(self, here.id)).pointTo?.url).toMatch(/\/people\/nia-newcomer\?claim=start$/)
  })

  it("points nowhere while the link would not open", async () => {
    const here = await addPerson(world, "Nia Newcomer")
    const id = await confirmed()
    await setPageVisibility(world.alpha, { path: "/people", visibility: "members" }, world.database)
    await expect(point(id, here.id)).rejects.toThrow("not open to everyone")
  })
})

describe("handing the page over", () => {
  it("goes to the account with that same confirmed address, once", async () => {
    const { database } = world
    await answer(await confirmed({ contactEmail: "handover@newcomer.test", thisIsMe: true }))
    await answer(await confirmed({ contactEmail: "teller@newcomer.test" }))
    const unproved = await insertUser(database, { email: `Handover@Newcomer.test`, emailVerifiedAt: null })
    expect(await takeOverPages(unproved.id, database)).toBe(0)
    const stranger = await insertUser(database, { email: "teller@newcomer.test" })
    // They only told the site about somebody, so nothing is theirs.
    expect(await takeOverPages(stranger.id, database)).toBe(0)
    await database.update(customShellUsers).set({ emailVerifiedAt: new Date() }).where(eq(customShellUsers.id, unproved.id))
    expect(await takeOverPages(unproved.id, database)).toBe(1)
    expect(await takeOverPages(unproved.id, database)).toBe(0)
    expect((await personPagesOf(unproved.id, database)).map((page) => page.name)).toEqual(["Nia Newcomer"])
  })
})
