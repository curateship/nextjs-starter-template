import { describe, expect, it } from "vitest"

import { exportProgressText, stopExportsLabel } from "@/lib/video/export-status"

const waiting = { status: "queued" as const, error_message: null, queue_position: null, started_at: null, progress: null }

describe("an export's progress line", () => {
  it("says how many are ahead of a waiting export", () => {
    expect(exportProgressText({ ...waiting, queue_position: 3 }, null)).toBe("Waiting, 2 ahead of it")
    expect(exportProgressText({ ...waiting, queue_position: 1 }, null)).toBe("Waiting to start…")
    expect(exportProgressText(waiting, null)).toBe("Waiting to start…")
  })

  it("gives the worker's own words when it waits for disk room", () => {
    expect(
      exportProgressText({ ...waiting, error_message: "Waiting for room on the server's disk" }, null)
    ).toBe("Waiting for room on the server's disk")
  })

  it("counts a running export from when the worker began", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-11-06T10:00:00.000Z" }
    expect(exportProgressText(running, Date.parse("2026-11-06T10:02:14.000Z"))).toBe(
      "Making it now · 2:14 so far"
    )
    expect(exportProgressText(running, null)).toBe("Making it now…")
    expect(exportProgressText({ ...running, started_at: null }, Date.now())).toBe("Making it now…")
  })

  it("says how much of the film is made, beside how long it has run", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-06T20:00:00.000Z" }
    const now = Date.parse("2026-12-06T20:03:17.000Z")
    const picture = { stage: "picture" as const, done_ms: 760_000, of_ms: 1_857_000 }
    expect(exportProgressText({ ...running, progress: picture }, now)).toBe("12:40 of 30:57 made · 3:17 so far")
    expect(exportProgressText({ ...running, progress: picture }, null)).toBe("12:40 of 30:57 made…")
    // ffmpeg's last report can run a frame past the end.
    expect(exportProgressText({ ...running, progress: { ...picture, done_ms: 1_857_400 } }, now)).toBe(
      "30:57 of 30:57 made · 3:17 so far"
    )
  })

  it("names the steps after the picture", () => {
    const running = { ...waiting, status: "running" as const, started_at: "2026-12-06T20:00:00.000Z" }
    const now = Date.parse("2026-12-06T20:41:02.000Z")
    const done = { done_ms: 1_857_000, of_ms: 1_857_000 }
    expect(exportProgressText({ ...running, progress: { stage: "sound", ...done } }, now)).toBe(
      "Evening out the sound · 41:02 so far"
    )
    expect(exportProgressText({ ...running, progress: { stage: "saving", ...done } }, now)).toBe(
      "Saving the file · 41:02 so far"
    )
  })

  it("ignores progress left on an export that is not running", () => {
    const progress = { stage: "picture" as const, done_ms: 1000, of_ms: 2000 }
    expect(exportProgressText({ ...waiting, progress }, null)).toBe("Waiting to start…")
  })
})

describe("the Stop button", () => {
  it("names how many it stops", () => {
    expect(stopExportsLabel(1)).toBe("Stop export")
    expect(stopExportsLabel(3)).toBe("Stop all 3 exports")
  })
})
