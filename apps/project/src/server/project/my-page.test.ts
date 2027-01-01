import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { PROJECT_ERRORS } from "@/lib/project/errors"
import type { CustomShellDb } from "@/server/db"
import { loadCoverReach, loadAdminDashboard, setCoverEverywhere } from "@/server/project/admin-dashboard"
import { inTeam } from "@/server/project/access"
import { loadMyPage, setMyPage, setMyPageCover, setMyPageLock } from "@/server/project/my-page"
import { createProject, loadProjectPage } from "@/server/project/projects"
import { insertSiteAdmin, startTeam } from "@/server/project/test-people"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"

/* An employee's own page on My dashboard (Shell look, part 41), and "Use on every dashboard" (part 27). */

let client: PGlite
let database: CustomShellDb
let tyler: CustomShellUser
let ben: CustomShellUser
let carla: CustomShellUser
let stranger: CustomShellUser
let website: string

const words = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
const page = (...content: object[]) => JSON.stringify({ type: "doc", content })
const kinds = (stored: string) => (JSON.parse(stored) as { content: { type: string }[] }).content.map((node) => node.type)

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  tyler = await insertSiteAdmin(database)
  ben = await insertUser(database, { name: "Ben", email: "ben@example.test" })
  carla = await insertUser(database, { name: "Carla", email: "carla@example.test" })
  stranger = await insertUser(database, { name: "Sam", email: "sam@example.test" })
  const { team } = await startTeam(database, [ben, carla], { name: "Acme", admin: tyler })
  website = (await inTeam(team.id, () => createProject(tyler.id, { name: "Website", color: "blue" }, database))).id
})
afterEach(() => client.close())

describe("an employee's own page", () => {
  it("starts as the cards the panel always had, under the sky, unlocked", async () => {
    const mine = await loadMyPage(ben.id, database)
    expect(kinds(mine.notes)).toEqual(["noteHabit", "noteMyCheckin", "noteMyWeek", "noteMyTimeOff", "noteInbox"])
    expect(mine).toMatchObject({ locked: false, cover: { url: "sky", images: [] } })
  })

  it("is theirs alone, and refuses somebody on no team", async () => {
    await setMyPage(ben.id, page(words("Call the printer"), { type: "noteMyCheckin" }), database)
    expect((await loadMyPage(ben.id, database)).notes).toContain("Call the printer")
    expect((await loadMyPage(carla.id, database)).notes).not.toContain("Call the printer")
    await expect(setMyPage(stranger.id, page(words("Hello")), database)).rejects.toThrow()
    await expect(setMyPageLock(stranger.id, true, database)).rejects.toThrow()
    await expect(setMyPageCover(stranger.id, { coverUrl: "sky", coverImages: [] }, database)).rejects.toThrow()
  })

  it("always keeps the check-in, and drops a block that belongs on another page", async () => {
    await setMyPage(ben.id, page(words("Mine"), { type: "noteProject", attrs: { projectId: website } }), database)
    expect(kinds((await loadMyPage(ben.id, database)).notes)).toEqual(["noteMyCheckin", "paragraph"])
  })

  it("takes blocks moved while it is locked, and no other change", async () => {
    await setMyPage(ben.id, page({ type: "noteMyCheckin" }, words("Call the printer"), { type: "noteInbox" }), database)
    await setMyPageLock(ben.id, true, database)
    await setMyPage(ben.id, page({ type: "noteInbox" }, { type: "noteMyCheckin" }, words("Call the printer")), database)
    expect(kinds((await loadMyPage(ben.id, database)).notes)).toEqual(["noteInbox", "noteMyCheckin", "paragraph"])
    for (const changed of [
      page({ type: "noteInbox" }, { type: "noteMyCheckin" }, words("Call the baker")),
      page({ type: "noteMyCheckin" }, words("Call the printer")),
    ]) {
      await expect(setMyPage(ben.id, changed, database)).rejects.toThrow(PROJECT_ERRORS.adminPageLocked)
    }
  })

  it("takes no cover picture they didn't upload", async () => {
    const outside = "https://elsewhere.example/x.jpg"
    await expect(setMyPageCover(ben.id, { coverUrl: outside, coverImages: [outside] }, database)).rejects.toThrow(PROJECT_ERRORS.photoNotYours)
    await setMyPageCover(ben.id, { coverUrl: "", coverImages: [] }, database)
    expect((await loadMyPage(ben.id, database)).cover.url).toBeNull()
  })
})

describe("one cover on every dashboard", () => {
  it("is the site admin's alone to count and to set", async () => {
    await expect(loadCoverReach(ben.id, database)).rejects.toThrow()
    await expect(setCoverEverywhere(ben.id, { coverUrl: "sky", coverImages: [] }, database)).rejects.toThrow()
    expect(await loadCoverReach(tyler.id, database)).toEqual({ projects: 1, teams: 1 })
  })

  it("changes projects, teams and his own page, and leaves an employee's as it is", async () => {
    await setMyPageCover(ben.id, { coverUrl: "", coverImages: [] }, database)
    await setCoverEverywhere(tyler.id, { coverUrl: "sky", coverImages: [] }, database)
    expect((await loadProjectPage(tyler.id, website, database)).project.bannerUrl).toBe("sky")
    expect((await loadAdminDashboard(tyler.id, database)).cover.url).toBe("sky")
    expect((await loadMyPage(ben.id, database)).cover.url).toBeNull()
  })

  it("changes nothing when the picture isn't his", async () => {
    const outside = "https://elsewhere.example/x.jpg"
    await expect(setCoverEverywhere(tyler.id, { coverUrl: outside, coverImages: [outside] }, database)).rejects.toThrow(PROJECT_ERRORS.photoNotYours)
    expect((await loadProjectPage(tyler.id, website, database)).project.bannerUrl).not.toBe(outside)
  })
})
