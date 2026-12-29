import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { PostContent } from "@/lib/posts/post-content"
import { createCategory, deleteCategory } from "@/server/directory/categories"
import { readDirectoryFeed } from "@/server/directory/feed"
import { createListing, updateListing } from "@/server/directory/listings"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { createPostKind, deletePostKind } from "@/server/posts/kinds"
import { postPinChoices, setPostPin } from "@/server/posts/pins"
import { createPost, findPostContent, listPosts } from "@/server/posts/posts"
import { readPostPreview } from "@/server/posts/preview"
import {
  postSearchResults,
  postSitemapFile,
  postSuggestions,
  readPublicPost,
} from "@/server/posts/public"
import { readPublicKindPage, readPublicPosts } from "@/server/posts/public-lists"
import {
  filePostsUnderCategory,
  markPostChecked,
  savePostContent,
  savePostPlacement,
  setPostsKind,
  setPostsStatus,
  setPostStage,
  throwAwayPending,
  updatePublishedPost,
} from "@/server/posts/publishing"
import { sitePosts } from "@/server/posts/schema"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/**
 * What readers see changes only on Publish and Update. Everything typed on a
 * published post before that is kept, and none of it is on any public page.
 */

let client: PGlite
let database: TestDatabase
let site: VisitorSite
let other: string

beforeEach(async () => {
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
  other = (await insertWorkspace(database, { name: "Beta" })).id
})

afterEach(async () => {
  resetPublicDirectoryCacheForTests()
  await client.close()
})

const words = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

async function published(title: string, content: Partial<PostContent> | Record<string, unknown> = {}) {
  const post = await createPost(site.id, { title }, database)
  if (Object.keys(content).length) await savePostContent(site.id, post.id, content, database)
  await setPostsStatus(site.id, [post.id], "published", database)
  return post
}

async function open(slug: string) {
  resetPublicDirectoryCacheForTests()
  return readPublicPost(site, slug, database)
}

/** Every public read there is, as one text. */
async function everythingPublic(slug: string) {
  resetPublicDirectoryCacheForTests()
  return JSON.stringify(
    await Promise.all([
      readPublicPost(site, slug, database),
      readPublicPosts(site, {}, database),
      readPublicPosts(site, { q: "SECRETMARK" }, database),
      postSearchResults(site.id, "SECRETMARK", 10, database),
      postSuggestions(site.id, "SECRETMARK", database),
      postSitemapFile(site.id, 0, database),
      readDirectoryFeed(site.id, database),
    ])
  )
}

