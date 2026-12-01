import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { now, uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { createViralProject } from "@/server/viral/test-support"
import { onPromoAddress, } from "@/server/viral/promo-link"
import { readCallBody } from "@/server/viral/video-link"
import { applyPromoPosted, listVaultPosts, promoPostedShape, sendPromoPost, writePromoPost } from "@/server/viral/promo-posts"
import { viralPromoSends, viralVaultItems } from "@/server/viral/schema"
import { savePromoApiKey, savePromoUrl } from "@/server/viral/settings"

/**
 * The link with Promo, Viral's side (features task parts 11 to 14, 20 and
 * 21), with Promo and Gemini stubbed: reads and their answers, the thread
 * read, writing and sending a post, and Promo's news about a posted idea.
 */

vi.mock("@/server/auth/encryption", () => ({
  encryptSecret: (value: string) => `enc:${value}`,
  decryptSecret: (value: string) => value.replace(/^enc:/, ""),
}))

const writer = vi.hoisted(() => ({ answer: { title: "", pieces: ["Dinner in 10 minutes, for dads."] } as unknown, calls: [] as unknown[] }))
vi.mock("@/server/viral/writer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/viral/writer")>()),
  askWriter: async (input: unknown) => {
    writer.calls.push(input)
    return writer.answer
  },
}))

const PROMO = "http://promo.test"
const KEY = "pvr_test_key_for_viral_links_000000000000000000"

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser
let projectId: string

/** Answers each path with its JSON, recording every call. */
function fakePromo(answers: Record<string, { status?: number; body: unknown }>) {
  const calls: { url: string; body: unknown; auth: string | null }[] = []
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth: new Headers(init?.headers).get("authorization") })
    const path = url.slice(PROMO.length).split("?")[0]!
    const match = Object.entries(answers).find(([key]) => path === key || (key.endsWith("*") && path.startsWith(key.slice(0, -1))))
    if (!match) return Response.json({ error: "no" }, { status: 404 })
    return Response.json(match[1].body, { status: match[1].status ?? 200 })
  }) as unknown as typeof fetch
  return { fetchImpl, calls }
}

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
  projectId = (await createViralProject(user.id, { name: "Meal prep", description: "", keywords: [], folderId: null })).id
  await savePromoUrl(PROMO)
  await savePromoApiKey(KEY, user.id)
  writer.calls = []
  writer.answer = { title: "", pieces: ["Dinner in 10 minutes, for dads."] }
})

afterEach(async () => {
  await client.close()
})

async function vaultItem(status: "idea" | "posted" = "idea") {
  const at = now()
  const id = uuid()
  await database.insert(viralVaultItems).values({
    id,
    ownerId: user.id,
    projectId,
    platform: "youtube",
    platformVideoId: `v-${id}`,
    sourceUrl: "https://www.youtube.com/shorts/abc",
    title: "Meal prep in 10",
    stats: { views: 400_000, likes: null, comments: null, subscribers: null, durationSeconds: 30, postedAt: null, score: null, outlier: null },
    analysisTopic: "busy dads",
    analysis: {
      whyItWorks: { hook: "h", parts: [], whySpread: "w" },
      script: [{ role: "hook", seconds: 3, words: "Dads, listen" }],
      ideas: [],
      title: { title: "Dinner in 10", caption: "Quick", hashtags: ["#mealprep"] },
    },
    notes: "Film Sunday",
    status,
    createdAt: at,
    updatedAt: at,
  })
  return id
}

