import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { customShellMedia } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace, type TestDatabase } from "@/server/test-support"
import { videoMediaScans } from "@/server/video/schema"
import { readOwnedScans, requestOwnedScans } from "@/server/video/walk-scan"

/** Scan again to find music (Features/08 Part 5, review-list.md): only scans made before the Music finder are made again. */
describe("asking for scans again for music", () => {
  let made: Awaited<ReturnType<typeof createTestDatabase>>
  let db: TestDatabase
  let userId: string
  let workspaceId: string

  beforeEach(async () => {
    made = await createTestDatabase()
    db = made.db
    userId = (await insertUser(db)).id
    workspaceId = (await insertWorkspace(db)).id
  })

  afterEach(async () => {
    await made.client.close()
  })

  async function scanned(metrics: Record<string, unknown>) {
    const id = uuid()
    const at = new Date()
    await db.insert(customShellMedia).values({ id, workspaceId, userId, filename: `${id}.mp4`, originalName: "Walk.mp4", fileSize: 1, mimeType: "video/mp4", fileType: "video", storagePath: id, createdAt: at, updatedAt: at })
    await db.insert(videoMediaScans).values({ mediaId: id, status: "ready", metrics, createdAt: at, updatedAt: at })
    return id
  }

  const statusOf = async (id: string) => (await db.select().from(videoMediaScans).where(eq(videoMediaScans.mediaId, id)))[0]!.status

  it("queues a finished scan with no music numbers, and leaves one that has them", async () => {
    const before = await scanned({ stepMs: 500, loud: [-30] })
    const after = await scanned({ stepMs: 500, loud: [-30], tone: [8] })
    await requestOwnedScans(userId, [before, after], { music: true }, db)
    expect(await statusOf(before)).toBe("queued")
    expect(await statusOf(after)).toBe("ready")
  })

  it("queues a scan with sound made before the Windy finder, and never one with its numbers or no sound", async () => {
    const before = await scanned({ stepMs: 500, bright: [1], sharp: [1], spread: [1], change: [1], jolt: [1], loud: [-30], tone: [8] })
    const after = await scanned({ stepMs: 500, loud: [-30], tone: [8], low: [12] })
    const silent = await scanned({ stepMs: 500, loud: [] })
    await requestOwnedScans(userId, [before, after, silent], { wind: true }, db)
    expect(await statusOf(before)).toBe("queued")
    expect(await statusOf(after)).toBe("ready")
    expect(await statusOf(silent)).toBe("ready")
    // The last scan's numbers stay readable while the file is scanned again.
    const read = await readOwnedScans(userId, [before], db)
    expect(read[before]).toMatchObject({ status: "ready", again: true, metrics: { loud: [-30] } })
  })

  it("keeps the last scan's numbers when scanning again fails, and does not ask for the wind by itself again", async () => {
    const id = await scanned({ stepMs: 500, bright: [1], sharp: [1], spread: [1], change: [1], jolt: [1], loud: [-30], tone: [8] })
    await db.update(videoMediaScans).set({ status: "error", error: "The file is gone" }).where(eq(videoMediaScans.mediaId, id))
    const read = await readOwnedScans(userId, [id], db)
    expect(read[id]).toMatchObject({ status: "ready", metrics: { loud: [-30] } })
    expect(read[id]).not.toHaveProperty("again")
    await requestOwnedScans(userId, [id], { wind: true }, db)
    expect(await statusOf(id)).toBe("error")
  })

  it("leaves every finished scan alone without music, and another person's always", async () => {
    const before = await scanned({ stepMs: 500, loud: [-30] })
    await requestOwnedScans(userId, [before], {}, db)
    expect(await statusOf(before)).toBe("ready")
    const stranger = (await insertUser(db)).id
    await requestOwnedScans(stranger, [before], { music: true }, db)
    expect(await statusOf(before)).toBe("ready")
  })
})
