import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { whyPostNeedsYou } from "@/lib/posts/post-upkeep"
import { uuid } from "@/server/auth/security"
import { createCategory } from "@/server/directory/categories"
import { createListing, updateListing } from "@/server/directory/listings"
import { listPosts, createPost, countPostsByStage } from "@/server/posts/posts"
import { postsOverview, postsSectionCounts } from "@/server/posts/posts-dashboard"
import { savePostContent, setPostsStatus, updatePublishedPost } from "@/server/posts/publishing"
import { postAddresses, sitePosts } from "@/server/posts/schema"
import { postsNeedingYou, postsToShow, readPostUpkeep } from "@/server/posts/upkeep"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"
import { recordVisit } from "@/server/traffic"

/** What the dashboard says needs a person: missing parts, a year gone by, and posts nobody opens. */

let client: PGlite
let database: TestDatabase
let site: string
let other: string
const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS)

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  site = (await insertWorkspace(database, { name: "Alpha" })).id
  other = (await insertWorkspace(database, { name: "Beta" })).id
})

afterEach(async () => {
  await client.close()
})

async function post(title: string, options: { published?: number; stage?: "idea" | "writing" | "ready"; site?: string } = {}) {
  const home = options.site ?? site
  const { id } = await createPost(home, { title, stage: options.stage }, database)
  if (options.published !== undefined) {
    await setPostsStatus(home, [id], "published", database)
    const at = daysAgo(options.published)
    await database.update(sitePosts).set({ publishedAt: at }).where(eq(sitePosts.id, id))
    await database.update(postAddresses).set({ fromDay: at.toISOString().slice(0, 10) }).where(eq(postAddresses.postId, id))
  }
  return id
}

async function visit(slug: string, days: number, times = 1) {
  for (let i = 0; i < times; i++) {
    await recordVisit(
      { workspaceId: site, path: `/posts/${slug}`, referrerDomain: "direct", device: "phone", audience: "visitor", visitorHash: uuid() },
      database,
      daysAgo(days)
    )
  }
}

describe("Needs work", () => {
  it("names what is missing, a hidden card and a broken link, and skips ideas", async () => {
    await post("Only an idea", { stage: "idea" })
    const place = await createListing(site, { title: "Gone soon" }, database)
    const id = await post("Patios", { published: 1 })
    const category = await createCategory(site, { name: "Food" }, database)
    await savePostContent(
      site,
      id,
      {
        summary: "Ten",
        coverImage: "https://img.example.com/a.jpg",
        categoryIds: [category.id],
        body: {
          type: "doc",
          content: [
            { type: "listingCard", attrs: { listingId: place.id } },
            { type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href: "/posts/not-there" } }] }] },
          ],
        },
      },
      database
    )
    expect(await postsToShow(site, "needs-work", database)).toEqual([id])
    expect(await postsToShow(other, "needs-work", database)).toEqual([])
    const upkeep = await readPostUpkeep(site, database)
    expect(postsNeedingYou(upkeep)).toEqual([id])
    expect(whyPostNeedsYou(upkeep[0]!)).toEqual(["Change waiting", "Hidden card", "Broken link"])

    await updateListing(site, place.id, { status: "published" }, database)
    expect((await readPostUpkeep(site, database)).map((row) => row.gaps)).toEqual([["brokenLink"]])
    expect(await readPostUpkeep(site, database, undefined, [])).toEqual([])
  })
})

describe("Time to check again and Nobody opens", () => {
  it("picks a post nobody looked at in a year, and one with no views in 30 days", async () => {
    const old = await post("Old", { published: 400 })
    const read = await post("Read", { published: 60 })
    const fresh = await post("Fresh", { published: 5 })
    await visit("read", 2)
    expect(await postsToShow(site, "check-again", database)).toEqual([old])
    expect(await postsToShow(site, "nobody-opens", database)).toEqual([old])
    expect(fresh).not.toBe(read)
  })
})

