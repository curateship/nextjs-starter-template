import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { templateHeadings } from "@/lib/posts/post-templates"
import type { VisitorSite } from "@/server/directory/public"
import { resetPublicDirectoryCacheForTests } from "@/server/directory/public-cache"
import { postChoicesByIds, searchPublishedPosts } from "@/server/posts/choices"
import { createPostKind, listPostKinds } from "@/server/posts/kinds"
import {
  createPostTemplate,
  deletePostTemplate,
  duplicatePostTemplate,
  findPostTemplate,
  listPostTemplates,
  savePostAsTemplate,
  updatePostTemplate,
} from "@/server/posts/templates"
import { createPost, listPosts } from "@/server/posts/posts"
import { postSuggestions } from "@/server/posts/public"
import { savePostContent, setPostsStatus } from "@/server/posts/publishing"
import { readPostSettings, savePostSettings } from "@/server/posts/settings"
import { copyPostSetup } from "@/server/posts/setup-copy"
import { postShareImageResponse } from "@/server/posts/share-image"
import { createTestDatabase, insertWorkspace, type TestDatabase } from "@/server/test-support"

/** What a site sets up around its posts, and the small lists that find one. */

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

const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] })

async function post(title: string, up = true) {
  const { id } = await createPost(site.id, { title }, database)
  if (up) await setPostsStatus(site.id, [id], "published", database)
  return id
}

describe("a template", () => {
  it("keeps the words as last typed, and leaves the places and pictures behind", async () => {
    const id = await post("Pizza")
    await savePostContent(
      site.id,
      id,
      {
        body: {
          type: "doc",
          content: [
            heading("The first place"),
            { type: "listingCard", attrs: { listingId: "0b0f5a1e-1111-4111-8111-111111111111" } },
            { type: "postImage", attrs: { url: "https://media.test/a.jpg", alt: "", caption: "" } },
            line("Why it is here."),
          ],
        },
      },
      database
    )

    const saved = await savePostAsTemplate(site.id, id, " List of places ", database)
    const template = await findPostTemplate(site.id, saved.id, database)
    expect(template).toMatchObject({ name: "List of places" })
    expect(template!.body.content?.map((block) => block.type)).toEqual(["heading", "paragraph"])
    expect(templateHeadings(template!.body)).toEqual(["The first place"])
  })

  it("is copied, renamed and deleted, and belongs to one site", async () => {
    const { id } = await createPostTemplate(site.id, { name: "Interview", body: { type: "doc", content: [heading("Who")] } }, database)
    await duplicatePostTemplate(site.id, id, database)
    await updatePostTemplate(site.id, id, { name: "Long interview" }, database)
    expect((await listPostTemplates(site.id, database)).map((template) => template.name)).toEqual(["Long interview", "Interview (copy)"])

    expect(await findPostTemplate(other, id, database)).toBeNull()
    await expect(updatePostTemplate(other, id, { name: "Mine" }, database)).rejects.toThrow("no longer exists")
    await expect(deletePostTemplate(other, id, database)).rejects.toThrow("no longer exists")
    await expect(createPostTemplate(site.id, { name: "  " }, database)).rejects.toThrow("needs a name")

    await deletePostTemplate(site.id, id, database)
    expect(await listPostTemplates(site.id, database)).toHaveLength(1)
  })
})

describe("a copied site", () => {
  it("starts with the kinds, templates and settings, and no posts", async () => {
    await post("Pizza")
    await createPostKind(site.id, { name: "Guides", color: "green" }, database)
    await createPostTemplate(site.id, { name: "Interview" }, database)
    await savePostSettings(site.id, { pageName: "Stories", extras: { share: false } }, database)

    await copyPostSetup(site.id, other, database)

    expect((await listPostKinds(other, database)).map((kind) => kind.name)).toEqual(["Guides"])
    expect((await listPostTemplates(other, database)).map((template) => template.name)).toEqual(["Interview"])
    expect(await readPostSettings(other, database)).toMatchObject({ pageName: "Stories", extras: { share: false, places: true } })
    expect((await listPosts(other, {}, database)).total).toBe(0)
  })
})

describe("finding a post", () => {
  it("offers a home page row the published ones, and says when a picked one came down", async () => {
    const pizza = await post("Pizza at night")
    const tacos = await post("Tacos")
    await post("Pizza draft", false)

    expect((await searchPublishedPosts(site.id, " pizza ", database)).map((each) => each.title)).toEqual(["Pizza at night"])
    expect(await searchPublishedPosts(other, "pizza", database)).toEqual([])

    await setPostsStatus(site.id, [tacos], "draft", database)
    const picked = await postChoicesByIds(site.id, [tacos, "gone", pizza], database)
    expect(picked.map((each) => [each.title, each.stage])).toEqual([
      ["Tacos", "ready"],
      ["Pizza at night", "published"],
    ])
    expect(await postChoicesByIds(other, [pizza], database)).toEqual([])
  })

  it("suggests published posts by title before the ones that only mention it", async () => {
    const mention = await post("Late kitchens")
    await savePostContent(site.id, mention, { summary: "Mostly pizza." }, database)
    await setPostsStatus(site.id, [mention], "draft", database)
    await setPostsStatus(site.id, [mention], "published", database)
    await post("Pizza at night")
    await post("Pizza draft", false)
    resetPublicDirectoryCacheForTests()

    expect((await postSuggestions(site.id, "pizza", database)).map((each) => each.title)).toEqual(["Pizza at night", "Late kitchens"])
    expect(await postSuggestions(site.id, "  ", database)).toEqual([])
  })
})

describe("the picture for sharing a post", () => {
  const ask = (slug: string, path = `/posts/share-image/${slug}`) =>
    postShareImageResponse({
      request: new Request(`https://alpha.example.com${path}`),
      site,
      slug,
      requestAddress: "203.0.113.8",
      database,
      limit: vi.fn(async () => {}),
    })

  it("has a published post's title on it, and none for a draft", async () => {
    await post("Tacos <worth> it")
    await post("Secret soup", false)

    const first = await ask("tacos-worth-it")
    const drawn = first.status === 302 ? await ask("tacos-worth-it", first.headers.get("location")!) : first
    expect(drawn.status).toBe(200)
    const picture = await drawn.text()
    expect(picture).toContain("Tacos &lt;worth&gt; it")
    expect(picture).not.toContain("<worth>")
    expect((await ask("secret-soup")).status).toBe(404)
  })
})
