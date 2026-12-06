import { describe, expect, it } from "vitest"

import {
  addSubtitle,
  changeSubtitle,
  MAX_SUBTITLE_LINES,
  NEW_SUBTITLE_MS,
  removeSubtitles,
  subtitleAt,
  subtitleRoom,
  subtitlesInWindow,
  SUBTITLE_NO_ROOM_MESSAGE,
  SUBTITLES_FULL_MESSAGE,
  type Subtitle,
} from "@/lib/video/subtitles"

const line = (id: string, startMs: number, endMs: number, text = id): Subtitle => ({ id, startMs, endMs, text })

describe("a video's subtitles", () => {
  it("adds a 2 second line at the playhead, shorter when the next line starts sooner", () => {
    const first = addSubtitle([], 1_000, "a")
    expect(first).toMatchObject({ line: { startMs: 1_000, endMs: 1_000 + NEW_SUBTITLE_MS, text: "" } })
    const squeezed = addSubtitle([line("next", 2_000, 3_000)], 1_000, "b")
    expect(squeezed).toMatchObject({ line: { startMs: 1_000, endMs: 2_000 } })
  })

  it("starts a line added inside another where that one ends, so three typed in a row never overlap", () => {
    let lines: Subtitle[] = []
    let at = 0
    for (const id of ["a", "b", "c"]) {
      const added = addSubtitle(lines, at, id)
      if (typeof added === "string") throw new Error(added)
      lines = added.lines
      at = added.line.startMs
    }
    expect(lines.map((one) => [one.startMs, one.endMs])).toEqual([
      [0, 2_000],
      [2_000, 4_000],
      [4_000, 6_000],
    ])
  })

  it("says why when there is no room or the video is full", () => {
    expect(addSubtitle([line("a", 1_000, 2_000), line("b", 2_050, 3_000)], 1_500, "c")).toBe(SUBTITLE_NO_ROOM_MESSAGE)
    const full = Array.from({ length: MAX_SUBTITLE_LINES }, (_, index) => line(`l${index}`, index * 10, index * 10 + 5))
    expect(addSubtitle(full, 999_999, "over")).toBe(SUBTITLES_FULL_MESSAGE)
  })

  it("changes, sorts, finds and deletes lines", () => {
    const lines = changeSubtitle([line("a", 0, 1_000), line("b", 2_000, 3_000)], "a", { startMs: 4_000, endMs: 5_000 })
    expect(lines.map((one) => one.id)).toEqual(["b", "a"])
    expect(subtitleAt(lines, 4_999)?.id).toBe("a")
    expect(subtitleAt(lines, 5_000)).toBeNull()
    expect(removeSubtitles(lines, ["a"])).toEqual([line("b", 2_000, 3_000)])
  })

  it("stops a dragged line at its neighbours", () => {
    expect(subtitleRoom([line("a", 0, 1_000), line("b", 2_000, 3_000), line("c", 5_000, 6_000)], "b")).toEqual({
      minMs: 1_000,
      maxMs: 5_000,
    })
  })
})

describe("subtitles matched to an export", () => {
  it("moves a line at 0:10 to 0:15 behind a 5 second intro", () => {
    expect(subtitlesInWindow([line("a", 10_000, 12_000)], { startMs: 0, endMs: null, introMs: 5_000 })).toEqual([
      line("a", 15_000, 17_000),
    ])
  })

  it("counts a part export of 0:08 to 0:30 from its start and leaves out what is outside it", () => {
    const lines = [line("out", 1_000, 2_000), line("edge", 7_000, 9_000), line("a", 10_000, 12_000), line("late", 31_000, 32_000)]
    expect(subtitlesInWindow(lines, { startMs: 8_000, endMs: 30_000, introMs: 0 })).toEqual([
      line("edge", 0, 1_000),
      line("a", 2_000, 4_000),
    ])
  })
})

describe("times typed into a row", () => {
  it("shows minutes, seconds and tenths, and reads what a person types", async () => {
    const { readSubtitleTime, subtitleTime } = await import("@/lib/video/subtitles")
    expect(subtitleTime(61_250)).toBe("1:01.3")
    expect(subtitleTime(3_723_400)).toBe("1:02:03.4")
    expect(readSubtitleTime("1:01.2")).toBe(61_200)
    expect(readSubtitleTime("61.25")).toBe(61_250)
    expect(readSubtitleTime("0:01,5")).toBe(1_500)
    expect(readSubtitleTime("1:02:03")).toBe(3_723_000)
    expect(readSubtitleTime("soon")).toBeNull()
  })
})
