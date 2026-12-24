import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorClip } from "@/components/video-editor/editor-store"
import { countKinds, findKey, patchClipStretch, reviewRows, rowsToCheck } from "@/lib/video/review-list"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { DEFAULT_WALK_EDIT_SETTINGS } from "@/lib/video/walk-edit-settings"
import type { WalkScanMetrics } from "@/lib/video/walk-scan"

type Track = ProjectTimeline["tracks"][number]

const video = (id: string, startMs: number, durationMs: number, trimStartMs: number): EditorClip => ({
  id,
  kind: "video",
  name: id,
  mediaId: "walk",
  startMs,
  durationMs,
  trimStartMs,
  sourceDurationMs: 600_000,
})
const footage = (clips: EditorClip[]): Track[] => [{ id: "footage", muted: false, clips }]

// 120 seconds of file, dark from 20 to 30 seconds and from 80 to 90.
function scan(): WalkScanMetrics {
  const steps = 240
  const flat = (value: number) => Array.from({ length: steps }, () => value)
  const bright = flat(120)
  for (let i = 40; i < 60; i++) bright[i] = 10
  for (let i = 160; i < 180; i++) bright[i] = 10
  return { stepMs: 500, bright, sharp: flat(200), spread: flat(50), change: flat(100), jolt: flat(5), loud: flat(-30) }
}

