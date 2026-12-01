import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, } from "vitest"

import { now, uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import { type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { listSavedViews, saveSavedView } from "@/server/saved-views"
import { savedViewScreen } from "@/lib/saved-views"
import { VIRAL_SAVED_VIEW_KIND } from "@/lib/viral/viral-saved-views"
import {
  PROJECT_SOCIALS_NODE,
  PROJECT_VAULT_NODE,
} from "@/lib/viral/project-page"
import { viralSavedViewScreen } from "@/server/viral/saved-views"
import {
  viralProjects,
  viralVaultItems,
  viralProjectKeywords,
  viralProjectResults,
  viralVideos,
} from "@/server/viral/schema"
import { deleteViralProjects, getViralProjectItem, hideViralChannels, listViralProjects, removeViralKeyword } from "@/server/viral/projects"
import { createViralProject } from "@/server/viral/test-support"
import { loadViralProjectScreen } from "@/server/viral/project-view"

/**
 * Viral projects against a real database with every migration replayed, so
 * these also prove 0114 applies on top of everything before it.
 */

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser
let other: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
  other = await insertUser(database)
})

afterEach(async () => {
  await client.close()
})

async function newProject(keywords = ["gym tips"], ownerId = user.id) {
  return createViralProject(ownerId, {
    name: "Gym tips",
    description: "Short workout tips for busy people over 30",
    keywords,
    folderId: null,
  })
}

/** A result row written straight in, as a finished search would. */
async function addResult(
  projectId: string,
  keyword: string,
  overrides: Partial<typeof viralProjectResults.$inferInsert> = {}
) {
  const [row] = await database
    .select({ id: viralProjectKeywords.id })
    .from(viralProjectKeywords)
    .where(eq(viralProjectKeywords.keyword, keyword))
  const id = uuid()
  await database.insert(viralProjectResults).values({
    id,
    keywordId: row.id,
    projectId,
    platform: "youtube",
    platformVideoId: `v-${id.slice(0, 8)}`,
    url: "https://www.youtube.com/shorts/abc",
    title: "A video",
    channelId: "UCchannel1",
    channelName: "Channel one",
    subscribers: 10_000,
    views: 50_000,
    likes: 1_000,
    comments: 100,
    postedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    durationSeconds: 40,
    foundAt: now(),
    ...overrides,
  })
  return id
}


describe("the list", () => {

  it("counts each video once however many keywords found it", async () => {
    const project = await newProject(["gym tips", "home workout"])
    await addResult(project.id, "gym tips", { platformVideoId: "same" })
    await addResult(project.id, "home workout", { platformVideoId: "same" })
    await addResult(project.id, "home workout", { platformVideoId: "other" })
    expect((await getViralProjectItem(user.id, project.id)).result_count).toBe(2)
  })
})



describe("deleting", () => {
  it("takes its finds, hidden creators and Vault with it", async () => {
    const project = await newProject()
    await addResult(project.id, "gym tips", { platformVideoId: "a" })
    await addResult(project.id, "gym tips", { platformVideoId: "b" })
    await hideViralChannels(user.id, project.id, [
      { platform: "youtube", channelId: "UCspam", channelName: "Spam" },
    ])
    const at = now()
    await database.insert(viralVaultItems).values({
      id: uuid(),
      ownerId: user.id,
      projectId: project.id,
      platform: "youtube",
      platformVideoId: "a",
      sourceUrl: "https://www.youtube.com/shorts/a",
      title: "A video",
      stats: { views: 10, likes: null, comments: null, subscribers: 10, durationSeconds: 30, postedAt: null, score: null, outlier: null },
      createdAt: at,
      updatedAt: at,
    })

    expect(await deleteViralProjects(user.id, [project.id])).toEqual([project.id])
    expect(await database.select().from(viralProjectResults)).toHaveLength(0)
    expect(await database.select().from(viralVaultItems)).toHaveLength(0)
  })

  it("takes the project's saved views with it", async () => {
    const project = await newProject(["desk stretches"])
    const screen = savedViewScreen(VIRAL_SAVED_VIEW_KIND, project.id)
    await saveSavedView(
      user.id,
      { screen, name: "Most viewed", filters: { sort: "views" } },
      database,
      { [VIRAL_SAVED_VIEW_KIND]: viralSavedViewScreen }
    )
    expect(await listSavedViews(user.id, screen, database)).toHaveLength(1)
    await deleteViralProjects(user.id, [project.id])
    expect(await listSavedViews(user.id, screen, database)).toEqual([])
  })

  it("refuses to delete somebody else's project", async () => {
    const theirs = await newProject(["gym tips"], other.id)
    expect(await deleteViralProjects(user.id, [theirs.id])).toEqual([])
    expect(await listViralProjects(other.id, { archived: false, kind: "research" })).toHaveLength(1)
  })
})

