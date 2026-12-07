import { describe, expect, it } from "vitest"

import { exportProgressView, pictureMsLeft, timeLeftText } from "@/lib/video/export-status"

const waiting = { status: "queued" as const, error_message: null, queue_position: null, started_at: null, progress: null }

describe("a waiting or running export's card", () => {
  const text = (view: ReturnType<typeof exportProgressView>) =>
    [[view.done, view.words].filter(Boolean).join(" "), view.side].filter(Boolean).join(" | ")

  it("says how many are ahead of a waiting export", () => {
    expect(text(exportProgressView({ ...waiting, queue_position: 3 }, null))).toBe("Waiting, 2 ahead of it")
    expect(text(exportProgressView({ ...waiting, queue_position: 1 }, null))).toBe("Waiting to start…")
    expect(exportProgressView(waiting, null)).toEqual({
      done: null,
      words: "Waiting to start…",
      fraction: 0,
      side: null,
      running: false,
    })
  })

  it("gives the worker's own words when it waits for disk room", () => {
    expect(
      exportProgressView({ ...waiting, error_message: "Waiting for room on the server's disk" }, null).words
    ).toBe("Waiting for room on the server's disk")
  })

  it("says the clips are being made ready before the first report, counted from when the worker began", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-11-06T10:00:00.000Z" }
    expect(text(exportProgressView(running, Date.parse("2026-11-06T10:02:14.000Z")))).toBe(
      "Getting the clips ready | 2:14 so far"
    )
    expect(text(exportProgressView(running, null))).toBe("Getting the clips ready")
    expect(text(exportProgressView({ ...running, started_at: null }, Date.now()))).toBe("Getting the clips ready")
  })

  it("says the sound is being mixed before a picture made in parts", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-07T04:00:00.000Z" }
    const mixing = { stage: "mixing" as const, done_ms: 0, of_ms: 1_857_000 }
    expect(text(exportProgressView({ ...running, progress: mixing }, Date.parse("2026-12-07T04:06:30.000Z")))).toBe(
      "Mixing the sound | 6:30 so far"
    )
  })

  it("says how much of the film is exported and fills the bar with it", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-06T20:00:00.000Z" }
    const now = Date.parse("2026-12-06T20:03:17.000Z")
    const picture = { stage: "picture" as const, done_ms: 493_000, of_ms: 1_857_000 }
    const view = exportProgressView({ ...running, progress: picture }, now)
    expect(text(view)).toBe("8:13 of 30:57 exported | 3:17 so far")
    expect(view.fraction).toBeCloseTo(493 / 1857)
    // ffmpeg's last report can run a frame past the end.
    const over = exportProgressView({ ...running, progress: { ...picture, done_ms: 1_857_400 } }, now)
    expect(text(over)).toBe("30:57 of 30:57 exported | 3:17 so far")
    expect(over.fraction).toBe(1)
  })

  it("says the time left once the page has watched the picture long enough", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-07T03:39:00.000Z" }
    const now = Date.parse("2026-12-07T04:10:00.000Z")
    const picture = { stage: "picture" as const, done_ms: 493_000, of_ms: 1_857_000 }
    // 15 seconds of film made in 60 seconds of watching: a quarter of real time.
    const first = { doneMs: 478_000, at: now - 60_000 }
    const last = { doneMs: 493_000, at: now }
    expect(exportProgressView({ ...running, progress: picture }, now, { first, last }).side).toBe("~91 min left")
    // Watched too briefly to tell: how long it has run instead.
    const brief = { first: { doneMs: 490_000, at: now - 10_000 }, last }
    expect(exportProgressView({ ...running, progress: picture }, now, brief).side).toBe("31:00 so far")
  })

  it("names the steps after the picture, with the bar full", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-06T20:00:00.000Z" }
    const now = Date.parse("2026-12-06T20:41:02.000Z")
    const done = { done_ms: 1_857_000, of_ms: 1_857_000 }
    const sound = exportProgressView({ ...running, progress: { stage: "sound", ...done } }, now)
    expect(text(sound)).toBe("Evening out the sound | 41:02 so far")
    expect(sound.fraction).toBe(1)
    expect(text(exportProgressView({ ...running, progress: { stage: "saving", ...done } }, now))).toBe(
      "Saving the file | 41:02 so far"
    )
  })

  it("ignores progress left on an export that is not running", () => {
    const progress = { stage: "picture" as const, done_ms: 1000, of_ms: 2000 }
    expect(exportProgressView({ ...waiting, progress }, null).words).toBe("Waiting to start…")
  })
})

describe("the time left", () => {
  it("goes by the speed between the two moments seen, and waits until it has one", () => {
    expect(pictureMsLeft({ doneMs: 0, at: 0 }, { doneMs: 30_000, at: 60_000 }, 90_000)).toBe(120_000)
    expect(pictureMsLeft({ doneMs: 0, at: 0 }, { doneMs: 0, at: 60_000 }, 90_000)).toBeNull()
    expect(pictureMsLeft({ doneMs: 0, at: 0 }, { doneMs: 5_000, at: 19_000 }, 90_000)).toBeNull()
  })

  it("rounds minutes up and says so under a minute", () => {
    expect(timeLeftText(78.2 * 60_000)).toBe("~79 min left")
    expect(timeLeftText(59_000)).toBe("Under a minute left")
  })
})
