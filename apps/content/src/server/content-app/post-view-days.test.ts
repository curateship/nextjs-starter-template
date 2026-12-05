import type { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { readViewDays, recordViewDay } from "@/server/content-app/post-view-days"
import { createTestDatabase, type TestDatabase } from "@/server/test-support"

const day = (n: number, hour = 9) => new Date(Date.UTC(2099, 0, n, hour))

describe("A post's views, a reading a day", () => {
  let client: PGlite
  let db: TestDatabase

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
  })

  afterEach(async () => {
    await client.close()
  })

  it("keeps one reading a day, the day's last, oldest first", async () => {
    await recordViewDay("youtube", "p1", 100, day(2), db)
    await recordViewDay("youtube", "p1", 40, day(1), db)
    await recordViewDay("youtube", "p1", 150, day(2, 18), db)
    expect((await readViewDays([{ network: "youtube", postId: "p1" }], db)).get("youtube:p1")).toEqual([
      { day: "2099-01-01", views: 40 },
      { day: "2099-01-02", views: 150 },
    ])
  })

  it("keeps nothing for a read with no views, and keeps each network's posts apart", async () => {
    await recordViewDay("instagram", "p1", null, day(1), db)
    await recordViewDay("tiktok", "p1", 7, day(1), db)
    const days = await readViewDays(
      [
        { network: "instagram", postId: "p1" },
        { network: "tiktok", postId: "p1" },
      ],
      db
    )
    expect(days.has("instagram:p1")).toBe(false)
    expect(days.get("tiktok:p1")).toEqual([{ day: "2099-01-01", views: 7 }])
  })
})
