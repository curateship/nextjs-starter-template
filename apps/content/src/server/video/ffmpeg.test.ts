import { spawnSync } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { FFMPEG_TIMED_OUT_MESSAGE, runFfmpeg } from "@/server/video/ffmpeg"

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

describe("stopping ffmpeg partway", () => {
  it.skipIf(!hasFfmpeg)(
    "kills a long run and settles only once the process has gone",
    async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "ffmpeg-stop-"))
      try {
        const out = path.join(dir, "out.mp4")
        const stop = new AbortController()
        // A minute of test picture, far longer than the test waits.
        const run = runFfmpeg(
          ["-f", "lavfi", "-i", "testsrc=duration=60", out],
          "failed",
          stop.signal
        )
        setTimeout(() => stop.abort(new Error("stopped")), 300)

        const startedAt = Date.now()
        await expect(run).rejects.toThrowError("stopped")
        expect(Date.now() - startedAt).toBeLessThan(2_000)

        // The promise settled, so no ffmpeg writing to this folder is left.
        const processes = spawnSync("ps", ["-axo", "command"], {
          encoding: "utf8",
        }).stdout
        expect(processes).not.toContain(out)
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    }
  )

  it.skipIf(!hasFfmpeg)(
    "gives up on a run that passes the time it was given, saying it ran out of time",
    async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "ffmpeg-timeout-"))
      try {
        const run = runFfmpeg(
          ["-f", "lavfi", "-i", "testsrc=duration=60", path.join(dir, "out.mp4")],
          "took too long",
          undefined,
          300
        )
        const startedAt = Date.now()
        // Its own message, not the caller's, so a slow server is told
        // apart from a broken file.
        await expect(run).rejects.toThrowError(FFMPEG_TIMED_OUT_MESSAGE)
        expect(Date.now() - startedAt).toBeLessThan(2_000)
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    }
  )

  it("never starts a run that was stopped before it began", async () => {
    const stop = new AbortController()
    stop.abort(new Error("stopped"))
    await expect(
      runFfmpeg(["-version"], "failed", stop.signal)
    ).rejects.toThrowError("stopped")
  })
})

describe("hearing how far ffmpeg has got", () => {
  it.skipIf(!hasFfmpeg)(
    "reports the seconds made as it goes, up to the film's length",
    async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "ffmpeg-progress-"))
      try {
        const heard: number[] = []
        await runFfmpeg(
          ["-f", "lavfi", "-i", "testsrc=duration=3:size=320x180:rate=30", "-c:v", "libx264", path.join(dir, "out.mp4")],
          "failed",
          undefined,
          undefined,
          (seconds) => heard.push(seconds)
        )
        expect(heard.length).toBeGreaterThan(0)
        // Never backwards, and the last report is the whole film.
        expect(heard).toEqual([...heard].sort((a, b) => a - b))
        expect(heard[heard.length - 1]).toBeCloseTo(3, 0)
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    }
  )
})
