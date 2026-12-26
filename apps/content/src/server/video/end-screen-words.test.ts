import { spawnSync } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import type { PGlite } from "@electric-sql/pglite"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import type { CustomShellDb } from "@/server/db"
import { customShellMedia, type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { getClipPreviewRecipe } from "@/server/video/clip-preview-recipe"
import { getEndScreenWords, saveEndScreenWords } from "@/server/video/end-screen-words"
import { introOutroParts } from "@/server/video/intro-outro"
import { listOwnedVideoVersions, readOwnedVideoVersion } from "@/server/video/project-versions"
import { getOwnedVideoDetail, readVideoIntroOutroMs, writeVideoTimeline } from "@/server/video/project-videos"
import { createOwnedProject } from "@/server/video/projects"
import { videoProjects } from "@/server/video/schema"

/** What the end screen and the ad breaks keep and read on the server. */

const files = vi.hoisted(() => new Map<string, string>())
vi.mock("@/server/video/render-sources", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/video/render-sources")>()),
  openRenderSource: async (media: { id: string }) => ({ input: files.get(media.id)!, release: async () => undefined }),
}))

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-26T10:00:00Z"), toFake: ["Date"] })
  const made = await createTestDatabase()
  client = made.client
  database = made.db
  user = await insertUser(database)
})
afterEach(async () => {
  vi.useRealTimers()
  await client.close()
})

describe("the words the next video starts with", () => {
  it("are the last ones saved, beside the Clip preview recipe", async () => {
    expect(await getEndScreenWords(database)).toEqual({ video: "Watch next", subscribe: "Subscribe" })
    const recipe = await getClipPreviewRecipe(database)
    await saveEndScreenWords({ video: "More walks", subscribe: "" }, database)
    await saveEndScreenWords({ video: "More walks", subscribe: "Join" }, database)
    expect(await getEndScreenWords(database)).toEqual({ video: "More walks", subscribe: "Join" })
    expect(await getClipPreviewRecipe(database)).toEqual(recipe)
  })
})

describe("the backdrop and the ad break minutes on a saved video", () => {
  it("come back on opening it, and History keeps two versions that differ only by them", async () => {
    const made = await createOwnedProject(user.id, "Walk", database)
    const timeline = (more: Partial<ProjectTimeline>): ProjectTimeline => ({
      aspect: "16:9",
      tracks: [{ id: "t", muted: false, clips: [{ id: "c", kind: "text", name: "Hi", text: "Hi", fontId: "inter", startMs: 0, durationMs: 9_000, trimStartMs: 0 }] }],
      ...more,
    })
    const backdrop = { video: "Watch next", subscribe: "" }
    let version = 1
    // Saves an hour apart, each keeping the one before it.
    for (const [hour, more] of [[10, {}], [12, { endScreenBackdrop: backdrop }], [14, { endScreenBackdrop: backdrop, adBreakMinutes: 12 }], [16, {}]] as const) {
      vi.setSystemTime(new Date(`2026-12-26T${hour}:00:00Z`))
      version = (await writeVideoTimeline(user.id, made.video, timeline(more), version, database)).version
      const opened = (await getOwnedVideoDetail(user.id, made.video, database)).timeline
      expect([opened.endScreenBackdrop, opened.adBreakMinutes]).toEqual([(more as Partial<ProjectTimeline>).endScreenBackdrop, (more as Partial<ProjectTimeline>).adBreakMinutes])
    }
    const kept = await Promise.all(
      (await listOwnedVideoVersions(user.id, made.video, database)).map(async ({ id }) => {
        const { timeline: was } = await readOwnedVideoVersion(user.id, made.video, id, database)
        return [Boolean(was.endScreenBackdrop), was.adBreakMinutes]
      })
    )
    expect(kept).toContainEqual([true, 12])
    expect(kept).toContainEqual([true, undefined])
    expect(kept).toContainEqual([false, undefined])
  })
})

describe.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("the intro's and outro's lengths", () => {
  it("are read from the files, and one that can't be read is an error here and left out of an export", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "intro-lengths-"))
    try {
      const made = await createOwnedProject(user.id, "Walk", database)
      expect(await readVideoIntroOutroMs(user.id, made.video, database)).toEqual({ introMs: 0, outroMs: 0 })

      const intro = path.join(dir, "intro.mp4")
      spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=red:s=64x36:r=10:d=5.3", intro])
      const broken = path.join(dir, "broken.mp4")
      await writeFile(broken, "not a video")
      const at = new Date()
      const workspaceId = (await insertWorkspace(database, { userId: user.id })).id
      for (const [id, file] of [["intro", intro], ["broken", broken]] as const) {
        files.set(id, file)
        await database.insert(customShellMedia).values({
          id, workspaceId, userId: user.id, filename: `${id}.mp4`, originalName: `${id}.mp4`, fileType: "video", mimeType: "video/mp4", fileSize: 1, storagePath: id, createdAt: at, updatedAt: at,
        } as typeof customShellMedia.$inferInsert)
      }
      const set = (outro: string | null) =>
        database.update(videoProjects).set({ introMediaId: "intro", outroMediaId: outro }).where(eq(videoProjects.id, made.project.id))
      await set(null)
      expect(await readVideoIntroOutroMs(user.id, made.video, database)).toEqual({ introMs: 5_300, outroMs: 0 })
      await set("broken")
      await expect(readVideoIntroOutroMs(user.id, made.video, database)).rejects.toThrow("could not be read")
      expect(await introOutroParts(user.id, made.project.id, database)).toEqual({ intro: { mediaId: "intro", durationMs: 5_300 }, outro: null })
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