describe("a change to a published post", () => {
  it("waits, and shows on no public page until Update", async () => {
    const post = await published("Patios", { body: words("Old words.") })
    const waiting = await savePostContent(
      site.id,
      post.id,
      {
        title: "SECRETMARK title",
        slug: "secretmark-address",
        summary: "SECRETMARK summary",
        body: words("SECRETMARK words."),
        cardTitle: "SECRETMARK card",
        seoTitle: "SECRETMARK google",
        seoDescription: "SECRETMARK description",
        coverImage: "https://img.example.com/SECRETMARK.jpg",
        coverCredit: "SECRETMARK credit",
      },
      database
    )
    expect(waiting).toEqual({ waiting: true })
    expect((await everythingPublic(post.slug)).toLowerCase()).not.toContain("secretmark")
    expect(await open("secretmark-address")).toBeNull()

    await updatePublishedPost(site.id, post.id, { smallFix: false }, database)
    expect(await open(post.slug)).toBeNull()
    const page = await open("secretmark-address")
    expect(page?.post.title).toBe("SECRETMARK title")
    expect(page?.post.updatedOn).not.toBeNull()
    expect((await findPostContent(site.id, post.id, database))?.waiting).toBe(false)
  })

  it("is gone again when it is typed back to what readers have", async () => {
    const post = await published("Patios", { summary: "Ten of them" })
    await savePostContent(site.id, post.id, { summary: "Eleven of them" }, database)
    expect(await savePostContent(site.id, post.id, { summary: "Ten of them" }, database)).toEqual({ waiting: false })
  })

  it("leaves the Updated date alone for a small fix", async () => {
    const post = await published("Patois")
    await savePostContent(site.id, post.id, { title: "Patios" }, database)
    await updatePublishedPost(site.id, post.id, { smallFix: true }, database)
    const page = await open(post.slug)
    expect(page?.post.title).toBe("Patios")
    expect(page?.post.updatedOn).toBeNull()
  })

  it("can be thrown away", async () => {
    const post = await published("Patios")
    await savePostContent(site.id, post.id, { title: "Nope" }, database)
    await throwAwayPending(site.id, post.id, database)
    const found = await findPostContent(site.id, post.id, database)
    expect(found?.waiting).toBe(false)
    expect(found?.working.title).toBe("Patios")
  })

  it("comes along when the post is taken down, so nothing typed is lost", async () => {
    const post = await published("Patios")
    await savePostContent(site.id, post.id, { title: "New name" }, database)
    await setPostsStatus(site.id, [post.id], "draft", database)
    expect(await open(post.slug)).toBeNull()
    const found = await findPostContent(site.id, post.id, database)
    expect(found?.live.title).toBe("New name")
    expect(found?.waiting).toBe(false)
    const { posts } = await listPosts(site.id, { stage: "ready" }, database)
    expect(posts.map((row) => row.id)).toEqual([post.id])
  })

  it("is refused in words when another post took its address while it waited", async () => {
    const post = await published("Patios")
    await savePostContent(site.id, post.id, { slug: "best-patios" }, database)
    await createPost(site.id, { title: "Best patios" }, database)
    await expect(updatePublishedPost(site.id, post.id, { smallFix: false }, database)).rejects.toThrow(
      "Another post took the address best-patios"
    )
    const down = await setPostsStatus(site.id, [post.id], "draft", database)
    expect(down.keptAddress).toEqual([post.id])
    expect((await findPostContent(site.id, post.id, database))?.live.slug).toBe("patios")
  })

  it("is never reached from another site", async () => {
    const post = await published("Patios")
    await expect(savePostContent(other, post.id, { title: "Mine now" }, database)).rejects.toThrow()
    await expect(throwAwayPending(other, post.id, database)).rejects.toThrow()
    await expect(updatePublishedPost(other, post.id, { smallFix: false }, database)).rejects.toThrow()
    await expect(savePostPlacement(other, post.id, { featured: true }, database)).rejects.toThrow()
    expect((await setPostsStatus(other, [post.id], "draft", database)).done).toEqual([])
    expect(await readPostPreview(other, post.id, database)).toBeNull()
    expect(await open(post.slug)).not.toBeNull()
  })

  it("forgets a category and a kind that are deleted while it waits", async () => {
    const category = await createCategory(site.id, { name: "Food" }, database)
    const kind = await createPostKind(site.id, { name: "News", color: "blue" }, database)
    const post = await published("Patios")
    await savePostContent(site.id, post.id, { categoryIds: [category.id], kindId: kind.id }, database)
    await deleteCategory(site.id, category.id, database)
    await deletePostKind(site.id, kind.id, database)
    const found = await findPostContent(site.id, post.id, database)
    expect(found?.working.categoryIds).toEqual([])
    expect(found?.working.kindId).toBeNull()
    await updatePublishedPost(site.id, post.id, { smallFix: false }, database)
    expect(await open(post.slug)).not.toBeNull()
  })
})

describe("the look at a draft", () => {
  it("draws what is typed, and says why a card is missing", async () => {
    const place = await createListing(site.id, { title: "43 Down" }, database)
    const post = await published("Patios")
    await savePostContent(
      site.id,
      post.id,
      { title: "Better patios", body: { type: "doc", content: [{ type: "listingCard", attrs: { listingId: place.id } }] } },
      database
    )
    const preview = await readPostPreview(site.id, post.id, database)
    expect(preview?.post.title).toBe("Better patios")
    expect(preview?.notes).toEqual(["One card is hidden, because 43 Down is a draft."])
    await updateListing(site.id, place.id, { status: "published" }, database)
    const again = await readPostPreview(site.id, post.id, database)
    expect(again?.notes).toEqual([])
    expect(again?.listingCards.map((card) => card.title)).toEqual(["43 Down"])
  })
})

