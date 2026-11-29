import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { type CustomShellDb } from "@/server/db"
import { type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import {
  addViralKeyword,
  addViralSocial,
  createViralProject,
  removeViralSocial,
  saveViralProjectTopic,
  setViralSocialPaused,
} from "@/server/viral/projects"

/**
 * Socials as modules (task parts 3 to 5), copied from Promo's networks:
 * add, pause, and take off, refused while a social still holds anything.
 */

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
})

afterEach(async () => {
  await client.close()
})

function project(socials: ("youtube" | "x")[], keywords: string[] = []) {
  return createViralProject(user.id, { name: "Meal prep", description: "", topic: "busy dads", socials, keywords, folderId: null })
}

describe("a project's socials", () => {
  it("keeps the socials ticked in the New project window, and the topic", async () => {
    const made = await project(["youtube"])
    expect(made.socials).toEqual(["youtube"])
    expect(made.topic).toBe("busy dads")
    await expect(project([])).rejects.toThrow("Tick at least one social")
  })

  it("adds X to a YouTube-only project once", async () => {
    const made = await project(["youtube"])
    expect((await addViralSocial(user.id, made.id, "x")).socials).toEqual(["youtube", "x"])
    await expect(addViralSocial(user.id, made.id, "x")).rejects.toThrow("already uses X")
  })

  it("refuses to take YouTube off while it has 2 keywords, and says so", async () => {
    const made = await project(["youtube", "x"], ["meal prep", "high protein lunch"])
    await expect(removeViralSocial(user.id, made.id, "youtube")).rejects.toThrow("2 keywords")
    expect((await removeViralSocial(user.id, made.id, "x")).socials).toEqual(["youtube"])
  })

  it("pauses and resumes a social", async () => {
    const made = await project(["youtube", "x"])
    expect((await setViralSocialPaused(user.id, made.id, "x", true)).paused_socials).toEqual(["x"])
    expect((await setViralSocialPaused(user.id, made.id, "x", false)).paused_socials).toEqual([])
  })

  it("keeps keywords to YouTube", async () => {
    const made = await project(["x"])
    await expect(addViralKeyword(user.id, made.id, "meal prep")).rejects.toThrow("Add YouTube")
  })

  it("changes the topic the next analysis writes for", async () => {
    const made = await project(["youtube"])
    expect((await saveViralProjectTopic(user.id, made.id, "  a gym  for retirees ")).topic).toBe("a gym for retirees")
  })

  it("never changes somebody else's project", async () => {
    const made = await project(["youtube"])
    const other = await insertUser(database)
    await expect(addViralSocial(other.id, made.id, "x")).rejects.toThrow()
  })
})
