import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ringNewVideoOutliers, type BellVideo } from "@/server/content-app/channel-tracker/outlier-bell"
import { contentChannelTallies } from "@/server/content-app/schema"
import { customShellNotifications } from "@/server/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

const AT = new Date("2099-01-08T00:00:00Z")

/** Five long videos at 1,000 views each: the usual is 1,000. */
const usual = (): BellVideo[] => [1, 2, 3, 4, 5].map((n) => ({ id: `v${n}`, kind: "long", views: 1_000, title: `Video ${n}`, postedAt: "2026-11-01T00:00:00Z" }))

describe("YT Channel Tracker's outlier bell", () => {
  let client: PGlite
  let db: TestDatabase
  let ownerId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    ownerId = (await insertUser(db)).id
  })

  afterEach(async () => {
    await client.close()
  })

  async function tally(id: string, values: Partial<typeof contentChannelTallies.$inferInsert> = {}) {
    await db.insert(contentChannelTallies).values({ id, ownerId, channelId: `UC${id}`, title: "Desk Stretch Daily", savedAt: AT, createdAt: AT, updatedAt: AT, ...values })
  }

  async function bells() {
    return db.select({ message: customShellNotifications.message, detail: customShellNotifications.detail }).from(customShellNotifications).where(eq(customShellNotifications.recipientUserId, ownerId))
  }

  it("rings once for each video that became an outlier, and never twice for one video", async () => {
    await tally("t1")
    const after = [...usual(), { id: "v6", kind: "long" as const, views: 5_000, title: "The big one", postedAt: "2026-11-01T00:00:00Z" }, { id: "v7", kind: "long" as const, views: 4_000, title: "The other one", postedAt: "2026-11-01T00:00:00Z" }]
    expect(await ringNewVideoOutliers("t1", usual(), after, AT, db)).toBe(2)
    const rung = await bells()
    expect(rung).toHaveLength(2)
    expect(rung.map((bell) => bell.message)).toEqual(["New YouTube outlier from Desk Stretch Daily", "New YouTube outlier from Desk Stretch Daily"])
    expect(rung.some((bell) => bell.detail?.startsWith('"The big one" is at 5x usual'))).toBe(true)
    // The next run still sees them as outliers, but they were rung already.
    expect(await ringNewVideoOutliers("t1", usual(), after, AT, db)).toBe(0)
    expect(await bells()).toHaveLength(2)
  })

  it("rings nothing for a video that was already an outlier before the run", async () => {
    await tally("t1")
    const big = { id: "v6", kind: "long" as const, views: 5_000, title: "The big one", postedAt: "2026-11-01T00:00:00Z" }
    expect(await ringNewVideoOutliers("t1", [...usual(), big], [...usual(), { ...big, views: 6_000 }], AT, db)).toBe(0)
  })

  it("rings nothing on a first run, an unsaved tally or the sample", async () => {
    const after = [...usual(), { id: "v6", kind: "long" as const, views: 5_000, title: "The big one", postedAt: "2026-11-01T00:00:00Z" }]
    await tally("first")
    expect(await ringNewVideoOutliers("first", [], after, AT, db)).toBe(0)
    await tally("unsaved", { savedAt: null })
    expect(await ringNewVideoOutliers("unsaved", usual(), after, AT, db)).toBe(0)
    await tally("sample", { isSample: true })
    expect(await ringNewVideoOutliers("sample", usual(), after, AT, db)).toBe(0)
    expect(await bells()).toHaveLength(0)
  })

  it("holds a Short against Shorts, not against long videos", async () => {
    await tally("t1")
    const shorts: BellVideo[] = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, kind: "short", views: 100_000, title: `Short ${n}`, postedAt: "2026-11-01T00:00:00Z" }))
    // A Short at 5,000 views is 5x the long videos' usual but far under the Shorts'.
    const after = [...usual(), ...shorts, { id: "s5", kind: "short" as const, views: 5_000, title: "Small Short", postedAt: "2026-11-01T00:00:00Z" }]
    expect(await ringNewVideoOutliers("t1", usual(), after, AT, db)).toBe(0)
  })
})