describe("where a post shows and when it went out", () => {
  it("works at once, and moves a post back in the list by its day", async () => {
    const first = await published("First")
    const second = await published("Second")
    await savePostPlacement(site.id, second.id, { publishedDay: "2025-03-01" }, database)
    resetPublicDirectoryCacheForTests()
    const list = await readPublicPosts(site, {}, database)
    expect(list.posts.map((post) => post.slug)).toEqual([first.slug, second.slug])
    expect((await open(second.slug))?.post.publishedOn).toBe("Mar 1, 2025")
  })

  it("refuses a day that has not come", async () => {
    const post = await published("First")
    await expect(savePostPlacement(site.id, post.id, { publishedDay: "2999-01-01" }, database)).rejects.toThrow(
      "Pick today or an earlier day"
    )
  })

  it("keeps one way to end Featured", async () => {
    const post = await published("First")
    await savePostPlacement(site.id, post.id, { featured: true, featuredUntil: "2999-01-01" }, database)
    await savePostPlacement(site.id, post.id, { featuredFromDay: "05-01", featuredToDay: "09-30" }, database)
    const [row] = await database.select().from(sitePosts).where(eq(sitePosts.id, post.id))
    expect([row?.featuredUntil, row?.featuredFromDay, row?.featuredToDay]).toEqual([null, "05-01", "09-30"])
  })

  it("says Still right on the page, until the next Update", async () => {
    const post = await published("First")
    await savePostPlacement(site.id, post.id, { publishedDay: "2025-03-01" }, database)
    await markPostChecked(site.id, post.id, database)
    expect((await open(post.slug))?.post.checkedOn).not.toBeNull()
  })

  it("moves a draft from stage to stage and never a published post", async () => {
    const draft = await createPost(site.id, { title: "Draft", stage: "idea" }, database)
    await setPostStage(site.id, draft.id, "writing", database)
    expect((await listPosts(site.id, { stage: "writing" }, database)).total).toBe(1)
    const live = await published("Live")
    await expect(setPostStage(site.id, live.id, "idea", database)).rejects.toThrow("Take the post down first")
  })
})

describe("changing many posts", () => {
  it("changes what readers see and the change that is waiting", async () => {
    const news = await createPostKind(site.id, { name: "News", color: "blue" }, database)
    const guide = await createPostKind(site.id, { name: "Guide", color: "green" }, database)
    const food = await createCategory(site.id, { name: "Food" }, database)
    const post = await published("Patios")
    await savePostContent(site.id, post.id, { title: "Waiting", kindId: guide.id }, database)

    expect((await setPostsKind(site.id, [post.id], news.id, database)).done).toEqual([post.id])
    expect((await filePostsUnderCategory(site.id, [post.id], food.id, "add", database)).done).toEqual([post.id])
    const found = await findPostContent(site.id, post.id, database)
    expect(found?.live.kindId).toBe(news.id)
    expect(found?.working.kindId).toBe(news.id)
    expect(found?.working.categoryIds).toEqual([food.id])
    expect(found?.working.title).toBe("Waiting")
    expect((await setPostsKind(site.id, [post.id], news.id, database)).same).toEqual([post.id])
    expect((await readPublicKindPage(site, "news", {}, database))?.posts.map((row) => row.slug)).toEqual([post.slug])
  })
})

describe("a pin", () => {
  it("is one to a category, and goes when the post leaves it", async () => {
    const food = await createCategory(site.id, { name: "Food" }, database)
    const first = await published("First", { categoryIds: [food.id] })
    const second = await published("Second", { categoryIds: [food.id] })
    await setPostPin(site.id, first.id, food.id, true, database)
    expect(await postPinChoices(site.id, second.id, database)).toEqual([
      { categoryId: food.id, name: "Food", pinned: false, replaces: "First" },
    ])
    await setPostPin(site.id, second.id, food.id, true, database)
    expect((await postPinChoices(site.id, first.id, database))[0]?.pinned).toBe(false)

    await savePostContent(site.id, second.id, { categoryIds: [] }, database)
    expect((await postPinChoices(site.id, second.id, database))[0]?.pinned).toBe(true)
    await updatePublishedPost(site.id, second.id, { smallFix: false }, database)
    expect(await postPinChoices(site.id, first.id, database)).toEqual([
      { categoryId: food.id, name: "Food", pinned: false, replaces: null },
    ])
  })
})
