import { PGlite } from "@electric-sql/pglite"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { uuid } from "@/server/auth/security"
import { type CustomShellDb } from "@/server/db"
import { customShellMedia, type CustomShellUser } from "@/server/schema"
import { createTestDatabase, insertUser, insertWorkspace } from "@/server/test-support"
import { videoMediaSteadyCopies } from "@/server/video/schema"
import {
  GRAIN_NOT_VIDEO_MESSAGE,
  GRAIN_TOO_MANY_MESSAGE,
  requestOwnedSteadyCopy,
  STEADY_FAILED_MESSAGE,
  STEADY_NOT_READY_MESSAGE,
  STEADY_NOT_VIDEO_MESSAGE,
  STEADY_TOO_MANY_MESSAGE,
  steadyCopiesForRender,
  SteadyFailure,
  steadyFailure,
  steadyFfmpeg,
  steadySmoothing,
} from "@/server/video/steady-copies"

let client: PGlite
let database: CustomShellDb
let user: CustomShellUser
let other: CustomShellUser
let workspaceId: string

beforeEach(async () => {
  process.env.CUSTOM_SHELL_R2_PUBLIC_URL ??= "https://video-media.example.test"
  const testDb = await createTestDatabase()
  client = testDb.client
  database = testDb.db
  user = await insertUser(database)
  other = await insertUser(database)
  workspaceId = (await insertWorkspace(database, { userId: user.id })).id
})

afterEach(async () => {
  await client.close()
})

