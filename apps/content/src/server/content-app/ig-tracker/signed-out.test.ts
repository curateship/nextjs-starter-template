import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import type { ThroughAnswer } from "@/server/browser/proxy-probe"
import { createProfile } from "@/server/browser/profiles"
import { promoProxies } from "@/server/browser/schema"
import { addIgReader } from "@/server/content-app/ig-research/readers"
import { contentIgSettings, contentIgTallies, contentIgTallyPosts } from "@/server/content-app/schema"
import { setDbForTests } from "@/server/db"
import { promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { igTrackerTick } from "./schedule"
import { claimSignedOutRead } from "./signed-out"
import type { WalkFetch, WalkPage } from "./signed-out-walk"
import { readSignedOutSettings, saveSignedOutPostsPerDay, saveSignedOutProxy, signedOutWay } from "./signed-out-way"
import * as tallies from "./tallies"

/**
 * A made-up Instagram, answering as instagram.com did on 24 Dec 2026: made-up
 * posts in the shape of its pages, since a real page holds real people.
 */
type FakePost = { n: number; type?: 1 | 2 | 8; views?: number; likes?: number; hiddenCounts?: boolean; gated?: boolean; pinned?: boolean }

const DAY = 86_400
const NOW_SECONDS = Math.floor(Date.now() / 1000)
/** A post's number grows with time, as Instagram's does: post 1 is the oldest. */
const pkOf = (n: number) => String(4_000_000_000_000_000_000n + BigInt(n) * 1_000_000_000_000n)
const codeOf = (n: number) => `Dpost${String(n).padStart(5, "0")}`
const madeAt = (n: number) => NOW_SECONDS - (1_000 - n) * DAY
const PAGE = 12

/** Every real page lists the names of its other pages, its login and error pages among them. */
const ROUTES = `{"routes":["polaris.loginPage","polaris.httpErrorPage"]}`
const MISSING = `<html>${ROUTES}{"pageID":"httpErrorPage"}</html>`

function html(data: unknown): string {
  return `<html>${ROUTES}{"pageID":"profilePage"}<script type="application/json" data-sjs>${JSON.stringify({ require: [["x", { __bbox: { result: { data } } }]] })}</script><script>["LSD",[],{"token":"tok-1"},1]</script></html>`
}

const ok = (body: string): ThroughAnswer => ({ status: 200, body, headers: {} })
const LOGIN: ThroughAnswer = { status: 302, body: "", headers: { location: "https://www.instagram.com/accounts/login/?next=x" } }

class FakeInstagram {
  asked: WalkPage[] = []
  proxies: Array<string | null> = []
  posts: FakePost[] = []
  followers: number | null = 48_000
  mode: "open" | "login" | "hidden" | "missing" | "private" | "changed" | "down" = "open"
  /** Answers with its login page from this request on. */
  refuseFrom = Infinity

  fetcher = async (proxy: { id: string } | null): Promise<WalkFetch> => {
    this.proxies.push(proxy?.id ?? null)
    return async (page) => {
      this.asked.push(page)
      if (this.mode === "down") throw new Error("socket hang up")
      if (this.mode === "login" || this.asked.length >= this.refuseFrom) return LOGIN
      if (page.form) return ok(JSON.stringify({ data: { node: this.list(page.form.list, page.form.after) } }))
      const code = page.path.match(/^\/p\/([^/]+)\/$/)?.[1]
      return ok(code ? this.post(code) : this.profile())
    }
  }

  get opened() {
    return this.asked.flatMap((page) => page.path.match(/^\/p\/([^/]+)\/$/)?.[1] ?? [])
  }

  /** Pins first, then newest first, as a profile shows them. */
  private inOrder() {
    return [...this.posts].sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || b.n - a.n)
  }

  private list(name: "posts" | "reels", after: string) {
    const all = name === "posts" ? this.inOrder() : [...this.posts].filter((each) => (each.type ?? 2) === 2).sort((a, b) => b.n - a.n)
    const start = after ? Number(after.replace(`${name}-`, "")) : 0
    if (Number.isNaN(start)) return { polaris_ordered_timeline_connection: null, polaris_clips_connection: null }
    const edges = all.slice(start, start + PAGE).map((each) => ({
      node: {
        pk: pkOf(each.n),
        code: codeOf(each.n),
        media_type: each.type ?? 2,
        display_uri: `https://cdn.test/${each.n}.jpg`,
        caption: { text: `Post ${each.n}` },
        ...(name === "reels" ? { play_count: each.views ?? 1_000, like_count: each.likes ?? 50, comment_count: 5, like_and_view_counts_disabled: each.hiddenCounts ?? false, clips_tab_pinned_user_ids: [] } : {}),
      },
    }))
    const more = start + PAGE < all.length
    return { [name === "posts" ? "polaris_ordered_timeline_connection" : "polaris_clips_connection"]: { edges, page_info: { has_next_page: more, end_cursor: more ? `${name}-${start + PAGE}` : null } } }
  }

  private profile(): string {
    if (this.mode === "missing") return MISSING
    if (this.mode === "changed") return `<html>${ROUTES}{"pageID":"profilePage"}</html>`
    const empty = this.mode === "hidden" || this.mode === "private"
    return html({
      xig_user_by_username: {
        pk: "778899",
        id: "17841400000000001",
        username: "deskfit",
        full_name: "Desk Fit",
        biography: "Stretches",
        bio_links: [{ url: "https://deskfit.example" }],
        profile_pic_url: "https://cdn.test/me.jpg",
        is_private: this.mode === "private",
        follower_count: this.followers,
        following_count: 310,
        all_media_count: null,
        has_any_clips: true,
        ...(empty ? { polaris_ordered_timeline_connection: { edges: [], page_info: { has_next_page: false, end_cursor: null } } } : this.list("posts", "")),
      },
    })
  }

  private post(code: string): string {
    const each = this.posts.find((one) => codeOf(one.n) === code)
    if (!each) return MISSING
    const type = each.type ?? 2
    return html({
      xig_polaris_media: {
        code,
        if_not_gated_logged_out: each.gated
          ? null
          : {
              code,
              pk: pkOf(each.n),
              media_type: type,
              taken_at: madeAt(each.n),
              caption: { text: `Post ${each.n}` },
              like_count: each.likes ?? 50,
              comment_count: 5,
              like_and_view_counts_disabled: each.hiddenCounts ?? false,
              coauthor_producers: [{ username: "Friend.One" }],
              display_uri: `https://cdn.test/${each.n}.jpg`,
              ...(type === 8 ? { carousel_media: [1, 2].map((slide) => ({ image_versions2: { candidates: [{ url: `https://cdn.test/${each.n}-${slide}.jpg` }] } })) } : {}),
              ...(type === 2
                ? { video_dash_manifest: `<MPD mediaPresentationDuration="PT1M8.4S">`, clips_metadata: { original_sound_info: { audio_asset_id: "9001", original_audio_title: "Original audio", ig_artist: { username: "deskfit" } } } }
                : {}),
            },
      },
    })
  }
}