describe("Write a post for Promo", () => {
  it("writes an X post, metered under its own name for the idea's project", async () => {
    const itemId = await vaultItem()
    const written = await writePromoPost(user.id, itemId, "x")
    expect(written).toMatchObject({ network: "x", pieces: ["Dinner in 10 minutes, for dads."], status: "written", draftUrl: null })
    expect(writer.calls[0]).toMatchObject({ feature: "viral_promo_post", metadata: { vaultItemId: itemId, network: "x" } })
  })

  it("refuses words longer than the network takes", async () => {
    const itemId = await vaultItem()
    writer.answer = { title: "", pieces: ["x".repeat(281)] }
    await expect(writePromoPost(user.id, itemId, "x")).rejects.toThrow("It is 281 characters, and X takes 280. Press Write again.")
    writer.answer = { title: "", pieces: ["one", "two"] }
    await expect(writePromoPost(user.id, itemId, "linkedin")).rejects.toThrow("LinkedIn takes one post.")
  })

  it("sends a written post to Promo as a draft, keeping only a draft link on Promo's address", async () => {
    const itemId = await vaultItem()
    const written = await writePromoPost(user.id, itemId, "x")
    const promo = fakePromo({ "/api/connect/viral/posts": { body: { draftId: "d1", draftUrl: `${PROMO}/admin/projects/p1?network=x&tab=posts&open=r1` } } })
    const sent = await sendPromoPost(user.id, { sendId: written.id, promoProjectId: "p1", title: "", pieces: ["Edited words"] }, promo.fetchImpl)
    expect(promo.calls[0]!.body).toEqual({ sendId: written.id, projectId: "p1", network: "x", ideaId: itemId, pieces: ["Edited words"], title: "" })
    expect(sent).toMatchObject({ status: "sent", pieces: ["Edited words"], draftUrl: `${PROMO}/admin/projects/p1?network=x&tab=posts&open=r1` })
    await expect(sendPromoPost(user.id, { sendId: written.id, promoProjectId: "p1", title: "", pieces: ["Again"] }, promo.fetchImpl)).rejects.toThrow(
      "That post is in Promote already."
    )

    const other = await writePromoPost(user.id, itemId, "x")
    const elsewhere = fakePromo({ "/api/connect/viral/posts": { body: { draftId: "d2", draftUrl: "https://evil.example/draft" } } })
    expect((await sendPromoPost(user.id, { sendId: other.id, promoProjectId: "p1", title: "", pieces: ["Hi"] }, elsewhere.fetchImpl)).draftUrl).toBeNull()
  })

  it("keeps Promo's refusal on a failed send, and lets it be sent again", async () => {
    const itemId = await vaultItem()
    writer.answer = { title: "Dinner in 10", pieces: ["Body"] }
    const written = await writePromoPost(user.id, itemId, "reddit")
    const refused = fakePromo({ "/api/connect/viral/posts": { status: 404, body: { error: "That Promo project is not there any more. Pick another one." } } })
    await expect(sendPromoPost(user.id, { sendId: written.id, promoProjectId: "gone", title: "Dinner in 10", pieces: ["Body"] }, refused.fetchImpl)).rejects.toThrow(
      "That Promo project is not there any more."
    )
    const [row] = await database.select().from(viralPromoSends)
    expect(row).toMatchObject({ status: "failed", error: "That Promo project is not there any more. Pick another one." })
    const ok = fakePromo({ "/api/connect/viral/posts": { body: { draftId: "d1", draftUrl: `${PROMO}/admin/projects/p2?network=reddit&newPost=d1` } } })
    expect(await sendPromoPost(user.id, { sendId: written.id, promoProjectId: "p2", title: "Dinner in 10", pieces: ["Body"] }, ok.fetchImpl)).toMatchObject({ status: "sent" })
  })

  it("never sends a Threads post, because Promo has no Threads", async () => {
    const itemId = await vaultItem()
    const written = await writePromoPost(user.id, itemId, "threads")
    await expect(sendPromoPost(user.id, { sendId: written.id, promoProjectId: "p1", title: "", pieces: ["Hi"] }, fakePromo({}).fetchImpl)).rejects.toThrow(
      "Promote has no Threads"
    )
  })
})