describe("Needs you", () => {
  it("has the Ready ones first, then a change waiting, then those that need work, then those due a check, and no drafts still being written", async () => {
    const category = await createCategory(site, { name: "Food" }, database)
    const whole = { summary: "Ten", coverImage: "https://img.example.com/a.jpg", categoryIds: [category.id] }
    const due = await post("Due", { published: 400 })
    const fine = await post("Fine", { published: 2 })
    for (const id of [due, fine]) await savePostContent(site, id, whole, database)
    await updatePublishedPost(site, due, { smallFix: true }, database)
    await updatePublishedPost(site, fine, { smallFix: true }, database)
    const changed = await post("Changed", { published: 3 })
    await savePostContent(site, changed, whole, database)
    const bare = await post("Bare", { published: 1 })
    const ready = await post("Ready", { stage: "ready" })
    await post("Writing", { stage: "writing" })
    const upkeep = await readPostUpkeep(site, database)
    expect(postsNeedingYou(upkeep)).toEqual([ready, changed, bare, due])
    expect(whyPostNeedsYou(upkeep.find((row) => row.id === changed)!)).toEqual(["Change waiting"])
    expect(whyPostNeedsYou(upkeep.find((row) => row.id === fine)!)).toEqual([])
    expect(whyPostNeedsYou(upkeep.find((row) => row.id === ready)!)).toEqual(["Ready to publish"])
    const list = await listPosts(site, { only: postsNeedingYou(upkeep) }, database)
    expect(list.posts.map((row) => row.title)).toEqual(["Ready", "Changed", "Bare", "Due"])

    const needing = postsNeedingYou(upkeep)
    const byStatus = async (direction?: "asc" | "desc") =>
      (await listPosts(site, { stage: "published", needing, sort: "missing", direction }, database)).posts.map((row) => row.title)
    expect(await byStatus("asc")).toEqual(["Changed", "Bare", "Due", "Fine"])
    expect(await byStatus("desc")).toEqual(["Fine", "Due", "Bare", "Changed"])
    expect(await byStatus()).toEqual(["Changed", "Bare", "Due", "Fine"])
    expect((await listPosts(site, { stage: "published", needing: [], sort: "missing" }, database)).total).toBe(4)
  })
})

describe("the list with a filter", () => {
  it("counts every tab and keeps the filter's own order until a heading is clicked", async () => {
    const a = await post("A", { published: 100 })
    const b = await post("B", { published: 50 })
    await post("C", { stage: "idea" })
    const only = [a, b]
    const list = await listPosts(site, { stage: "published", only }, database)
    expect(list.posts.map((row) => row.title)).toEqual(["A", "B"])
    const sorted = await listPosts(site, { stage: "published", only, sort: "title", direction: "desc" }, database)
    expect(sorted.posts.map((row) => row.title)).toEqual(["B", "A"])
    expect(await countPostsByStage(site, { only: [] }, database)).toEqual({ published: 0, ready: 0, writing: 0, idea: 0 })
    expect(await countPostsByStage(site, {}, database)).toEqual({ published: 2, ready: 0, writing: 0, idea: 1 })
  })
})

describe("Overview and the left page", () => {
  it("adds up views, what moved and drafts", async () => {
    await post("Up", { published: 40 })
    await post("Down", { published: 40 })
    await post("New", { published: 3 })
    await post("Idea", { stage: "idea" })
    await post("Theirs", { published: 40, site: other })
    await visit("up", 1, 3)
    await visit("down", 9, 2)
    await visit("new", 1, 5)
    const overview = await postsOverview(site, database)
    expect(overview.viewsThisWeek).toBe(8)
    expect(overview.viewsWeekBefore).toBe(2)
    expect(overview.rising).toMatchObject([{ title: "Up", change: 3 }])
    expect(overview.falling).toMatchObject([{ title: "Down", change: -2 }])
    expect(overview.unfinished).toEqual({ idea: 1, writing: 0, ready: 0 })
    expect(overview.mostRead.map((row) => row.title)).toEqual(["New", "Up", "Down"])
    expect((await postsSectionCounts(site, database)).posts).toBe(4)
  })
})
