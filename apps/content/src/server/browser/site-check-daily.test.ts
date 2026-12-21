import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uuid } from "@/server/auth/security"
import { promoJobs } from "@/server/social/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"

import { promoBrowserSessions } from "./schema"

// Whether this process can drive the browser is the session module's answer.
vi.mock("./session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./session")>()
  return { ...actual, findLiveSession: vi.fn() }
})

const session = await import("./session")
const { createProfile } = await import("./profiles")
const { queueDailySiteChecks } = await import("./site-check")

/** "Check what a site sees" once a day on every open browser (`workspace/docs/browser/proxy-quality.md`, part 21). */
describe("the daily site check", () => {
  let client: PGlite
  let db: TestDatabase
  let userId: string
  let profileId: string

  beforeEach(async () => {
    ;({ client, db } = await createTestDatabase())
    userId = (await insertUser(db, { role: "admin" })).id
    profileId = await createProfile(userId, { name: "Main" }, db)
    await db.insert(promoBrowserSessions).values({ id: uuid(), userId, profileId, status: "running" })
    vi.mocked(session.findLiveSession).mockResolvedValue({ id: "s", profileId, target: { host: "127.0.0.1", port: 1, token: "t" } })
  })

  afterEach(async () => {
    await client.close()
  })

  const siteChecks = () => db.select().from(promoJobs).where(eq(promoJobs.kind, "site_check"))

  it("queues one for an open browser it can drive, and not a second while it waits", async () => {
    expect(await queueDailySiteChecks(db)).toBe(1)
    expect(await queueDailySiteChecks(db)).toBe(0)
    expect(await siteChecks()).toHaveLength(1)
  })

  it("does not try a failed check again the same day, and tries the next day", async () => {
    await queueDailySiteChecks(db)
    await db.update(promoJobs).set({ status: "failed" }).where(eq(promoJobs.kind, "site_check"))
    expect(await queueDailySiteChecks(db)).toBe(0)
    expect(await queueDailySiteChecks(db, new Date(Date.now() + 25 * 3_600_000))).toBe(1)
  })

  it("never queues one for a browser this process cannot drive, so no browser is started for it", async () => {
    vi.mocked(session.findLiveSession).mockResolvedValue(null)
    expect(await queueDailySiteChecks(db)).toBe(0)
    expect(await siteChecks()).toHaveLength(0)
  })
})
