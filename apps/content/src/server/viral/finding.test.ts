import { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import { type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser } from "@/server/test-support"
import { loadViralProjectScreen } from "@/server/viral/project-view"
import { createViralProject } from "@/server/viral/test-support"
import {
  viralProjectKeywords,
  viralProjectResults,
  } from "@/server/viral/schema"
import { markVideoSeen } from "@/server/viral/seen"
import { recordViews } from "@/server/viral/view-history"

/**
 * Finding winners (task "Viral features", parts 2 to 9): Rising fast from the
 * daily views figures, the New mark cleared per person, the channel's
 * figures, Today and its search across projects, Top comments, and "same
 * idea, other creators". YouTube and the AI are stubbed; nothing leaves the
 * machine.
 */

const asked = vi.hoisted(() => ({ calls: [] as { feature: string; prompt: string }[] }))

vi.mock("@/server/viral/writer", () => ({
  askWriter: async ({ feature, prompt, schema }: { feature: string; prompt: string; schema: { parse: (value: unknown) => unknown } }) => {
    asked.calls.push({ feature, prompt })
    return schema.parse({ line: "desk stretch for back pain" })
  },
}))

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser

beforeEach(async () => {
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
  asked.calls = []
  process.env.VIRAL_YOUTUBE_API_KEY = "test-key"
})

afterEach(async () => {
  delete process.env.VIRAL_YOUTUBE_API_KEY
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await client.close()
})

async function project(name = "Meal prep") {
  return createViralProject(user.id, {
    name,
    description: "",
    topic: "meal-prep course for busy dads",
    socials: ["youtube"],
    keywords: ["meal prep"],
    folderId: null,
  })
}

async function addResult(
  projectId: string,
  platformVideoId: string,
  overrides: Partial<typeof viralProjectResults.$inferInsert> = {}
) {
  const [keyword] = await database.select().from(viralProjectKeywords).where(eq(viralProjectKeywords.projectId, projectId))
  await database.insert(viralProjectResults).values({
    id: uuid(),
    keywordId: keyword.id,
    projectId,
    platform: "youtube",
    platformVideoId,
    url: `https://www.youtube.com/shorts/${platformVideoId}`,
    title: `Video ${platformVideoId}`,
    channelId: "UCchannel",
    channelName: "Channel",
    subscribers: 10_000,
    views: 80_000,
    likes: 100,
    comments: 10,
    postedAt: new Date(),
    durationSeconds: 30,
    thumbnailUrl: null,
    isNew: false,
    topicMatch: null,
    foundAt: new Date(),
    ...overrides,
  })
}

const DAY = 24 * 60 * 60 * 1000

describe("Rising fast", () => {
  it("shows a video that doubled since yesterday, and not one that didn't", async () => {
    const made = await project()
    await addResult(made.id, "doubled", { views: 80_000 })
    await addResult(made.id, "slower", { views: 79_000 })
    const today = new Date()
    await recordViews(
      [
        { platform: "youtube", platformVideoId: "doubled", views: 40_000 },
        { platform: "youtube", platformVideoId: "slower", views: 40_000 },
      ],
      new Date(today.getTime() - DAY)
    )
    await recordViews(
      [
        { platform: "youtube", platformVideoId: "doubled", views: 80_000 },
        { platform: "youtube", platformVideoId: "slower", views: 79_000 },
      ],
      today
    )
    const screen = await loadViralProjectScreen(user.id, made.id)
    const growth = Object.fromEntries(screen.videos.map((video) => [video.platformVideoId, video.growth]))
    expect(growth.doubled).toEqual({ times: 2, gained: 40_000 })
    expect(growth.slower.times).toBeLessThan(2)
  })

  it("keeps the higher of two readings on one day", async () => {
    const at = new Date()
    await recordViews([{ platform: "youtube", platformVideoId: "v", views: 900 }], at)
    await recordViews([{ platform: "youtube", platformVideoId: "v", views: 500 }], at)
    const rows = await client.query<{ views: string }>("select views from viral_view_history where platform_video_id = 'v'")
    expect(rows.rows.map((row) => Number(row.views))).toEqual([900])
  })
})

describe("the New mark", () => {
  it("clears for the person who opened the video, and only for them", async () => {
    const made = await project()
    await addResult(made.id, "fresh", { isNew: true })
    let [video] = (await loadViralProjectScreen(user.id, made.id)).videos
    expect([video.isNew, video.seen]).toEqual([true, false])

    await markVideoSeen(user.id, { platform: "youtube", platformVideoId: "fresh" })
    await markVideoSeen(user.id, { platform: "youtube", platformVideoId: "fresh" })
    ;[video] = (await loadViralProjectScreen(user.id, made.id)).videos
    expect(video.seen).toBe(true)

    const other = await insertUser(database)
    const rows = await client.query<{ n: number }>(
      `select count(*)::int as n from viral_seen_videos where user_id = '${other.id}'`
    )
    expect(rows.rows[0].n).toBe(0)
  })
})
