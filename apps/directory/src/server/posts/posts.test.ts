import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  categoryDeleteImpact,
  createCategory,
  listCategories,
} from "@/server/directory/categories"
import {
  createListing,
  setListingCategories,
} from "@/server/directory/listings"
import {
  categoryIdsFor,
  setContentCategories,
} from "@/server/directory/content-categories"
import { categoryRelationships } from "@/server/directory/schema"
import {
  countPostsByStage,
  createPost,
  deletePosts,
  findPostContent,
  listPosts,
  searchListingChoices,
} from "@/server/posts/posts"
import { savePostContent, setPostsStatus } from "@/server/posts/publishing"
import { sitePosts, POST_CONTENT_TYPE } from "@/server/posts/schema"
import { customShellWorkspaces } from "@/server/schema"
import {
  createTestDatabase,
  insertWorkspace,
  type TestDatabase,
} from "@/server/test-support"

/**
 * The admin's promises about posts: one address per post on a site, a post is
 * dated the first time it is published, one site never sees another's posts,
 * and filing posts under a category never changes its listing count.
 */

let client: PGlite
let database: TestDatabase
let alpha: string
let beta: string

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  alpha = (await insertWorkspace(database, { name: "Alpha" })).id
  beta = (await insertWorkspace(database, { name: "Beta" })).id
})

afterEach(async () => {
  await client.close()
})

describe("addresses", () => {
  it("are unique per site, numbered when derived and refused when picked", async () => {
    const first = await createPost(alpha, { title: "Best bakeries" }, database)
    const second = await createPost(alpha, { title: "Best bakeries" }, database)
    const elsewhere = await createPost(
      beta,
      { title: "Best bakeries" },
      database
    )

    expect(first.slug).toBe("best-bakeries")
    expect(second.slug).toBe("best-bakeries-2")
    expect(elsewhere.slug).toBe("best-bakeries")
    await expect(
      savePostContent(alpha, second.id, { slug: "best-bakeries" }, database)
    ).rejects.toThrow("Another post already uses the address best-bakeries")
  })
})

describe("publishing", () => {
  it("starts as an undated draft, dates the first publish and keeps that date", async () => {
    const post = await createPost(alpha, { title: "Dated" }, database)
    expect(post.status).toBe("draft")
    expect(post.publishedAt).toBeNull()

    const publishedAt = async () => (await findPostContent(alpha, post.id, database))?.post.publishedAt
    await setPostsStatus(alpha, [post.id], "published", database)
    const first = await publishedAt()
    expect(first).toBeInstanceOf(Date)

    await setPostsStatus(alpha, [post.id], "draft", database)
    await setPostsStatus(alpha, [post.id], "published", database)
    expect((await publishedAt())?.getTime()).toBe(first?.getTime())
  })
})

