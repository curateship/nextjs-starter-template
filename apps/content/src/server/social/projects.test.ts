import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { createProfile } from "@/server/browser/profiles"
import { promoProfiles } from "@/server/browser/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import type { ProfileIdentity } from "@/lib/social/options"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { projectDescriptionText } from "@/lib/social/project-description"

vi.mock("@/server/ai/keys", () => ({ getAiKey: vi.fn(async () => "test-key") }))
vi.mock("@/server/ai/usage", async (original) => ({
  ...(await original<typeof import("@/server/ai/usage")>()),
  runAiCall: vi.fn(async (_meta: unknown, call: () => Promise<{ result: unknown }>) => (await call()).result),
}))

const { readBehaviour, saveBehaviour } = await import("./behaviour")
const { draftComments } = await import("./drafts")
const { queueComment } = await import("./posting")
const {
  accountForFind,
  addAccountToProject,
  addProjectNetwork,
  arrangeProjectNetworks,
  createProject,
  deleteProject,
  deleteProjects,
  duplicateProject,
  listProjectRows,
  projectForOldComments,
  readProjectView,
  removeAccountFromProject,
  removeProjectNetwork,
  setProjectDescriptionLocked,
  setProjectPinned,
  updateProject,
} = await import("./projects")
const { promoAccounts, promoComments, promoFinds, promoJobs, promoKeywords, promoPosts, promoProjects } = await import("./schema")
const { promoXCommunities, promoXPosts } = await import("./x/schema")
const { promoMediumKeywords } = await import("./medium/schema")
const { readPostCounts } = await import("./post-counts")
const { readResults } = await import("./results")
const { queueJob } = await import("./jobs")

const DAY_MS = 86_400_000

/** A description as the editor sends it: a paragraph per line. */
function doc(...lines: string[]): WrittenPageNode {
  return { type: "doc", content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) }
}
const NOW = new Date()

/**
 * A project is one thing being promoted: its description, its accounts and
 * its keywords. These are the rules around it, on real rows; no browser runs
 * and no AI is called.
 */
