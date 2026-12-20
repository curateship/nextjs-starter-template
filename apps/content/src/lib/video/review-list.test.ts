import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorClip } from "@/components/video-editor/editor-store"
import { countKinds, findKey, patchClipStretch, reviewRows } from "@/lib/video/review-list"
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

  it("splits a loud stretch off its clip and lowers only that piece, as one Undo step that keeps the find", () => {
    const tracks = footage([video("a", 0, 60_000, 0)])
    const lowered = patchClipStretch(tracks, "a", 20_000, 30_000, { volume: 0.25 }, (() => { let n = 0; return () => `p${++n}` })())
    expect(lowered[0].clips.map((clip) => [clip.startMs, clip.durationMs, clip.trimStartMs, clip.volume])).toEqual([
      [0, 20_000, 0, undefined],
      [20_000, 10_000, 20_000, 0.25],
      [30_000, 30_000, 30_000, undefined],
    ])
    let state = createInitialEditorState({ aspect: "16:9", tracks })
    state = editorReducer(state, { type: "REVIEW_PATCH", clipId: "a", startMs: 20_000, endMs: 30_000, patch: { steady: true }, key: "walk:shaky:20000" })
    expect(state.tracks[0].clips).toHaveLength(3)
    expect(state.tracks[0].clips[1].steady).toBe(true)
    expect(state.reviewKept).toEqual(["walk:shaky:20000"])
    state = editorReducer(state, { type: "UNDO" })
    expect(state.tracks[0].clips).toHaveLength(1)
    expect(state.reviewKept).toEqual([])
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