describe("one site's posts", () => {
  it("lists only this site's posts, with search and the stage filter", async () => {
    const draft = await createPost(alpha, { title: "Draft bakeries" }, database)
    const live = await createPost(alpha, { title: "Live cafes" }, database)
    await setPostsStatus(alpha, [live.id], "published", database)
    await createPost(beta, { title: "Beta bakeries" }, database)

    const all = await listPosts(alpha, {}, database)
    expect(all.total).toBe(2)
    expect(all.posts.map((post) => post.id).sort()).toEqual(
      [draft.id, live.id].sort()
    )
    expect(
      (await listPosts(alpha, { search: "bakeries" }, database)).posts.map(
        (post) => post.id
      )
    ).toEqual([draft.id])
    expect(
      (await listPosts(alpha, { stage: "published" }, database)).posts.map(
        (post) => post.id
      )
    ).toEqual([live.id])
    expect(await findPostContent(beta, live.id, database)).toBeNull()
  })

  it("finds a published post by a new title waiting for Update, and by the one readers still see", async () => {
    const post = await createPost(alpha, { title: "Old patios" }, database)
    await setPostsStatus(alpha, [post.id], "published", database)
    await savePostContent(alpha, post.id, { title: "Rooftop bars" }, database)

    for (const search of ["rooftop", "old patios"]) {
      const { posts, total } = await listPosts(alpha, { search }, database)
      expect(posts.map((row) => row.title)).toEqual(["Rooftop bars"])
      expect(total).toBe(1)
      expect((await countPostsByStage(alpha, { search }, database)).published).toBe(1)
    }
  })

  it("reads % and _ in a search as the characters themselves", async () => {
    const sale = await createPost(alpha, { title: "50% off patios" }, database)
    await createPost(alpha, { title: "50 best patios" }, database)
    await createListing(alpha, { title: "Room_9" }, database)
    await createListing(alpha, { title: "Rooms 9" }, database)

    expect((await listPosts(alpha, { search: "50%" }, database)).posts.map((post) => post.id)).toEqual([sale.id])
    expect((await searchListingChoices(alpha, "room_", database)).map((listing) => listing.title)).toEqual(["Room_9"])
  })

  it("puts drafts last when sorted by published date either way", async () => {
    const draft = await createPost(alpha, { title: "Draft" }, database)
    const live = await createPost(alpha, { title: "Live" }, database)
    await setPostsStatus(alpha, [live.id], "published", database)

    for (const direction of ["asc", "desc"] as const) {
      const { posts } = await listPosts(
        alpha,
        { sort: "published", direction },
        database
      )
      expect(posts.map((post) => post.id)).toEqual([live.id, draft.id])
    }
  })

  it("goes when its site is deleted", async () => {
    await createPost(alpha, { title: "Gone with the site" }, database)
    await database
      .delete(customShellWorkspaces)
      .where(eq(customShellWorkspaces.id, alpha))
    expect(await database.select().from(sitePosts)).toEqual([])
  })
})

describe("categories", () => {
  it("files a post under this site's categories only", async () => {
    const post = await createPost(alpha, { title: "Filed" }, database)
    const mine = await createCategory(alpha, { name: "Bakeries" }, database)
    const theirs = await createCategory(beta, { name: "Cafes" }, database)

    await setContentCategories(
      alpha,
      POST_CONTENT_TYPE,
      post.id,
      [mine.id, theirs.id],
      database
    )
    expect(
      await categoryIdsFor(alpha, POST_CONTENT_TYPE, post.id, database)
    ).toEqual([mine.id])

    await setContentCategories(alpha, POST_CONTENT_TYPE, post.id, [], database)
    expect(
      await categoryIdsFor(alpha, POST_CONTENT_TYPE, post.id, database)
    ).toEqual([])
  })

  it("never changes a category's listing count", async () => {
    const bakeries = await createCategory(alpha, { name: "Bakeries" }, database)
    const listing = await createListing(alpha, { title: "Blackbird" }, database)
    await setListingCategories(alpha, listing.id, [bakeries.id], null, database)
    const post = await createPost(alpha, { title: "Best bakeries" }, database)
    await setContentCategories(
      alpha,
      POST_CONTENT_TYPE,
      post.id,
      [bakeries.id],
      database
    )

    const [category] = await listCategories(alpha, database)
    expect(category?.listingCount).toBe(1)
    // Deleting the category warns about both, counted separately.
    expect(await categoryDeleteImpact(alpha, bakeries.id, database)).toEqual({
      children: 0,
      listings: 1,
      posts: 1,
      events: 0,
      people: 0,
      trackerPlaces: 0,
    })
  })

  it("removes a deleted post's category rows with it", async () => {
    const bakeries = await createCategory(alpha, { name: "Bakeries" }, database)
    const post = await createPost(alpha, { title: "Short lived" }, database)
    await setContentCategories(
      alpha,
      POST_CONTENT_TYPE,
      post.id,
      [bakeries.id],
      database
    )

    expect(await deletePosts(alpha, [post.id, "missing"], database)).toEqual({
      done: [post.id],
      kept: ["missing"],
    })
    expect(
      await database
        .select()
        .from(categoryRelationships)
        .where(eq(categoryRelationships.contentType, POST_CONTENT_TYPE))
    ).toEqual([])
  })

  it("will not delete another site's post", async () => {
    const post = await createPost(beta, { title: "Beta's" }, database)
    expect(await deletePosts(alpha, [post.id], database)).toEqual({
      done: [],
      kept: [post.id],
    })
    expect(await findPostContent(beta, post.id, database)).not.toBeNull()
  })
})