const range = (from: number, to: number, over: Partial<FakePost> = {}): FakePost[] => Array.from({ length: to - from + 1 }, (_, index) => ({ n: from + index, ...over }))

describe("IG Account Tracker with no Instagram account", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let instagram: FakeInstagram

  beforeEach(async () => {
    const made = await createTestDatabase()
    client = made.client
    db = made.db
    setDbForTests(db)
    userId = (await insertUser(db, { role: "admin" })).id
    instagram = new FakeInstagram()
    vi.stubEnv("VIRAL_WATCH_ENABLED", "0")
    vi.spyOn(console, "error").mockImplementation(() => undefined)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    await client.close()
  })

  /** One pass of the ticker, and the read it started to its end. */
  async function pass(at: Date = new Date()) {
    await (await igTrackerTick(at, db, instagram.fetcher as never)).reading
  }

  async function firstRead(save = true) {
    const { id, refused } = await tallies.startIgTallies(userId, { text: "@DeskFit", projectId: null }, db)
    expect(refused).toBeNull()
    if (save) await tallies.saveIgTally(userId, id as string, db)
    await pass()
    return id as string
  }

  const view = (id: string) => tallies.loadIgTally(userId, id, db)
  const rowOf = async (id: string) => (await db.select().from(contentIgTallies).where(eq(contentIgTallies.id, id)))[0]
  const postRow = async (n: number) => (await db.select().from(contentIgTallyPosts).where(eq(contentIgTallyPosts.code, codeOf(n))))[0]
  const settings = async () => (await db.select().from(contentIgSettings).where(eq(contentIgSettings.userId, userId)))[0]

  async function addReader() {
    await addIgReader(userId, await createProfile(userId, { name: "Spare reader" }, db), db)
  }

  async function addProxy(over: Partial<typeof promoProxies.$inferInsert> = {}) {
    const id = uuid()
    await db.insert(promoProxies).values({ id, userId, host: "gate.test", port: 8000, label: "Canada", lastTestResult: { ok: true } as never, ...over })
    return id
  }

  it("reads a new account with no reading account: profile, dates, views, sound and slides", async () => {
    instagram.posts = [{ n: 3, views: 9_000 }, { n: 2, type: 8 }, { n: 1, type: 1, hiddenCounts: true }]
    const { id } = await tallies.startIgTallies(userId, { text: "@DeskFit", projectId: null }, db)
    // Waiting for the worker already shows as reading, and a second click changes nothing.
    expect(await view(id as string)).toMatchObject({ reading: true, readKind: "first", readError: null })
    await pass()
    const read = await view(id as string)
    expect(read).toMatchObject({ name: "Desk Fit", userPk: "778899", followers: 48_000, mediaCount: null, reading: false, readError: null, link: "https://deskfit.example" })
    expect(read.fill).toMatchObject({ read: 3, total: null, done: true })
    const [reel, carousel, photo] = [3, 2, 1].map((n) => read.posts.find((each) => each.code === codeOf(n)))
    expect(reel).toMatchObject({ kind: "reel", plays: 9_000, likes: 50, comments: 5, durationSeconds: 68, coauthors: ["friend.one"], pinned: false, postedAt: new Date(madeAt(3) * 1000).toISOString() })
    expect(reel?.sound).toMatchObject({ id: "9001", original: true, artist: "deskfit" })
    expect(carousel).toMatchObject({ kind: "carousel", plays: null, slides: ["https://cdn.test/2-1.jpg", "https://cdn.test/2-2.jpg"] })
    // Hidden likes are unknown, never 0.
    expect(photo).toMatchObject({ kind: "photo", plays: null, likes: null, comments: 5 })
    // The profile, three posts and one page of reels.
    expect((await settings()).signedOutViews).toBe(5)
    expect(await db.select().from(promoJobs)).toHaveLength(0)
  })

  it("does not hold the ticker for the read", async () => {
    instagram.posts = range(1, 3)
    let letGo = () => {}
    const gate = new Promise<void>((resolve) => (letGo = resolve))
    const slow = async () => async (page: WalkPage) => gate.then(async () => (await instagram.fetcher(null))(page))
    const { id } = await tallies.startIgTallies(userId, { text: "@DeskFit", projectId: null }, db)
    const { reading } = await igTrackerTick(new Date(), db, slow as never)
    // The pass is over with the read still going, and another pass starts no second one.
    expect((await rowOf(id as string)).readJobId).toMatch(/^w:/)
    expect(await claimSignedOutRead(new Date(), db)).toBeNull()
    letGo()
    await reading
    expect((await view(id as string)).posts).toHaveLength(3)
  })

  it("takes the newest 100, then fills in the older ones with no post or view lost", async () => {
    // Every third post is a photo, so the two lists' pages never line up.
    instagram.posts = range(1, 190).map((each) => ({ ...each, type: each.n % 3 ? 2 : 1, views: 1_000 + each.n }))
    const id = await firstRead()
    expect((await view(id)).posts).toHaveLength(108)
    expect((await view(id)).fill).toMatchObject({ read: 108, total: null, done: false, days: null })
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    for (let turn = 0; turn < 4; turn += 1) await pass()
    const read = await view(id)
    expect(read.posts).toHaveLength(190)
    expect(read.fill.done).toBe(true)
    for (const each of read.posts) {
      const n = Number(each.code.slice(5))
      expect(each.plays, each.code).toBe(n % 3 ? 1_000 + n : null)
    }
    // Each post's page was opened once.
    expect(new Set(instagram.opened).size).toBe(instagram.opened.length)
  })

  it("stops when the day's number is used up mid-page, and loses nothing", async () => {
    instagram.posts = range(1, 30).map((each) => ({ ...each, views: 1_000 + each.n }))
    await saveSignedOutPostsPerDay(userId, 20, db)
    const id = await firstRead()
    expect((await settings()).signedOutViews).toBe(20)
    expect((await view(id)).posts.length).toBeLessThan(20)
    // Older posts wait for tomorrow, with nothing said on the tally.
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    await addReader()
    await pass()
    expect(await rowOf(id)).toMatchObject({ readKind: null, readJobId: null, readError: null })
    expect(await db.select().from(promoJobs)).toHaveLength(0)
    await saveSignedOutPostsPerDay(userId, 500, db)
    await db.update(contentIgTallies).set({ readWaitUntil: null }).where(eq(contentIgTallies.id, id))
    await pass()
    const read = await view(id)
    expect(read.posts).toHaveLength(30)
    expect(read.posts.every((each) => each.plays !== null)).toBe(true)
  })

  it("runs again on the new post alone, keeping what a saved one says and the last known totals", async () => {
    instagram.posts = range(1, 40, { views: 1_000 })
    const id = await firstRead()
    await db.update(contentIgTallies).set({ mediaCount: 40, category: "Health" }).where(eq(contentIgTallies.id, id))
    await db.update(contentIgTallyPosts).set({ paid: true, sponsors: ["brand"] }).where(eq(contentIgTallyPosts.code, codeOf(39)))
    const before = await postRow(39)
    instagram.posts = [...range(1, 40, { views: 2_500 }), { n: 41, views: 7 }]
    instagram.asked = []
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect(instagram.opened).toEqual([codeOf(41)])
    const read = await view(id)
    expect(read).toMatchObject({ mediaCount: 40, category: "Health" })
    expect(read.posts.find((each) => each.code === codeOf(41))?.plays).toBe(7)
    const after = await postRow(39)
    expect(after).toMatchObject({ plays: 2_500, paid: true, sponsors: ["brand"] })
    expect(after).toMatchObject({ caption: before.caption, soundId: before.soundId, durationSeconds: before.durationSeconds, postedAt: before.postedAt })
    // The older posts are all in, and a run again never sends the filling-in back.
    expect((await rowOf(id)).fillDone).toBe(true)
  })

  it("reads past pinned posts to the new ones, and marks the pins", async () => {
    instagram.posts = [...range(20, 40), { n: 1, pinned: true }, { n: 2, pinned: true }]
    const id = await firstRead()
    expect((await postRow(1)).pinned).toBe(true)
    expect((await postRow(40)).pinned).toBe(false)
    instagram.posts = [...range(20, 60), { n: 1, pinned: true }, { n: 2 }]
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect((await view(id)).posts).toHaveLength(43)
    // One pinned no more loses its mark, and a known one pinned since gets it, each keeping its views.
    expect(await postRow(2)).toMatchObject({ pinned: false, plays: 1_000 })
    instagram.posts = [...range(21, 60), { n: 2 }, { n: 1, pinned: true }, { n: 20, pinned: true }]
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect(await postRow(20)).toMatchObject({ pinned: true, plays: 1_000 })
  })

  it("keeps a post Instagram gates, dated from its number, with its numbers unknown", async () => {
    instagram.posts = [{ n: 2 }, { n: 1, type: 1, gated: true }]
    await firstRead()
    const row = await postRow(1)
    expect(row).toMatchObject({ kind: "photo", caption: "Post 1", likes: null, comments: null })
    expect(row.postedAt.getTime()).toBe(Math.floor((Number(BigInt(pkOf(1)) >> 23n) + 1_314_220_021_721) / 1000) * 1000)
  })

  it("rests an hour when Instagram refuses, and says why with no reading account", async () => {
    instagram.mode = "login"
    const id = await firstRead()
    expect((await view(id)).readError).toMatch(/refused to be read with no account\. There is no Instagram reading account/)
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: false, passes: true })
    expect(await signedOutWay(userId, db, new Date(Date.now() + 61 * 60_000))).toMatchObject({ ready: true })
    await expect(tallies.runIgTallyAgain(userId, id, db)).rejects.toThrow("Instagram refused")
    expect(instagram.asked).toHaveLength(1)
  })

  it("keeps what is in when Instagram refuses part way", async () => {
    instagram.posts = range(1, 5)
    instagram.refuseFrom = 4
    const id = await firstRead()
    const read = await view(id)
    expect(read.posts).toHaveLength(2)
    expect(read).toMatchObject({ readError: null, fill: { done: false } })
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: false })
  })

  it("keeps its place in the older posts when a run is cut off on the first page, with no hole left", async () => {
    instagram.posts = range(1, 20)
    const id = await firstRead()
    expect(await rowOf(id)).toMatchObject({ fillDone: true, signedOutCursor: null })
    instagram.posts = range(1, 23)
    // The profile and one new post, then the login page.
    instagram.asked = []
    instagram.refuseFrom = 3
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect(await rowOf(id)).toMatchObject({ fillDone: true, signedOutCursor: null })
    // The oldest of the three came first, so what is missing is newer than all that is saved.
    expect((await view(id)).posts.map((each) => each.code).sort().at(-1)).toBe(codeOf(21))
  })

  it("leaves part of the day for clicked reads when it fills in older posts", async () => {
    instagram.posts = range(1, 400)
    const id = await firstRead()
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    for (let turn = 0; turn < 8; turn += 1) await pass()
    expect((await settings()).signedOutViews).toBe(375)
    expect(await rowOf(id)).toMatchObject({ readKind: null, readError: null, fillDone: false })
    const { refused } = await tallies.startIgTallies(userId, { text: "@posturelab", projectId: null }, db)
    expect(refused).toBeNull()
  })

  it("keeps the last followers when a page leaves them out", async () => {
    instagram.posts = range(1, 3)
    const id = await firstRead()
    instagram.followers = null
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect(await view(id)).toMatchObject({ followers: 48_000, following: 310 })
  })

  it("hands a hidden account to a reading account, and goes there first for a week", async () => {
    await addReader()
    instagram.mode = "hidden"
    const id = await firstRead()
    const [job] = await db.select().from(promoJobs)
    expect(job).toMatchObject({ kind: "ig_account", payload: { tallyId: id, kind: "first" } })
    expect(await rowOf(id)).toMatchObject({ readJobId: job.id, readKind: "first", readError: null })
    await db.update(promoJobs).set({ status: "done" }).where(eq(promoJobs.id, job.id))
    await db.update(contentIgTallies).set({ readJobId: null, readKind: null }).where(eq(contentIgTallies.id, id))
    instagram.asked = []
    await tallies.runIgTallyAgain(userId, id, db)
    await pass()
    expect(instagram.asked).toHaveLength(0)
    expect(await db.select().from(promoJobs)).toHaveLength(2)
  })

  it("tells hidden, missing, private and changed pages apart", async () => {
    const said: Record<string, string | null> = {}
    for (const mode of ["hidden", "missing", "private", "changed", "down"] as const) {
      instagram.mode = mode
      const id = await firstRead()
      said[mode] = (await view(id)).readError
      await tallies.deleteIgTallies(userId, [id], db)
    }
    expect(said.hidden).toMatch(/^Instagram shows no posts for @deskfit to anyone signed out/)
    expect(said.missing).toMatch(/^Instagram shows no account at @deskfit/)
    expect(said.private).toBe("@deskfit is private, so its posts can't be read. Nothing was counted.")
    expect(said.changed).toMatch(/^Instagram has changed its pages/)
    expect(said.down).toMatch(/^Instagram could not be reached/)
  })

  it("starts the older posts again from the newest when Instagram no longer knows its page key", async () => {
    instagram.posts = range(1, 130)
    const id = await firstRead()
    await db.update(contentIgTallies).set({ signedOutCursor: JSON.stringify(["gone", "gone"]) }).where(eq(contentIgTallies.id, id))
    vi.stubEnv("VIRAL_WATCH_ENABLED", "1")
    await pass()
    expect(await rowOf(id)).toMatchObject({ readKind: null, readError: null, signedOutCursor: JSON.stringify(["", ""]) })
    await pass(new Date(Date.now() + 61 * 60_000))
    expect((await view(id)).posts).toHaveLength(130)
  })

  it("lets go of a read a restart cut off, and stops one whose tally was deleted", async () => {
    instagram.posts = range(1, 5)
    const { id } = await tallies.startIgTallies(userId, { text: "@DeskFit", projectId: null }, db)
    await claimSignedOutRead(new Date(), db)
    await pass(new Date(Date.now() + 16 * 60_000))
    expect((await view(id as string)).posts).toHaveLength(5)

    await tallies.runIgTallyAgain(userId, id as string, db)
    instagram.asked = []
    const claimed = await igTrackerTick(new Date(), db, (async (proxy: null) => {
      await tallies.deleteIgTallies(userId, [id as string], db)
      return instagram.fetcher(proxy)
    }) as never)
    await claimed.reading
    expect(instagram.asked).toHaveLength(0)
    expect(await db.select().from(promoJobs)).toHaveLength(0)
  })

  it("goes through the one working proxy, and keeps it as the pick", async () => {
    vi.stubEnv("NODE_ENV", "production")
    await addProxy({ label: "Broken", grade: "bad" })
    const good = await addProxy()
    instagram.posts = range(1, 2)
    await firstRead()
    expect(instagram.proxies).toEqual([good])
    expect((await settings()).signedOutProxy).toBe(good)
    // A second one that works changes nothing.
    await addProxy({ label: "Second" })
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: true, proxy: { id: good } })
  })

  it("never goes out from the live server's own address unless No proxy is picked", async () => {
    vi.stubEnv("NODE_ENV", "production")
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: false, passes: false })
    const picked = await addProxy()
    await saveSignedOutProxy(userId, picked, db)
    for (const broken of [{ grade: "bad" as const }, { grade: null, lastTestResult: { ok: false } as never }]) {
      await db.update(promoProxies).set(broken).where(eq(promoProxies.id, picked))
      expect(await signedOutWay(userId, db)).toMatchObject({ ready: false, passes: false, words: expect.stringContaining("The proxy Canada") })
    }
    await db.delete(promoProxies).where(eq(promoProxies.id, picked))
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: false, words: expect.stringContaining("was deleted") })
    const made = await tallies.startIgTallies(userId, { text: "@one, @two", projectId: null }, db)
    expect(made.refused).toContain("was deleted")
    await saveSignedOutProxy(userId, "none", db)
    expect(await signedOutWay(userId, db)).toMatchObject({ ready: true, proxy: null })
  })

  it("saves only the person's own proxy and a number in range, and starts again each day", async () => {
    const other = (await insertUser(db, { role: "admin" })).id
    const theirs = await addProxy({ userId: other })
    await expect(saveSignedOutProxy(userId, theirs, db)).rejects.toThrow("gone")
    await expect(saveSignedOutPostsPerDay(userId, 5_001, db)).rejects.toThrow("from 0 to 5000")
    instagram.posts = range(1, 2)
    await firstRead()
    expect(await readSignedOutSettings(userId, db)).toMatchObject({ proxy: "none", postsPerDay: 500, postsToday: 4, stoppedReason: "" })
    expect(await readSignedOutSettings(userId, db, new Date(Date.now() + DAY * 1_000))).toMatchObject({ postsToday: 0 })
  })
})
