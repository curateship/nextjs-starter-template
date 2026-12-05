import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { accountEngagement, readAccountInput } from "@/lib/content-app/ig-tracker/ig-tally"
import { uuid } from "@/server/auth/security"
import { listIgTallies, loadIgTally, startIgTallies } from "@/server/content-app/ig-tracker/tallies"
import { readTiktokList, TIKTOK_BLOCKED_NO_PHONE, tiktokTrackerTick } from "@/server/content-app/ig-tracker/tiktok-read"
import { contentIgTallies, contentIgTallyPosts } from "@/server/content-app/schema"
import { promoPhones } from "@/server/phones/schema"
import { promoAccounts, promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

const AT = new Date("2099-01-08T12:00:00Z")

/** yt-dlp's `--flat-playlist -J` for an account, trimmed to what the reader uses: `count` videos, newest first. */
function listing(count: number): string {
  return JSON.stringify({
    id: "MS4wLjABAAAA",
    title: "deskstretch",
    entries: Array.from({ length: count }, (_, index) => ({
      id: `771410361669666${String(index).padStart(4, "0")}`,
      title: `Video ${index}`,
      description: `Stretch number ${index} #desk`,
      channel: "Desk Stretch",
      view_count: 10_000 + index * 100,
      like_count: 500,
      comment_count: 50,
      timestamp: Math.round(AT.getTime() / 1000) - index * 86_400,
      duration: 30,
      track: index % 2 ? "original sound" : "Calm Loop",
      artists: ["Lo Fi Co"],
      thumbnails: [{ id: "cover", url: `https://p16.tiktokcdn.com/${index}.jpg` }],
    })),
  })
}

describe("TikTok Account Tracker (Features task Part 3)", () => {
  let client: PGlite
  let db: TestDatabase
  let ownerId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    ownerId = (await insertUser(db, { role: "admin" })).id
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(AT)
  })

  afterEach(async () => {
    vi.useRealTimers()
    await client.close()
  })

  async function tiktokTally(handle = "deskstretch") {
    const made = await startIgTallies(ownerId, { text: `@${handle}`, projectId: null, network: "tiktok" }, db, AT)
    return made.id as string
  }

  it("reads a pasted @handle with yt-dlp on the worker's tick and writes it as a run", async () => {
    const id = await tiktokTally()
    const asked: string[][] = []
    const read = await tiktokTrackerTick(AT, db, async (args) => {
      asked.push(args)
      return listing(100)
    })
    await read
    expect(asked[0]).toContain("https://www.tiktok.com/@deskstretch")
    expect(asked[0].slice(asked[0].indexOf("--playlist-start"), asked[0].indexOf("--playlist-start") + 4)).toEqual(["--playlist-start", "1", "--playlist-end", "100"])
    const view = await loadIgTally(ownerId, id, db, AT)
    expect(view.network).toBe("tiktok")
    expect(view.posts).toHaveLength(100)
    expect(view.runs).toHaveLength(1)
    expect(view.name).toBe("Desk Stretch")
    expect(view.reading).toBe(false)
    // A full page means more are older: filling in starts after the 100th.
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row.fillCursor).toBe("100")
    expect(row.readKind).toBeNull()
  })

  it("keeps TikTok's tallies off IG Account Tracker's list, and each network's sample apart", async () => {
    await tiktokTally()
    const tiktok = await listIgTallies(ownerId, db, "tiktok")
    const instagram = await listIgTallies(ownerId, db, "instagram")
    expect(tiktok.every((row) => row.network === "tiktok")).toBe(true)
    expect(instagram.every((row) => row.network === "instagram")).toBe(true)
    expect(tiktok.filter((row) => row.isSample)).toHaveLength(1)
    expect(instagram.filter((row) => row.isSample)).toHaveLength(1)
  })

  it("says plainly when TikTok refuses the server and there is no TikTok account on a phone", async () => {
    const id = await tiktokTally()
    await (await tiktokTrackerTick(AT, db, async () => Promise.reject(new Error("ERROR: [TikTok] deskstretch: Unable to extract secondary user ID"))))
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row.readError).toBe(TIKTOK_BLOCKED_NO_PHONE)
    expect(row.readKind).toBeNull()
  })

  it("hands a refused read to a TikTok account's phone", async () => {
    const phoneId = uuid()
    await db.insert(promoPhones).values({ id: phoneId, userId: ownerId, name: "Pixel" })
    const accountId = uuid()
    await db.insert(promoAccounts).values({ id: accountId, userId: ownerId, platform: "tiktok", handle: "mine", phoneId })
    const id = await tiktokTally()
    await (await tiktokTrackerTick(AT, db, async () => Promise.reject(new Error("ERROR: [TikTok] deskstretch: HTTP Error 403: Forbidden"))))
    const [job] = await db.select().from(promoJobs).where(eq(promoJobs.kind, "tiktok_account"))
    expect(job.payload).toMatchObject({ accountId, tallyId: id, kind: "first" })
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row.readJobId).toBe(job.id)
    expect((await loadIgTally(ownerId, id, db, AT)).reading).toBe(true)
  })

  it("says so when TikTok has no such account", async () => {
    const id = await tiktokTally("gone.account")
    await (await tiktokTrackerTick(AT, db, async () => Promise.reject(new Error("ERROR: [TikTok] gone.account: HTTP Error 404: Not Found"))))
    const [row] = await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id))
    expect(row.readError).toBe("TikTok has no account at @gone.account. Check the handle and tally it again.")
    expect(await db.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.tallyId, id))).toHaveLength(0)
  })
})

describe("TikTok's words and sums", () => {
  it("reads a handle, a profile link, and refuses a video link", () => {
    expect(readAccountInput("@Desk.Stretch", "tiktok")).toEqual({ handle: "desk.stretch" })
    expect(readAccountInput("https://www.tiktok.com/@deskstretch?lang=en", "tiktok")).toEqual({ handle: "deskstretch" })
    expect(readAccountInput("tiktok.com/@deskstretch/video/7714103616696667423", "tiktok")).toHaveProperty("refused")
    expect(readAccountInput("instagram.com/deskstretch", "tiktok")).toHaveProperty("refused")
  })

  it("counts engagement over views, since a read never sees TikTok's followers", () => {
    const posts = [
      { likes: 90, comments: 10, plays: 1_000 },
      { likes: 0, comments: 0, plays: 1_000 },
    ]
    expect(accountEngagement(posts, { network: "tiktok", followers: null })).toBe(5)
  })

  it("keeps an original sound as the account's own and a named track as a sound", () => {
    const { posts } = readTiktokList(listing(2))
    expect(posts[0]).toMatchObject({ kind: "reel", soundName: "Calm Loop", soundOriginal: false, plays: 10_000, durationSeconds: 30 })
    expect(posts[1]).toMatchObject({ soundName: null, soundOriginal: true })
  })
})