describe("How your version did", () => {
  const posted = (ideaId: string, views: number | null) => ({
    type: "posted" as const,
    ideaId,
    postKey: "x:row-1",
    network: "x",
    url: "https://x.com/me/status/9",
    views,
    likes: 10,
    comments: 2,
    postedAt: "2026-11-04T10:00:00.000Z",
  })

  it("turns the idea Posted and keeps your views, updated by a later report", async () => {
    const itemId = await vaultItem()
    expect(await applyPromoPosted(user.id, posted(itemId, 0))).toEqual({ ok: true, status: "kept" })
    const [item] = await database.select({ status: viralVaultItems.status }).from(viralVaultItems).where(eq(viralVaultItems.id, itemId))
    expect(item!.status).toBe("posted")
    await applyPromoPosted(user.id, posted(itemId, 12_000))
    const posts = await listVaultPosts(user.id, itemId)
    expect(posts).toHaveLength(1)
    expect(posts[0]).toMatchObject({ network: "x", views: 12_000, url: "https://x.com/me/status/9" })
  })

  it("keeps a Reddit post's upvotes and comments, never views, and turns the idea Posted", async () => {
    const itemId = await vaultItem()
    const reddit = { ...posted(itemId, 5), postKey: "reddit:row-2", network: "reddit", url: "https://www.reddit.com/r/mealprep/comments/new/dinner/", likes: 900, comments: 41 }
    expect(await applyPromoPosted(user.id, reddit)).toEqual({ ok: true, status: "kept" })
    const [item] = await database.select({ status: viralVaultItems.status }).from(viralVaultItems).where(eq(viralVaultItems.id, itemId))
    expect(item!.status).toBe("posted")
    expect(await listVaultPosts(user.id, itemId)).toEqual([
      expect.objectContaining({ network: "reddit", url: reddit.url, views: null, likes: 900, comments: 41 }),
    ])
  })

  it("takes a Reddit post Promo reports with no numbers, as it does today", async () => {
    const itemId = await vaultItem()
    const reddit = { ...posted(itemId, null), postKey: "reddit:row-3", network: "reddit", url: "https://www.reddit.com/r/mealprep/comments/new/dinner/", likes: null, comments: null }
    expect(promoPostedShape.parse(reddit)).toEqual(reddit)
    expect(await applyPromoPosted(user.id, reddit)).toEqual({ ok: true, status: "kept" })
    expect(await listVaultPosts(user.id, itemId)).toEqual([expect.objectContaining({ network: "reddit", likes: null, comments: null })])
  })

  it("never touches another person's idea, whoever the key belongs to", async () => {
    const itemId = await vaultItem()
    const other = await insertUser(database, { email: "other@example.test" })
    expect(await applyPromoPosted(other.id, posted(itemId, 9))).toEqual({ ok: true, status: "gone" })
    const [item] = await database.select({ status: viralVaultItems.status }).from(viralVaultItems).where(eq(viralVaultItems.id, itemId))
    expect(item!.status).toBe("idea")
    expect(await listVaultPosts(user.id, itemId)).toHaveLength(0)
  })

  it("answers gone for an idea no longer in the vault", async () => {
    expect(await applyPromoPosted(user.id, posted("not-there", 5))).toEqual({ ok: true, status: "gone" })
  })

  it("keeps a link only on Promo's own address", () => {
    expect(onPromoAddress(PROMO, `${PROMO}/admin/projects/1`)).toBe(true)
    expect(onPromoAddress(PROMO, "https://evil.example/admin")).toBe(false)
    expect(onPromoAddress("", `${PROMO}/x`)).toBe(false)
  })
})

describe("the body of a call from Promo or Video", () => {
  const call = (body: string, headers: Record<string, string> = {}) =>
    new Request("http://viral.test/api/connect/promo/events", { method: "POST", body, headers })

  it("is refused by its real length, whatever content-length claims", async () => {
    const big = JSON.stringify({ text: "x".repeat(100) })
    expect(await readCallBody(call(big), 50)).toEqual({ tooLarge: true })
    expect(await readCallBody(call(big, { "content-length": "not a number" }), 500)).toEqual({ tooLarge: true })
  })

  it("reads JSON, and anything else as null", async () => {
    expect(await readCallBody(call('{"ok":1}'), 50)).toEqual({ tooLarge: false, body: { ok: 1 } })
    expect(await readCallBody(call("not json"), 50)).toEqual({ tooLarge: false, body: null })
  })
})
