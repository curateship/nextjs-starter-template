import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { frontPageRowPosts } from "@/server/posts/cards"
import { createPost, findPostContent } from "@/server/posts/posts"
import { readPublicPost } from "@/server/posts/public"
import { postListSitemapEntries, readPublicSeries } from "@/server/posts/public-lists"
import { setPostsStatus } from "@/server/posts/publishing"
import {
  addPostsToSeries,
  createPostSeries,
  deletePostSeries,
  duplicatePostSeries,
  findSeriesForEdit,
  orderSeriesPosts,
  takePostOutOfSeries,
} from "@/server/posts/series"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** A post is in one series at most, a reader meets only its published parts, and deleting one keeps its posts. */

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

async function part(title: string, up = true) {
  const { id } = await createPost(site.id, { title }, database)
  if (up) await setPostsStatus(site.id, [id], "published", database)
  return id
}

describe("a series", () => {
  it("numbers its published parts in the dragged order, and links them", async () => {
    const { id } = await createPostSeries(site.id, { title: "24 hours in Toronto" }, database)
    const [one, draft, two] = [await part("Morning"), await part("Noon", false), await part("Night")]
    await addPostsToSeries(site.id, id, [two, draft, one], {}, database)
    await orderSeriesPosts(site.id, id, [one, draft, two], database)
    expect((await findSeriesForEdit(site.id, id, database))?.posts.map((post) => post.title)).toEqual([
      "Morning",
      "Noon",
      "Night",
    ])
    const page = await readPublicSeries(site, "24-hours-in-toronto", database)
    expect(page?.posts.map((post) => post.title)).toEqual(["Morning", "Night"])
    const night = await readPublicPost(site, "night", database)
    expect(night?.series).toEqual({ title: "24 hours in Toronto", slug: "24-hours-in-toronto", part: 2, of: 2 })
    expect(night?.previous?.title).toBe("Morning")
    expect(night?.next).toBeNull()
    expect(
      (await frontPageRowPosts(site.id, 6, { from: "series", seriesId: id }, database)).map((post) => post.title)
    ).toEqual(["Morning", "Night"])
    expect((await postListSitemapEntries(site.id, database)).map((entry) => entry.path)).toEqual([
      "/posts/series/24-hours-in-toronto",
    ])
  })

  it("asks before taking a post from another series", async () => {
    const a = await createPostSeries(site.id, { title: "A" }, database)
    const b = await createPostSeries(site.id, { title: "B" }, database)
    const post = await part("Morning")
    await addPostsToSeries(site.id, a.id, [post], {}, database)
    expect(await addPostsToSeries(site.id, b.id, [post], {}, database)).toEqual({
      kind: "asks",
      series: "B",
      moving: [{ title: "Morning", from: "A" }],
    })
    expect((await findPostContent(site.id, post, database))?.post.seriesId).toBe(a.id)
    await addPostsToSeries(site.id, b.id, [post], { agreed: true }, database)
    expect((await findPostContent(site.id, post, database))?.post.seriesId).toBe(b.id)
    await takePostOutOfSeries(site.id, post, database)
    expect((await findPostContent(site.id, post, database))?.post.seriesId).toBeNull()
  })

  it("has no page while nothing in it is published, copies without posts, and leaves posts alone when deleted", async () => {
    const { id } = await createPostSeries(site.id, { title: "Quiet" }, database)
    const draft = await part("Later", false)
    await addPostsToSeries(site.id, id, [draft], {}, database)
    expect(await readPublicSeries(site, "quiet", database)).toBeNull()
    expect(await postListSitemapEntries(site.id, database)).toEqual([])
    const copy = await duplicatePostSeries(site.id, id, database)
    expect((await findSeriesForEdit(site.id, copy.id, database))?.posts).toEqual([])
    await deletePostSeries(site.id, [id], database)
    expect((await findPostContent(site.id, draft, database))?.post).toMatchObject({ title: "Later", seriesId: null })
  })

  it("belongs to one site", async () => {
    const { id } = await createPostSeries(site.id, { title: "Mine" }, database)
    const theirs = await createPost(other, { title: "Theirs" }, database)
    expect(await findSeriesForEdit(other, id, database)).toBeNull()
    await expect(addPostsToSeries(site.id, id, [theirs.id], {}, database)).rejects.toThrow()
    expect((await deletePostSeries(other, [id], database)).done).toEqual([])
  })
})