describe("projects", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string

  beforeEach(async () => {
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    userId = (await insertUser(db, { role: "admin" })).id
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    await client.close()
  })

  async function account(patch: Partial<typeof promoAccounts.$inferInsert> = {}) {
    const id = uuid()
    const profileId = await createProfile(userId, { name: `Profile ${id.slice(0, 4)}` }, db)
    await db.insert(promoAccounts).values({
      id,
      userId,
      profileId,
      handle: `persona_${id.slice(0, 4)}`,
      redditCreatedAt: new Date(NOW.getTime() - 365 * DAY_MS),
      ...patch,
    })
    return { id, profileId }
  }

  async function find(projectId: string) {
    const keywordId = uuid()
    await db.insert(promoKeywords).values({ id: keywordId, userId, projectId, term: `term ${keywordId}` })
    const id = uuid()
    await db.insert(promoFinds).values({
      id,
      userId,
      keywordId,
      redditId: `t3_${id.slice(0, 6)}`,
      permalink: `/r/x/comments/${id.slice(0, 6)}/`,
      subreddit: "x",
      title: "Which tool do you use?",
    })
    return id
  }

  it("is made, named and described, and a second one sits beside the first", async () => {
    const first = await createProject(userId, "  First  ", db)
    const second = await createProject(userId, "Second", db)
    await updateProject(userId, second, { name: "Renamed", page: JSON.stringify(doc("A tool for teams.")) }, db)

    const rows = await db.select().from(promoProjects).where(eq(promoProjects.userId, userId))
    expect(rows.map((row) => [row.id, row.name, projectDescriptionText(row.description)]).sort()).toEqual(
      [
        [first, "First", ""],
        [second, "Renamed", "A tool for teams."],
      ].sort()
    )
    await expect(createProject(userId, "   ", db)).rejects.toThrow("needs a name")
  })

  it("tells the AI the description as plain lines, and keeps an emptied one as none", async () => {
    const id = await createProject(userId, "Written", db)
    await updateProject(userId, id, { page: JSON.stringify(doc("We make invoices.", "For small teams.")) }, db)
    const { projectDescription } = await import("./projects")
    expect(await projectDescription(userId, id, db)).toBe("We make invoices.\nFor small teams.")

    await updateProject(userId, id, { page: JSON.stringify({ type: "doc", content: [{ type: "notePromoNetworks" }, { type: "notePromoArchive" }, { type: "paragraph" }] }) }, db)
    const [row] = await db.select().from(promoProjects).where(eq(promoProjects.id, id))
    expect(row?.description).toBe("")
  })

  it("refuses a description past 4,000 letters rather than cutting it, and any change while it is locked", async () => {
    const id = await createProject(userId, "Locked", db)
    await updateProject(userId, id, { page: JSON.stringify(doc("Kept.")) }, db)
    await expect(updateProject(userId, id, { page: JSON.stringify(doc("x".repeat(4_001))) }, db)).rejects.toThrow("Keep it under 4,000")
    // Empty paragraphs hold no letters, so the saved size has a limit of its own.
    const padded: WrittenPageNode = { type: "doc", content: Array.from({ length: 5_000 }, () => ({ type: "paragraph" as const })) }
    padded.content?.push({ type: "paragraph", content: [{ type: "text", text: "Hi." }] })
    await expect(updateProject(userId, id, { page: JSON.stringify(padded) }, db)).rejects.toThrow("Keep it under 4,000")

    await setProjectDescriptionLocked(userId, id, true, db)
    expect((await readProjectView(userId, id, db)).project.descriptionLocked).toBe(true)
    await expect(updateProject(userId, id, { page: JSON.stringify(doc("Changed.")) }, db)).rejects.toThrow("description is locked")
    // The name is not the description, so it still changes.
    await updateProject(userId, id, { name: "Still named" }, db)
    await setProjectDescriptionLocked(userId, id, false, db)
    await updateProject(userId, id, { page: JSON.stringify(doc("Changed.")) }, db)
    expect(projectDescriptionText((await db.select().from(promoProjects).where(eq(promoProjects.id, id)))[0].description)).toBe("Changed.")
  })

  it("keeps the page's basic blocks, drops the old fixed blocks, and tells the AI the words alone", async () => {
    const id = await createProject(userId, "Paged", db)
    // A description saved before 12 Nov 2026, words and formatting only, reads the same.
    const old: WrittenPageNode = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "What we make" }] },
        { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Invoices", marks: [{ type: "bold" }] }] }] }] },
        { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "Fast." }] }] },
      ],
    }
    await db.update(promoProjects).set({ description: JSON.stringify(old) }).where(eq(promoProjects.id, id))
    const view = await readProjectView(userId, id, db)
    expect(JSON.parse(view.project.descriptionPage)).toEqual(old)
    const { projectDescription: told } = await import("./projects")
    expect(await told(userId, id, db)).toBe("What we make\nInvoices\nFast.")

    // The fixed blocks the project's left panel drew in it until 27 Nov 2026 go, as any block
    // the page does not know (`workspace/docs/content-app.md`); the basic blocks stay.
    const page = {
      type: "doc",
      content: [
        { type: "contentProjectDashboards" },
        { type: "contentProjectContent" },
        { type: "paragraph", content: [{ type: "text", text: "We make invoices." }] },
        { type: "notePromoNetworks" },
        { type: "noteCallout", attrs: { kind: "note" }, content: [{ type: "paragraph", content: [{ type: "text", text: "Secret plan." }] }] },
        { type: "taskList", content: [{ type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: [{ type: "text", text: "Hidden task." }] }] }] },
        { type: "noteUnknown", content: [{ type: "text", text: "Dropped." }] },
      ],
    }
    await updateProject(userId, id, { page: JSON.stringify(page) }, db)
    const saved = JSON.parse((await readProjectView(userId, id, db)).project.descriptionPage) as { content: { type: string }[] }
    expect(saved.content.map((node) => node.type)).toEqual(["paragraph", "noteCallout", "taskList"])
    // The AI is told the words, never what sits in a block.
    const { projectDescription } = await import("./projects")
    expect(await projectDescription(userId, id, db)).toBe("We make invoices.")

    // A description stored with the old fixed blocks reads without them.
    await db
      .update(promoProjects)
      .set({ description: JSON.stringify({ type: "doc", content: [{ type: "notePromoNetworks" }, { type: "paragraph", content: [{ type: "text", text: "Hi." }] }] }) })
      .where(eq(promoProjects.id, id))
    const back = JSON.parse((await readProjectView(userId, id, db)).project.descriptionPage) as { content: { type: string }[] }
    expect(back.content.map((node) => node.type)).toEqual(["paragraph"])
  })

  it("refuses a save from a copy that is no longer what is stored, keeping the words", async () => {
    const id = await createProject(userId, "Two tabs", db)
    const first = (await readProjectView(userId, id, db)).project.descriptionPage
    const { page: afterFirst } = await updateProject(userId, id, { page: JSON.stringify(doc("Written in tab one.")), base: first }, db)
    expect(afterFirst).not.toBeNull()
    // Tab two still holds the page from before, and sends it emptied.
    await expect(
      updateProject(userId, id, { page: JSON.stringify({ type: "doc", content: [{ type: "notePromoNetworks" }] }), base: first }, db)
    ).rejects.toThrow("changed somewhere else")
    const { projectDescription } = await import("./projects")
    expect(await projectDescription(userId, id, db)).toBe("Written in tab one.")
    // Tab one goes on from what the server gave back.
    await updateProject(userId, id, { page: JSON.stringify(doc("Still tab one.")), base: afterFirst! }, db)
    expect(await projectDescription(userId, id, db)).toBe("Still tab one.")
  })

  it("saves Promote's network order and hidden networks, refusing an order that is not the project's networks", async () => {
    const id = await createProject(userId, "Arranged", db, ["reddit", "instagram", "medium"])
    await arrangeProjectNetworks(userId, id, { order: ["medium", "reddit", "instagram"], hidden: ["instagram", "x"] }, db)
    const view = await readProjectView(userId, id, db)
    expect(view.project.networks).toEqual(["medium", "reddit", "instagram"])
    // A network the project does not use is never stored as hidden.
    expect(view.project.hiddenNetworks).toEqual(["instagram"])

    await expect(arrangeProjectNetworks(userId, id, { order: ["medium", "reddit"], hidden: [] }, db)).rejects.toThrow("networks changed")
    await expect(arrangeProjectNetworks(userId, id, { order: ["medium", "reddit", "x"], hidden: [] }, db)).rejects.toThrow("networks changed")
    // Taken off, a hidden network leaves the hidden list too.
    await removeProjectNetwork(userId, id, "instagram", db)
    expect((await readProjectView(userId, id, db)).project.hiddenNetworks).toEqual([])
  })

  it("counts the project's drafts, its videos and carousels still in their editors, beside its Archive, leaving out archived ones", async () => {
    const id = await createProject(userId, "Desk stretches", db)
    const { videoCarousels, videoProjectVideos } = await import("@/server/video/schema")
    const video = (name: string, archivedAt: Date | null) => ({ id: uuid(), projectId: id, userId, name, aspect: "9:16", timeline: { aspect: "9:16", tracks: [] }, archivedAt, createdAt: new Date(), updatedAt: new Date() })
    await db.insert(videoProjectVideos).values([video("Draft one", null), video("Draft two", null), video("Put away", new Date())])
    await db.insert(videoCarousels).values({ id: uuid(), userId, name: "Five stretches", format: "4:5", slides: [], carouselProjectId: id, createdAt: new Date(), updatedAt: new Date() })

    // An upload was never exported, so it is counted apart (Tyler, 20 Dec 2026).
    const { promoArchiveItems } = await import("@/server/archive/schema")
    const item = (source: "video" | "upload", deletedAt: Date | null = null) => ({ id: uuid(), userId, projectId: id, kind: "video" as const, source, deletedAt, createdAt: new Date(), updatedAt: new Date() })
    await db.insert(promoArchiveItems).values([item("video"), item("upload"), item("upload"), item("upload", new Date())])

    const { project } = await readProjectView(userId, id, db)
    expect([project.draftCount, project.exportCount, project.uploadCount]).toEqual([3, 1, 2])
  })

  // Tyler, 1 Jan 2027: a project said Drafts 4 while its Content said Draft 1, Exported 3 and Archived 1.
  it("counts each video once under the status its Content gives it, its copies folded into it", async () => {
    const id = await createProject(userId, "All four kinds", db)
    const { videoProjectVideos, videoRenderJobs, videoThumbnails } = await import("@/server/video/schema")
    const { promoArchiveItems } = await import("@/server/archive/schema")
    const now = new Date()
    const video = async (patch: Partial<typeof videoProjectVideos.$inferInsert> = {}) => {
      const videoId = uuid()
      await db.insert(videoProjectVideos).values({ id: videoId, projectId: id, userId, name: "A video", aspect: "9:16", timeline: { aspect: "9:16", tracks: [] }, createdAt: now, updatedAt: now, ...patch })
      return videoId
    }
    const exported = async (videoId: string) => {
      const exportId = uuid()
      await db.insert(videoRenderJobs).values({ id: exportId, userId, projectId: id, videoId, status: "ready", storagePath: `exports/${exportId}.mp4`, quality: "high", aspect: "9:16", createdAt: now, updatedAt: now } as typeof videoRenderJobs.$inferInsert)
      await db.insert(promoArchiveItems).values({ id: uuid(), userId, projectId: id, kind: "video", source: "video", videoExportId: exportId, createdAt: now, updatedAt: now })
    }
    await video()
    await exported(await video())
    await exported(await video({ markedArchivedAt: now }))
    // Hidden, so it has no card of its own, and its finished copy has one.
    await exported(await video({ archivedAt: now }))
    await db.insert(promoArchiveItems).values({ id: uuid(), userId, projectId: id, kind: "video", source: "upload", createdAt: now, updatedAt: now })
    await db.insert(videoThumbnails).values({ id: uuid(), userId, projectId: id, title: "For no video", shape: "wide", layers: [], createdAt: now, updatedAt: now } as typeof videoThumbnails.$inferInsert)

    const { project } = await readProjectView(userId, id, db)
    expect([project.draftCount, project.exportCount, project.uploadCount]).toEqual([2, 2, 1])
  })

  it("pins a project for the table, and another person's id pins nothing", async () => {
    const id = await createProject(userId, "Pinned", db)
    await setProjectPinned(userId, id, true, db)
    expect((await listProjectRows(userId, db)).find((row) => row.id === id)?.pinned).toBe(true)
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(setProjectPinned(stranger, id, false, db)).rejects.toThrow("does not exist")
    await setProjectPinned(userId, id, false, db)
    expect((await listProjectRows(userId, db)).find((row) => row.id === id)?.pinned).toBe(false)
  })

  it("refuses to delete a project holding accounts or keywords, saying how many, and deletes nothing", async () => {
    const projectId = await createProject(userId, "Busy", db)
    await account({ projectId })
    await find(projectId)

    await expect(deleteProject(userId, projectId, db)).rejects.toThrow(
      "Busy still holds 1 account and 1 keyword."
    )
    expect(await db.select().from(promoProjects)).toHaveLength(1)
    expect(await db.select().from(promoKeywords)).toHaveLength(1)
  })

  it("deletes an empty project, and another person's id changes nothing", async () => {
    const projectId = await createProject(userId, "Empty", db)
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(deleteProject(stranger, projectId, db)).rejects.toThrow("does not exist")
    await deleteProject(userId, projectId, db)
    expect(await db.select().from(promoProjects)).toHaveLength(0)
  })

  it("duplicates a project's page, networks and keywords with new ids, never its accounts, and refuses another person's", async () => {
    const projectId = await createProject(userId, "Taskly", db, ["reddit", "medium", "x"])
    await updateProject(userId, projectId, { page: JSON.stringify(doc("A kanban board for small teams.")) }, db)
    await account({ projectId })
    await db.insert(promoKeywords).values({ id: uuid(), userId, projectId, term: "kanban tool", subreddits: ["SaaS"], lastRunAt: NOW })
    await db.insert(promoMediumKeywords).values({ id: uuid(), userId, projectId, kind: "search", value: "Taskly", mark: "you" })
    await db.insert(promoXCommunities).values({ id: uuid(), userId, projectId, communityId: "123", name: "Indie makers" })

    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(duplicateProject(stranger, projectId, db)).rejects.toThrow("does not exist")

    const copyId = await duplicateProject(userId, projectId, db)
    const [copy] = await db.select().from(promoProjects).where(eq(promoProjects.id, copyId))
    expect(copy.name).toBe("Taskly (copy)")
    expect(copy.networks).toEqual(["reddit", "medium", "x"])
    expect(projectDescriptionText(copy.description)).toBe("A kanban board for small teams.")
    expect(copy.pinnedAt).toBeNull()

    const [reddit] = await db.select().from(promoKeywords).where(eq(promoKeywords.projectId, copyId))
    expect(reddit).toMatchObject({ term: "kanban tool", subreddits: ["SaaS"], lastRunAt: null })
    const [medium] = await db.select().from(promoMediumKeywords).where(eq(promoMediumKeywords.projectId, copyId))
    expect(medium).toMatchObject({ kind: "search", value: "Taskly", mark: "you" })
    expect(await db.select().from(promoXCommunities).where(eq(promoXCommunities.projectId, copyId))).toHaveLength(1)
    // The first project keeps its own, and no account moved.
    expect(await db.select().from(promoKeywords).where(eq(promoKeywords.projectId, projectId))).toHaveLength(1)
    expect(await db.select().from(promoAccounts).where(eq(promoAccounts.projectId, copyId))).toHaveLength(0)
  })

  it("counts each project's accounts and its own posts on every network for the table, leaving out failed and deleted ones", async () => {
    const a = await createProject(userId, "A", db)
    const b = await createProject(userId, "B", db)
    const { id: accountId } = await account({ projectId: a })
    await account({ projectId: a, retiredAt: NOW })
    const older = new Date("2099-01-01T00:00:00Z")
    const newer = new Date("2099-01-02T00:00:00Z")
    await db.insert(promoPosts).values([
      { id: uuid(), userId, accountId, projectId: a, subreddit: "SaaS", title: "Mine", postedAt: older },
      { id: uuid(), userId, accountId, projectId: a, subreddit: "SaaS", title: "Did not go", status: "failed", postedAt: newer },
    ])
    await db.insert(promoXPosts).values([
      { id: uuid(), userId, projectId: a, status: "posted", postedAt: newer },
      { id: uuid(), userId, projectId: a, status: "posted", postedAt: newer, deletedAt: newer },
      { id: uuid(), userId, projectId: a, status: "draft" },
    ])

    // Made in the same millisecond, so their stored order is not the test's business.
    const rows = (await listProjectRows(userId, db)).sort((x, y) => x.name.localeCompare(y.name))
    expect(rows.map((row) => [row.name, row.accountCount, row.postCount, row.lastPostAt?.toISOString() ?? null])).toEqual([
      ["A", 1, 2, newer.toISOString()],
      ["B", 0, 0, null],
    ])
    expect(rows[1].id).toBe(b)
  })

  it("counts a project's failed Reddit posts and its X drafts and failures on the network rows, leaving out dismissed ones and other projects", async () => {
    const a = await createProject(userId, "A", db, ["reddit", "x"])
    const b = await createProject(userId, "B", db, ["reddit"])
    const failedPost = async (projectId: string, dismissed = false) => {
      const id = await queueJob(userId, "submit", { projectId, accountId: "acc", subreddit: "SaaS", title: "Mine" }, db)
      await db.update(promoJobs).set({ status: "failed", dismissedAt: dismissed ? NOW : null }).where(eq(promoJobs.id, id))
    }
    await failedPost(a)
    await failedPost(a, true)
    await failedPost(b)
    await db.insert(promoXPosts).values([
      { id: uuid(), userId, projectId: a, status: "draft" },
      { id: uuid(), userId, projectId: a, status: "failed" },
      { id: uuid(), userId, projectId: a, status: "posted" },
    ])

    expect(await readPostCounts(userId, a, ["reddit", "x"], db)).toEqual({ reddit: 1, x: 2 })
    expect(await readPostCounts(userId, b, ["reddit"], db)).toEqual({ reddit: 1 })
  })

  it("deletes the empty projects of a ticked few and keeps the rest with why", async () => {
    const busy = await createProject(userId, "Busy", db)
    const empty = await createProject(userId, "Empty", db)
    await find(busy)

    const answer = await deleteProjects(userId, [busy, empty], db)
    expect(answer.deleted).toEqual([empty])
    expect(answer.kept).toEqual([{ id: busy, reason: "Busy still holds 1 keyword. Remove its keywords first, then delete it." }])
  })

  it("adds up each project's sent comments, posts and views per network for Results, leaving out failed, deleted, older and other people's", async () => {
    const projectId = await createProject(userId, "Taskly", db, ["reddit", "x"])
    const { id: accountId } = await account({ projectId })
    const findId = await find(projectId)
    const old = new Date(NOW.getTime() - 10 * DAY_MS)
    await db.insert(promoComments).values([
      { id: uuid(), userId, findId, accountId, text: "a", status: "posted", postedAt: NOW, upvotes: 5, replyCount: 2 },
      { id: uuid(), userId, findId, accountId, text: "b", status: "posted", postedAt: NOW, upvotes: 3, replyCount: 0 },
      { id: uuid(), userId, findId, accountId, text: "c", status: "failed", postedAt: NOW, upvotes: 99 },
      { id: uuid(), userId, findId, accountId, text: "d", status: "posted", postedAt: old, upvotes: 99 },
      { id: uuid(), userId, findId, accountId, text: "e", status: "posted", postedAt: NOW, upvotes: 99, deletedAt: NOW },
    ])
    await db.insert(promoXPosts).values([
      { id: uuid(), userId, projectId, status: "posted", postedAt: NOW, likes: 4, replyCount: 1, views: 300 },
      { id: uuid(), userId, projectId, status: "draft", likes: 50, views: 9_000 },
    ])
    const stranger = (await insertUser(db, { role: "admin" })).id
    await db.insert(promoXPosts).values({ id: uuid(), userId: stranger, projectId, status: "posted", postedAt: NOW, likes: 70 })

    expect(await readResults(userId, 7, db, NOW)).toEqual([
      // Reddit's views are never read, so it has none to add up; X counts the posted one's.
      { projectId, projectName: "Taskly", network: "reddit", sent: 2, likes: 8, replies: 2, views: null },
      { projectId, projectName: "Taskly", network: "x", sent: 1, likes: 4, replies: 1, views: 300 },
    ])
    // The comment from 10 days ago counts over 30 days.
    expect((await readResults(userId, 30, db, NOW)).find((row) => row.network === "reddit")).toMatchObject({ sent: 3, likes: 107 })
  })

  it("keeps an account to one project", async () => {
    const a = await createProject(userId, "A", db)
    const b = await createProject(userId, "B", db)
    const { id } = await account()

    await addAccountToProject(userId, a, id, db)
    await expect(addAccountToProject(userId, b, id, db)).rejects.toThrow("already in another project")
    await removeAccountFromProject(userId, id, db)
    await addAccountToProject(userId, b, id, db)

    const [row] = await db.select().from(promoAccounts).where(eq(promoAccounts.id, id))
    expect(row.projectId).toBe(b)
  })

  it("lists the project's accounts, and offers only accounts in no project", async () => {
    const a = await createProject(userId, "A", db)
    const b = await createProject(userId, "B", db)
    const mine = await account({ projectId: a })
    await account({ projectId: b })
    const free = await account()
    await account({ retiredAt: NOW })

    const view = await readProjectView(userId, a, db, NOW)
    expect(view.accounts.map((row) => row.id)).toEqual([mine.id])
    expect(view.freeAccounts.map((row) => row.id)).toEqual([free.id])
  })

  it("puts an awake account above an asleep one", async () => {
    const projectId = await createProject(userId, "A", db)
    // Twelve hours apart, with twelve waking hours, so at any moment exactly
    // one of the two is awake.
    await saveBehaviour(userId, { ...(await readBehaviour(userId, db)), wakeFromMinute: 480, wakeUntilMinute: 1200 }, db)
    const zone = async (profileId: string, timezone: string) =>
      db
        .update(promoProfiles)
        .set({ fingerprint: { seen: { timezone } } as ProfileIdentity })
        .where(eq(promoProfiles.id, profileId))
    const utc = await account({ projectId })
    const plusTwelve = await account({ projectId })
    await zone(utc.profileId, "UTC")
    // A fixed twelve hours ahead, with no summer time to move it.
    await zone(plusTwelve.profileId, "Etc/GMT-12")

    const view = await readProjectView(userId, projectId, db, NOW)
    const [top, bottom] = view.accounts
    expect(top.posting.awake).toBe(true)
    expect(bottom.posting.awake).toBe(false)
  })

  it("refuses a comment from an account in another project", async () => {
    const a = await createProject(userId, "A", db)
    const b = await createProject(userId, "B", db)
    const findId = await find(a)
    const outsider = await account({ projectId: b })
    const insider = await account({ projectId: a })

    await expect(accountForFind(userId, outsider.id, findId, db)).rejects.toThrow("not in this post's project")
    expect((await accountForFind(userId, insider.id, findId, db)).id).toBe(insider.id)
  })

  it("refuses Post for the warming account with when its warm-up ends, and sends from the ready one", async () => {
    const projectId = await createProject(userId, "A", db)
    await saveBehaviour(userId, { ...(await readBehaviour(userId, db)), wakeFromMinute: 0, wakeUntilMinute: 1439 }, db)
    const warming = await account({ projectId, redditCreatedAt: new Date(NOW.getTime() - DAY_MS) })
    const ready = await account({ projectId })
    const findId = await find(projectId)

    const warmingRow = await accountForFind(userId, warming.id, findId, db)
    await expect(
      queueComment(userId, warmingRow, { findId, text: "Hi.", draftId: null }, db, NOW)
    ).rejects.toThrow("still warming up. Its first comment is allowed")

    const readyRow = await accountForFind(userId, ready.id, findId, db)
    await queueComment(userId, readyRow, { findId, text: "Hi.", draftId: null }, db, NOW)
    const [job] = await db.select().from(promoJobs)
    expect(job.payload).toMatchObject({ findId, accountId: ready.id })
    expect(job.lane).toBe(ready.profileId)
  })

  it("tells a draft its own project's description and not another's", async () => {
    const a = await createProject(userId, "A", db)
    const b = await createProject(userId, "B", db)
    await updateProject(userId, a, { page: JSON.stringify(doc("Project A makes invoices.")) }, db)
    await updateProject(userId, b, { page: JSON.stringify(doc("Project B makes rockets.")) }, db)
    const inA = await account({ projectId: a })
    const findId = await find(a)

    const prompts: string[] = []
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        prompts.push(JSON.parse(init.body).messages[0].content)
        return new Response(
          JSON.stringify({ content: [{ text: "A draft long enough to count as one.\n---\nAnother draft long enough to count." }], usage: {} })
        )
      })
    )

    await draftComments({ userId, findId, accountId: inA.id }, db)
    // No account clicked yet: the post's own project is told.
    await draftComments({ userId, findId, accountId: null }, db)

    for (const prompt of prompts) {
      expect(prompt).toContain("Project A makes invoices.")
      expect(prompt).not.toContain("Project B makes rockets.")
    }
    expect(prompts).toHaveLength(2)
  })

  it("tells a draft from an account in no project nothing about a product", async () => {
    const a = await createProject(userId, "A", db)
    await updateProject(userId, a, { page: JSON.stringify(doc("Project A makes invoices.")) }, db)
    const loose = await account()
    const findId = await find(a)
    let prompt = ""
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: { body: string }) => {
        prompt = JSON.parse(init.body).messages[0].content
        return new Response(JSON.stringify({ content: [{ text: "A draft long enough to count as one." }], usage: {} }))
      })
    )

    await draftComments({ userId, findId, accountId: loose.id }, db)
    expect(prompt).not.toContain("WHAT I MAKE")
  })

  it("uses the networks ticked when it is made, and adds or takes one off", async () => {
    const id = await createProject(userId, "Networked", db, ["reddit"])
    expect((await readProjectView(userId, id, db)).project.networks).toEqual(["reddit"])
    await expect(addProjectNetwork(userId, id, "reddit", db)).rejects.toThrow("Networked already uses Reddit.")

    const bare = await createProject(userId, "Bare", db)
    expect((await readProjectView(userId, bare, db)).project.networks).toEqual([])
    await addProjectNetwork(userId, bare, "reddit", db)
    expect((await readProjectView(userId, bare, db)).project.networks).toEqual(["reddit"])
    await removeProjectNetwork(userId, bare, "reddit", db)
    expect((await readProjectView(userId, bare, db)).project.networks).toEqual([])

    // Somebody else's project is never changed.
    const stranger = (await insertUser(db, { role: "admin" })).id
    await expect(addProjectNetwork(stranger, bare, "reddit", db)).rejects.toThrow("does not exist")
    await expect(addProjectNetwork(userId, bare, "myspace" as "reddit", db)).rejects.toThrow("can't use that network")
  })

  it("refuses to take Reddit off while the project holds Reddit accounts or keywords, saying how many", async () => {
    const projectId = await createProject(userId, "Busy", db, ["reddit"])
    await account({ projectId })
    await find(projectId)
    await expect(removeProjectNetwork(userId, projectId, "reddit", db)).rejects.toThrow(
      "Busy still holds 1 Reddit account and 1 keyword. Take its accounts out and remove its keywords first, then take Reddit off."
    )
    expect((await readProjectView(userId, projectId, db)).project.networks).toEqual(["reddit"])
  })

  it("sends the old Comments address to the right project", async () => {
    expect(await projectForOldComments(userId, null, db)).toBeNull()

    const first = await createProject(userId, "First", db, ["reddit"])
    expect(await projectForOldComments(userId, null, db)).toBe(first)

    const second = await createProject(userId, "Second", db, ["reddit"])
    // With two to pick from, it goes to the Projects table.
    expect(await projectForOldComments(userId, null, db)).toBeNull()

    // A comment opens in the project its account is in now.
    const { id: accountId } = await account({ projectId: second })
    const findId = await find(second)
    const commentId = uuid()
    await db.insert(promoComments).values({
      id: commentId,
      userId,
      findId,
      accountId,
      text: "Try a kanban board.",
      status: "posted",
      postedAt: NOW,
    })
    expect(await projectForOldComments(userId, commentId, db)).toBe(second)
    // Another person's comment id says nothing about where it is.
    const stranger = (await insertUser(db, { role: "admin" })).id
    expect(await projectForOldComments(stranger, commentId, db)).toBeNull()
  })
})