async function insertFile(ownerId: string, fileType: "video" | "image" = "video") {
  const timestamp = new Date()
  const [row] = await database
    .insert(customShellMedia)
    .values({
      id: uuid(),
      workspaceId,
      userId: ownerId,
      filename: `${uuid()}.mp4`,
      originalName: "walk.mp4",
      fileSize: 1000,
      mimeType: fileType === "video" ? "video/mp4" : "image/png",
      fileType,
      storagePath: `${ownerId}/${uuid()}`,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()
  return row
}

// A 3 second clip 60 seconds into a long walk, and the part its copy covers:
// back 2 seconds for a blend into it and on 1 past its end, out to whole 5s.
const PART = { fromMs: 55_000, toMs: 65_000 }
function clipOf(mediaId: string, trimStartMs = 60_000) {
  return { id: `clip-${trimStartMs}`, mediaId, trimStartMs, durationMs: 3000, sourceDurationMs: 1_200_000 }
}

describe("the steadying itself", () => {
  it("smooths over half a second either side, whatever the frame rate", () => {
    expect([steadySmoothing(60_000 / 1001), steadySmoothing(30), steadySmoothing(24), steadySmoothing(null)]).toEqual([30, 15, 12, 15])
  })

  it("uses an ffmpeg that has vidstab, and none rather than deshake", async () => {
    const plain = " .. deshake  V->V  Stabilize shaky video."
    const full = `${plain}\n .. vidstabdetect  V->V  Pass 1`
    expect(await steadyFfmpeg(async () => full)).toBe("ffmpeg")
    expect(await steadyFfmpeg(async (command) => (command === "ffmpeg" ? plain : full))).toContain("ffmpeg-full")
    expect(
      await steadyFfmpeg(async (command) => {
        if (command !== "ffmpeg") throw new Error("ffmpeg is not installed")
        return plain
      })
    ).toBeNull()
  })
})

describe("a steadied copy of part of a video", () => {
  it("is queued once for a part, the first time it is asked for", async () => {
    const take = await insertFile(user.id)
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)).toEqual({ status: "preparing" })
    await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)
    const rows = await database.select().from(videoMediaSteadyCopies)
    expect(rows.map((row) => [row.id, row.mediaId, row.fromMs, row.toMs, row.status])).toEqual([
      [`${take.id}:55000-65000`, take.id, 55_000, 65_000, "queued"],
    ])
  })

  it("is only for the person's own videos", async () => {
    const theirs = await insertFile(other.id)
    const picture = await insertFile(user.id, "image")
    await expect(requestOwnedSteadyCopy(user.id, theirs.id, PART, {}, database)).rejects.toThrow("Media not found")
    await expect(requestOwnedSteadyCopy(user.id, picture.id, PART, {}, database)).rejects.toThrow(STEADY_NOT_VIDEO_MESSAGE)
  })

  it("hands back where to play it once ready, and a failure's reason with a fresh try", async () => {
    const take = await insertFile(user.id)
    await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)
    await database.update(videoMediaSteadyCopies).set({ status: "error", error: "it ran out of time after 30 minutes", attempts: 3 })
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)).toEqual({
      status: "failed",
      error: "it ran out of time after 30 minutes",
    })
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, { retry: true }, database)).toEqual({ status: "preparing" })
    await database.update(videoMediaSteadyCopies).set({ status: "ready", storagePath: "video/steady/a.mp4", fileSize: 5 })
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)).toEqual({
      status: "ready",
      url: expect.stringContaining("video/steady/a.mp4"),
      fromMs: 55_000,
      toMs: 65_000,
    })
  })

  it("uses a finished copy that holds the part, and makes a new one for a part it does not", async () => {
    const take = await insertFile(user.id)
    await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)
    await database.update(videoMediaSteadyCopies).set({ status: "ready", storagePath: "video/steady/a.mp4", fileSize: 5 })
    // Trimmed shorter: still inside the copy, so nothing new is made.
    expect(await requestOwnedSteadyCopy(user.id, take.id, { fromMs: 60_000, toMs: 65_000 }, {}, database)).toMatchObject({
      status: "ready",
      fromMs: 55_000,
    })
    // Trimmed longer: a new part.
    expect(await requestOwnedSteadyCopy(user.id, take.id, { fromMs: 55_000, toMs: 70_000 }, {}, database)).toEqual({
      status: "preparing",
    })
    expect((await database.select().from(videoMediaSteadyCopies)).length).toBe(2)
  })

  it("refuses a 21st part of one file while 20 are still waiting, but still answers for those 20", async () => {
    const take = await insertFile(user.id)
    for (let index = 0; index < 20; index += 1) {
      await requestOwnedSteadyCopy(user.id, take.id, { fromMs: index * 5000, toMs: index * 5000 + 10_000 }, {}, database)
    }
    await expect(
      requestOwnedSteadyCopy(user.id, take.id, { fromMs: 500_000, toMs: 510_000 }, {}, database)
    ).rejects.toThrow(STEADY_TOO_MANY_MESSAGE)
    expect(await requestOwnedSteadyCopy(user.id, take.id, { fromMs: 0, toMs: 10_000 }, {}, database)).toEqual({ status: "preparing" })
  })

  it("keeps a copy with its grain cleaned up apart, by strength, and never gives one to an export", async () => {
    const take = await insertFile(user.id)
    const clip = clipOf(take.id)
    const medium = { steady: false, grain: "medium" } as const
    const both = { steady: true, grain: "medium" } as const
    await requestOwnedSteadyCopy(user.id, take.id, PART, { kind: medium }, database)
    await requestOwnedSteadyCopy(user.id, take.id, PART, { kind: both }, database)
    await database.update(videoMediaSteadyCopies).set({ status: "ready", storagePath: "video/steady/clean.mp4", fileSize: 5 })
    const rows = await database.select().from(videoMediaSteadyCopies)
    expect(rows.map((row) => [row.id, row.steady, row.grain]).sort()).toEqual([
      [`${take.id}:55000-65000~medium`, false, "medium"],
      [`${take.id}:55000-65000~steady-medium`, true, "medium"],
    ])
    // Trimmed shorter it is reused, and another strength or a longer part is a new copy.
    expect(await requestOwnedSteadyCopy(user.id, take.id, { fromMs: 60_000, toMs: 65_000 }, { kind: medium }, database)).toMatchObject({ status: "ready" })
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, { kind: { steady: false, grain: "strong" } }, database)).toEqual({ status: "preparing" })
    expect(await requestOwnedSteadyCopy(user.id, take.id, { fromMs: 55_000, toMs: 70_000 }, { kind: medium }, database)).toEqual({ status: "preparing" })
    // An export with Steady on waits for the steadied copy, whatever cleaned ones there are.
    await expect(steadyCopiesForRender([clip], database)).rejects.toThrow(STEADY_NOT_READY_MESSAGE)
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)).toEqual({ status: "preparing" })
  })

  it("counts 20 cleaned copies waiting on their own, so they never keep out a steadied one", async () => {
    const take = await insertFile(user.id)
    const kind = { steady: false, grain: "light" } as const
    for (let index = 0; index < 20; index += 1) {
      await requestOwnedSteadyCopy(user.id, take.id, { fromMs: index * 5000, toMs: index * 5000 + 10_000 }, { kind }, database)
    }
    const next = { fromMs: 500_000, toMs: 510_000 }
    await expect(requestOwnedSteadyCopy(user.id, take.id, next, { kind }, database)).rejects.toThrow(GRAIN_TOO_MANY_MESSAGE)
    expect(await requestOwnedSteadyCopy(user.id, take.id, next, {}, database)).toEqual({ status: "preparing" })
    const picture = await insertFile(user.id, "image")
    await expect(requestOwnedSteadyCopy(user.id, picture.id, PART, { kind }, database)).rejects.toThrow(GRAIN_NOT_VIDEO_MESSAGE)
  })

  it("lets a copy of the whole file, made before parts, serve every part", async () => {
    const take = await insertFile(user.id)
    await requestOwnedSteadyCopy(user.id, take.id, null, {}, database)
    await database.update(videoMediaSteadyCopies).set({ status: "ready", storagePath: "video/steady/whole.mp4", fileSize: 5 })
    const [row] = await database.select().from(videoMediaSteadyCopies)
    expect(row.id).toBe(take.id)
    expect(await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)).toMatchObject({
      status: "ready",
      fromMs: null,
      toMs: null,
    })
  })

  it("stops an export with a sentence while a clip's copy is missing or failed", async () => {
    const take = await insertFile(user.id)
    const clip = clipOf(take.id)
    await expect(steadyCopiesForRender([clip], database)).rejects.toThrow(STEADY_NOT_READY_MESSAGE)
    await requestOwnedSteadyCopy(user.id, take.id, PART, {}, database)
    await database.update(videoMediaSteadyCopies).set({ status: "error" })
    await expect(steadyCopiesForRender([clip], database)).rejects.toThrow(STEADY_FAILED_MESSAGE)
    await database.update(videoMediaSteadyCopies).set({ status: "ready", storagePath: "video/steady/a.mp4", fileSize: 5 })
    expect(await steadyCopiesForRender([clip], database)).toEqual(
      new Map([
        [
          clip.id,
          { key: `${take.id}:55000-65000`, mediaId: take.id, storagePath: "video/steady/a.mp4", fileSize: 5, fromMs: 55_000, toMs: 65_000 },
        ],
      ])
    )
    // A clip further along the same file has no copy yet.
    await expect(steadyCopiesForRender([clip, clipOf(take.id, 300_000)], database)).rejects.toThrow(STEADY_NOT_READY_MESSAGE)
  })
})

describe("why a steadied copy failed", () => {
  it("says it ran out of time only when the time limit stopped ffmpeg", () => {
    const stopped = new Error("ffmpeg exited with null: frame= 1200 fps=3")
    const why = steadyFailure(stopped, 30 * 60_000, 30 * 60_000 + 50)
    expect(why).toBeInstanceOf(SteadyFailure)
    expect((why as Error).message).toBe("it ran out of time after 30 minutes")
    // Stopped long before the limit, such as by running out of memory.
    expect((steadyFailure(stopped, 30 * 60_000, 4 * 60_000) as Error).message).toBe("ffmpeg was stopped before it finished")
  })

  it("gives ffmpeg's last useful line, with no storage address in it", () => {
    const why = steadyFailure(
      new Error(
        "ffmpeg exited with 1: [hevc] decoding\nhttps://media.example.test/u/walk.mp4: Server returned 403 Forbidden\nConversion failed!\n"
      ),
      60_000,
      1000
    )
    expect((why as Error).message).toBe("the video: Server returned 403 Forbidden")
  })

  it("leaves any other error as it is", () => {
    const other = new Error("disk full")
    expect(steadyFailure(other, 60_000, 1000)).toBe(other)
  })
})