describe("keywords and their results", () => {
  it("removing a keyword drops only the videos no other keyword found", async () => {
    const project = await newProject(["gym tips", "home workout"])
    await addResult(project.id, "gym tips", { platformVideoId: "shared" })
    await addResult(project.id, "home workout", { platformVideoId: "shared" })
    await addResult(project.id, "home workout", { platformVideoId: "only-home" })
    const [home] = await database
      .select()
      .from(viralProjectKeywords)
      .where(eq(viralProjectKeywords.keyword, "home workout"))

    await removeViralKeyword(user.id, home.id)
    const screen = await loadViralProjectScreen(user.id, project.id)
    expect(screen.videos.map((video) => video.platformVideoId)).toEqual(["shared"])
  })
})

describe("the screen", () => {
  it("merges a video two keywords found into one card naming both", async () => {
    const project = await newProject(["gym tips", "home workout"])
    await addResult(project.id, "gym tips", { platformVideoId: "same", views: 100 })
    await addResult(project.id, "home workout", { platformVideoId: "same", views: 900, isNew: true })

    const screen = await loadViralProjectScreen(user.id, project.id)
    expect(screen.videos).toHaveLength(1)
    expect(screen.videos[0].keywords.sort()).toEqual(["gym tips", "home workout"])
    expect(screen.videos[0].views).toBe(900)
    expect(screen.videos[0].isNew).toBe(true)
    expect(screen.keywords.find((one) => one.keyword === "home workout")?.new_count).toBe(1)
  })

  it("leaves out hidden channels", async () => {
    const project = await newProject()
    await addResult(project.id, "gym tips", { channelId: "UCkeep", channelName: "Keep" })
    await addResult(project.id, "gym tips", { channelId: "UCspam", channelName: "Spam" })
    await hideViralChannels(user.id, project.id, [
      { platform: "youtube", channelId: "UCspam", channelName: "Spam" },
    ])

    const screen = await loadViralProjectScreen(user.id, project.id)
    expect(screen.videos.map((video) => video.channelName)).toEqual(["Keep"])
    expect(screen.hidden).toEqual([
      { platform: "youtube", channelId: "UCspam", channelName: "Spam" },
    ])
  })

  it("marks a video saved only when this person saved it", async () => {
    const project = await newProject()
    await addResult(project.id, "gym tips", { platformVideoId: "studied" })
    const at = now()
    await database.insert(viralVideos).values({
      id: uuid(),
      ownerId: other.id,
      platform: "youtube",
      platformVideoId: "studied",
      sourceUrl: "https://www.youtube.com/shorts/studied",
      status: "ready",
      createdAt: at,
      updatedAt: at,
    })
    const screen = await loadViralProjectScreen(user.id, project.id)
    expect(screen.videos[0].savedStatus).toBeNull()
  })
})


describe("the project's notes", () => {
  it("gives a page from before the blocks the fixed ones on top, then its words", async () => {
    // No social brings a block: the creators are a tab and the sources a dropdown in the middle.
    const project = await newProject()
    await database
      .update(viralProjects)
      .set({ notes: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Old notes" }] }] }) })
      .where(eq(viralProjects.id, project.id))
    const item = await getViralProjectItem(user.id, project.id)
    const types = (JSON.parse(item.notes).content as { type: string }[]).map((node) => node.type)
    expect(types).toEqual(["paragraph", PROJECT_SOCIALS_NODE, PROJECT_VAULT_NODE, "paragraph", "paragraph"])
  })

  it("drops the creators and posts blocks a page kept from before they moved to the middle", async () => {
    const project = await newProject()
    const old = {
      type: "doc",
      content: [
        { type: PROJECT_SOCIALS_NODE },
        { type: PROJECT_VAULT_NODE },
        { type: "noteViralProjectYoutubeCreators" },
        { type: "paragraph", content: [{ type: "text", text: "Kept" }] },
        { type: "noteViralProjectTiktokCreators" },
        { type: "noteViralProjectXPosts" },
        { type: "noteViralProjectRedditPosts" },
      ],
    }
    await database.update(viralProjects).set({ notes: JSON.stringify(old) }).where(eq(viralProjects.id, project.id))
    const item = await getViralProjectItem(user.id, project.id)
    expect((JSON.parse(item.notes).content as { type: string }[]).map((node) => node.type)).toEqual([
      "paragraph",
      PROJECT_SOCIALS_NODE,
      PROJECT_VAULT_NODE,
      "paragraph",
    ])
  })
})
