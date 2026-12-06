import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser, type TestDatabase } from "@/server/test-support"
import { videoProjectVideos, videoRenderJobs } from "@/server/video/schema"
import { subtitlesInWindow } from "@/lib/video/subtitles"

/**
 * Which part of a video an export drew, so its subtitle file fits the file
 * (`workspace/docs/subtitles.md`, Part 9), on a real database. The intro's
 * length is read by ffprobe in real life, so it is stood in at 5 seconds.
 */

vi.mock("@/server/video/intro-outro", () => ({
  introOutroParts: async () => ({ intro: { mediaId: "intro-file", durationMs: 5_000 }, outro: null }),
}))

const { subtitleExportFor } = await import("@/server/video/subtitle-exports")
const { createOwnedProject } = await import("@/server/video/projects")

let client: PGlite
let db: TestDatabase
let user: CustomShellUser
let projectId: string
let videoId: string

const line = { id: "a", startMs: 10_000, endMs: 12_000, text: "The trick" }

beforeEach(async () => {
  ;({ client, db } = await createTestDatabase())
  user = await insertUser(db, { role: "admin" })
  const made = await createOwnedProject(user.id, "Shelf", db)
  projectId = made.project.id
  videoId = made.video
  await db
    .update(videoProjectVideos)
    .set({ timeline: { aspect: "9:16", tracks: [{ id: "t", muted: false, clips: [] }], subtitles: [line] } })
    .where(eq(videoProjectVideos.id, videoId))
})

afterEach(async () => {
  await client.close()
})

async function exportOf(values: Partial<typeof videoRenderJobs.$inferInsert>) {
  const at = new Date()
  const id = crypto.randomUUID()
  await db.insert(videoRenderJobs).values({
    id,
    userId: user.id,
    kind: "video",
    projectId,
    videoId,
    status: "ready",
    quality: "high",
    aspect: "9:16",
    storagePath: `video/exports/${user.id}/${id}.mp4`,
    fileSize: 5,
    width: 1080,
    height: 1920,
    durationMs: 30_000,
    createdAt: at,
    updatedAt: at,
    finishedAt: at,
    ...values,
  })
  return id
}

describe("a subtitle file matched to an export", () => {
  it("is the timeline as it is before any export", async () => {
    const fit = await subtitleExportFor(user.id, videoId, null, db)
    expect(fit).toMatchObject({ exportId: null, window: { startMs: 0, endMs: null, introMs: 0 } })
  })

  it("moves a line at 0:10 to 0:15 behind a 5 second intro", async () => {
    const id = await exportOf({ withIntroOutro: true, markers: [{ id: "intro", atMs: 0, name: "Intro" }] })
    const fit = await subtitleExportFor(user.id, videoId, null, db)
    expect(fit.exportId).toBe(id)
    expect(subtitlesInWindow([line], fit.window)).toMatchObject([{ startMs: 15_000, endMs: 17_000 }])
  })

  it("counts an export of 0:08 to 0:30 from its start, with no intro", async () => {
    await exportOf({ withIntroOutro: true, rangeStartMs: 8_000, rangeEndMs: 30_000 })
    const fit = await subtitleExportFor(user.id, videoId, null, db)
    expect(subtitlesInWindow([line], fit.window)).toMatchObject([{ startMs: 2_000, endMs: 4_000 }])
  })

  it("adds no intro to an export drawn without one", async () => {
    await exportOf({ withIntroOutro: true, markers: [] })
    const fit = await subtitleExportFor(user.id, videoId, null, db)
    expect(fit.window.introMs).toBe(0)
  })
})