describe("the Review list", () => {
  const scans = new Map([["walk", scan()]])

  it("places each find where its clip plays it, leaves out what was cut away or kept, and lists the marks", () => {
    // The file's 0 to 40 seconds, then its 70 to 120 at 40 seconds on the timeline.
    const tracks = footage([video("a", 0, 40_000, 0), video("b", 40_000, 50_000, 70_000)])
    const rows = reviewRows({ tracks, scans, settings: DEFAULT_WALK_EDIT_SETTINGS, marks: [{ id: "m", startMs: 5_000, endMs: 7_000 }], kept: [] })
    expect(rows.map((row) => [row.kind, row.startMs, row.endMs, row.clipId ?? row.markId])).toEqual([
      ["marked", 5_000, 7_000, "m"],
      ["dark", 20_000, 30_000, "a"],
      ["dark", 50_000, 60_000, "b"],
    ])
    const kept = reviewRows({ tracks, scans, settings: DEFAULT_WALK_EDIT_SETTINGS, marks: [], kept: [findKey("walk", "dark", 20_000)] })
    expect(kept.map((row) => row.startMs)).toEqual([50_000])
  })

  it("counts each kind that has rows, in one order however the rows come", () => {
    const row = (kind: "shaky" | "music" | "marked", startMs: number) => ({ key: `${kind}${startMs}`, kind, startMs, endMs: startMs + 1_000 })
    expect(countKinds([row("shaky", 0), row("marked", 5_000), row("music", 9_000), row("shaky", 20_000)])).toEqual([
      ["music", 1],
      ["shaky", 2],
      ["marked", 1],
    ])
    expect(countKinds([])).toEqual([])
  })

  it("splits a loud stretch off its clip and lowers only that piece, as one Undo step", () => {
    const tracks = footage([video("a", 0, 60_000, 0)])
    const lowered = patchClipStretch(tracks, "a", 20_000, 30_000, { volume: 0.25 }, (() => { let n = 0; return () => `p${++n}` })())
    expect(lowered[0].clips.map((clip) => [clip.startMs, clip.durationMs, clip.trimStartMs, clip.volume])).toEqual([
      [0, 20_000, 0, undefined],
      [20_000, 10_000, 20_000, 0.25],
      [30_000, 30_000, 30_000, undefined],
    ])
    let state = createInitialEditorState({ aspect: "16:9", tracks })
    state = editorReducer(state, { type: "REVIEW_PATCH", clipId: "a", startMs: 20_000, endMs: 30_000, patch: { steady: true } })
    expect(state.tracks[0].clips).toHaveLength(3)
    expect(state.tracks[0].clips[1].steady).toBe(true)
    // Only Keep takes a find off the list.
    expect(state.reviewKept).toEqual([])
    state = editorReducer(state, { type: "UNDO" })
    expect(state.tracks[0].clips).toHaveLength(1)
  })

  it("lowers the wind on a windy stretch alone, keeps its row as Wind lowered, and takes it back", () => {
    // 120 seconds of file, a gust from 20 to 30 seconds: rumble 20 dB up and nearly all of the sound.
    const windy = scan()
    windy.bright = windy.bright.map(() => 120)
    windy.low = windy.loud.map((_, step) => (step >= 40 && step < 60 ? 95 : 20))
    windy.loud = windy.loud.map((_, step) => (step >= 40 && step < 60 ? -15 : -30))
    const scanned = new Map([["walk", windy]])
    const rowsOf = (tracks: Track[]) => reviewRows({ tracks, scans: scanned, settings: DEFAULT_WALK_EDIT_SETTINGS, marks: [], kept: [] })
    const tracks = footage([video("a", 0, 60_000, 0)])
    expect(rowsOf(tracks).map((row) => [row.kind, row.startMs, row.endMs, row.lowered])).toEqual([["windy", 20_000, 30_000, undefined]])
    expect(rowsToCheck(rowsOf(tracks))).toHaveLength(1)

    let state = createInitialEditorState({ aspect: "16:9", tracks })
    state = editorReducer(state, { type: "REVIEW_PATCH", clipId: "a", startMs: 20_000, endMs: 30_000, patch: { wind: "medium" } })
    expect(state.tracks[0].clips.map((clip) => [clip.startMs, clip.durationMs, clip.wind])).toEqual([
      [0, 20_000, undefined],
      [20_000, 10_000, "medium"],
      [30_000, 30_000, undefined],
    ])
    // The row stays, marked, and is no longer one to check. Only Cut and Keep take it away.
    const fixed = rowsOf(state.tracks)
    expect(fixed.map((row) => [row.kind, row.startMs, row.endMs, row.lowered])).toEqual([["windy", 20_000, 30_000, true]])
    expect(rowsToCheck(fixed)).toEqual([])

    // Wind back: the piece plays as recorded again.
    const back = editorReducer(state, { type: "REVIEW_PATCH", clipId: fixed[0].clipId!, startMs: 20_000, endMs: 30_000, patch: { wind: undefined } })
    expect(back.tracks[0].clips.map((clip) => clip.wind)).toEqual([undefined, undefined, undefined])
    expect(rowsOf(back.tracks).map((row) => row.lowered)).toEqual([undefined])

    // One Undo step.
    state = editorReducer(state, { type: "UNDO" })
    expect(state.tracks[0].clips).toHaveLength(1)

    // A clip whose wind was lowered as a whole, in its Sound card, lists no Windy row.
    expect(rowsOf(footage([{ ...video("a", 0, 60_000, 0), wind: "strong" }]))).toEqual([])
  })

  it("keeps a kept shake off the list when the level is made stricter, though it then starts later", () => {
    // Shake that builds: over Medium's line from 20 to 30 seconds, over Only the worst's from 23 to 29.
    const shaky = scan()
    shaky.bright = shaky.bright.map(() => 120)
    shaky.jolt = shaky.jolt.map((_, step) => (step >= 46 && step < 58 ? 60 : step >= 40 && step < 60 ? 18 : 5))
    const scanned = new Map([["walk", shaky]])
    const tracks = footage([video("a", 0, 60_000, 0)])
    const at = (level: "low" | "medium", kept: string[]) =>
      reviewRows({ tracks, scans: scanned, settings: { ...DEFAULT_WALK_EDIT_SETTINGS, finders: { ...DEFAULT_WALK_EDIT_SETTINGS.finders, shaky: { on: true, level } } }, marks: [], kept })
    const [medium] = at("medium", [])
    const [worst] = at("low", [])
    expect(medium.kind).toBe("shaky")
    expect(worst.startMs).toBeGreaterThan(medium.startMs)
    expect(at("low", [medium.key])).toEqual([])
    expect(at("medium", [medium.key])).toEqual([])
  })

  it("cuts every ticked stretch at once and closes the gaps, as one Undo step", () => {
    let state = createInitialEditorState({ aspect: "16:9", tracks: footage([video("a", 0, 60_000, 0)]) })
    state = editorReducer(state, { type: "REVIEW_CUT", stretches: [{ startMs: 10_000, endMs: 20_000 }, { startMs: 40_000, endMs: 50_000 }, { startMs: 15_000, endMs: 22_000 }] })
    const clips = state.tracks[0].clips
    expect(clips.map((clip) => [clip.startMs, clip.durationMs, clip.trimStartMs])).toEqual([
      [0, 10_000, 0],
      [10_000, 18_000, 22_000],
      [28_000, 10_000, 50_000],
    ])
    expect(editorReducer(state, { type: "UNDO" }).tracks[0].clips).toHaveLength(1)
  })
})
