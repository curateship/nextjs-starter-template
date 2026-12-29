import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { PGlite } from "@electric-sql/pglite"
import { eq, sql } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { cleanPostDocument } from "@/lib/posts/post-blocks"
import { createListing, updateListing } from "@/server/directory/listings"
import { listingRecordFacts } from "@/server/directory/listings-dashboard"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { saveDirectoryMapDisplayKey, saveDirectoryMapEnabled } from "@/server/directory/settings"
import { createPost } from "@/server/posts/posts"
import { readPostPreview } from "@/server/posts/preview"
import { readPublicPost } from "@/server/posts/public"
import { savePostContent, setPostsStatus } from "@/server/posts/publishing"
import { postAddresses, sitePosts } from "@/server/posts/schema"
import { savePostSettings } from "@/server/posts/settings"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** What Guides had and posts took over: a map of the places, and the guides themselves. */

// The map key is kept encrypted, as public-map.test.ts sets it up.
const ENCRYPTION_ENV = "CUSTOM_SHELL_SECRET_ENCRYPTION_KEY"
const originalSecret = process.env[ENCRYPTION_ENV]

let client: PGlite
let database: TestDatabase
let site: VisitorSite

beforeEach(async () => {
  process.env[ENCRYPTION_ENV] = "test-secret-any-string-works"
  resetPublicDirectoryCacheForTests()
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  const alpha = await insertWorkspace(database, { name: "Alpha" })
  site = { id: alpha.id, name: alpha.name, url: "https://alpha.example.com" }
})

afterEach(async () => {
  if (originalSecret === undefined) delete process.env[ENCRYPTION_ENV]
  else process.env[ENCRYPTION_ENV] = originalSecret
  resetPublicDirectoryCacheForTests()
  await client.close()
})

async function placed(title: string, latitude: number | null, longitude: number | null) {
  const { id } = await createListing(site.id, { title }, database)
  await updateListing(site.id, id, { latitude, longitude, status: "published" }, database)
  return id
}

async function post(title: string, listingIds: string[]) {
  const { id } = await createPost(site.id, { title }, database)
  const content = listingIds.map((listingId) => ({ type: "listingCard", attrs: { listingId } }))
  await savePostContent(site.id, id, { body: cleanPostDocument({ type: "doc", content }) }, database)
  await setPostsStatus(site.id, [id], "published", database)
  return id
}

const slugs = (rows: { slug: string }[] = []) => rows.map((row) => row.slug)

describe("the map of a post's places", () => {
  it("pins the ones with a place, in the post's order, only while the map is on, has a key and is wanted", async () => {
    const north = await placed("North", 43.7, -79.4)
    const nowhere = await placed("Nowhere", null, null)
    const south = await placed("South", 43.6, -79.38)
    const id = await post("Mapped", [south, nowhere, north])

    // Off, and then on with no key: no map either way, and no coordinates handed out.
    const off = await readPublicPost(site, "mapped", database)
    expect(off?.map).toBeNull()
    expect(JSON.stringify(off)).not.toContain("43.6")
    await saveDirectoryMapEnabled(site.id, true, database)
    const noKey = await readPublicPost(site, "mapped", database)
    expect(noKey?.map).toBeNull()
    expect(JSON.stringify(noKey)).not.toContain("43.6")

    await saveDirectoryMapDisplayKey(site.id, "not-a-real-key-1234", database)
    const page = await readPublicPost(site, "mapped", database)
    expect(page?.map?.apiKey).toBe("not-a-real-key-1234")
    expect(slugs(page?.map?.pins)).toEqual(["south", "north"])
    expect(page?.map?.pins[0]).toMatchObject({ latitude: 43.6, longitude: -79.38 })
    expect(slugs((await readPostPreview(site.id, id, database))?.map?.pins)).toEqual(["south", "north"])

    await savePostSettings(site.id, { extras: { map: false } }, database)
    resetPublicDirectoryCacheForTests()
    expect((await readPublicPost(site, "mapped", database))?.map).toBeNull()
  })

  it("draws none with fewer than two places on it", async () => {
    await post("Thin", [await placed("One", 43.7, -79.4), await placed("No place", null, null)])
    await saveDirectoryMapEnabled(site.id, true, database)
    await saveDirectoryMapDisplayKey(site.id, "not-a-real-key-1234", database)
    expect((await readPublicPost(site, "thin", database))?.map).toBeNull()
  })
})

it("names the posts a listing's card is in, with the tab each is on", async () => {
  const place = await placed("Pai", 43.7, -79.4)
  const other = await placed("Other", 43.7, -79.4)
  const up = await post("Best Thai", [place])
  await post("Elsewhere", [other])
  const { id: draft } = await createPost(site.id, { title: "Late food", stage: "ready" }, database)
  await savePostContent(site.id, draft, { body: cleanPostDocument({ type: "doc", content: [{ type: "listingCard", attrs: { listingId: place } }] }) }, database)
  expect((await listingRecordFacts(site.id, place, database)).posts).toEqual([
    { id: up, title: "Best Thai", tab: undefined },
    { id: draft, title: "Late food", tab: "ready" },
  ])
})

describe("migration 0186", () => {
  const migration = (name: string) => readFileSync(resolve(process.cwd(), "drizzle", name), "utf8")

  it("keeps each guide as a post readers can't see yet, with its places in order", async () => {
    // Back to how it was the day before: the guide tables, and the forwards that named guides.
    await client.exec(migration("0130_cms_guides.sql"))
    const first = await placed("First", null, null)
    const second = await placed("Second", null, null)
    const taken = await createPost(site.id, { title: "Best brunch" }, database)
    const long = `Nine places. Book ahead.\n\n${"Worth it. ".repeat(40)}`
    const guide = (id: string, title: string, slug: string, intro: string, status: string) =>
      database.execute(sql`
        INSERT INTO directory_guides (id, workspace_id, title, slug, intro, status, published_at, created_at, updated_at)
        VALUES (${id}, ${site.id}, ${title}, ${slug}, ${intro}, ${status}, now(), now(), now())`)
    await guide("aaaaaaaa-1", "Best brunch", "best-brunch", "Two sentences. That fit.", "published")
    await guide("bbbbbbbb-2", "Patios", "patios", long, "draft")
    await database.execute(sql`
      INSERT INTO directory_guide_items (id, guide_id, listing_id, position)
      VALUES ('i1', 'aaaaaaaa-1', ${second}, 0), ('i2', 'aaaaaaaa-1', ${first}, 1)`)

    await client.exec(migration("0186_cms_guides_into_posts.sql"))

    const [brunch] = await database.select().from(sitePosts).where(eq(sitePosts.id, "aaaaaaaa-1"))
    expect(brunch).toMatchObject({
      status: "draft",
      stage: "ready",
      slug: "best-brunch-aaaaaaaa",
      summary: "Two sentences. That fit.",
      listingIds: [second, first],
    })
    expect(cleanPostDocument(brunch!.body)).toEqual(brunch!.body)
    const [patios] = await database.select().from(sitePosts).where(eq(sitePosts.id, "bbbbbbbb-2"))
    expect(patios).toMatchObject({ status: "draft", stage: "writing", slug: "patios", summary: "", firstSentence: "Nine places.", listingIds: [] })
    expect((patios!.body as { content: unknown[] }).content).toHaveLength(2)
    expect(cleanPostDocument(patios!.body)).toEqual(patios!.body)
    expect(patios!.kindId).toBe(brunch!.kindId)
    expect(brunch!.kindId).not.toBeNull()
    const held = await database.select({ postId: postAddresses.postId, slug: postAddresses.slug }).from(postAddresses)
    expect(held).toEqual(
      expect.arrayContaining([
        { postId: taken.id, slug: "best-brunch" },
        { postId: "aaaaaaaa-1", slug: "best-brunch-aaaaaaaa" },
        { postId: "bbbbbbbb-2", slug: "patios" },
      ])
    )
    await expect(database.execute(sql`SELECT 1 FROM directory_guides`)).rejects.toThrow()
  })
})
