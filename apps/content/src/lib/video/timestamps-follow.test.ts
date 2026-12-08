import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorClip } from "@/components/video-editor/editor-store"
import { followTime, followTimestamps } from "@/lib/video/timestamps-follow"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"

type Track = ProjectTimeline["tracks"][number]

const video = (id: string, startMs: number, durationMs: number, trimStartMs = 0, extra: Partial<EditorClip> = {}): EditorClip => ({
  id,
  kind: "video",
  name: id,
  mediaId: "walk",
  startMs,
  durationMs,
  trimStartMs,
  sourceDurationMs: 600_000,
  ...extra,
})
const footage = (clips: EditorClip[]): Track[] => [{ id: "footage", muted: false, clips }]

describe("timestamps follow the cut", () => {
  const before = footage([video("a", 0, 60_000), video("b", 60_000, 60_000, 60_000)])

  it("moves a time with its footage when a stretch before it is cut", () => {
    const state = editorReducer(createInitialEditorState({ aspect: "16:9", tracks: before }), {
      type: "UPDATE_CLIP",
      clipId: "a",
      patch: { durationMs: 40_000 },
      ripple: true,
    })
    expect(followTime(before, state.tracks, 90_000)).toBe(70_000)
    expect(followTime(before, state.tracks, 10_000)).toBe(10_000)
  })

  it("puts a time inside a cut where the footage picks up again", () => {
    const after = footage([video("a", 0, 20_000), video("a2", 20_000, 30_000, 30_000), video("b", 50_000, 60_000, 60_000)])
    expect(followTime(before, after, 25_000)).toBe(20_000)
    // The whole clip under it went: the next clip's start.
    const without = footage([video("b", 0, 60_000, 60_000)])
    expect(followTime(before, without, 30_000)).toBe(0)
    expect(followTime(before, without, 75_000)).toBe(15_000)
  })

  it("keeps 0:00, and rewrites only the timestamp lines that moved, in their own style", () => {
    const after = footage([video("b", 0, 60_000, 60_000)])
    const words = "Walk with me.\n00:00 Start\n01:30 Union Station\n0:45 The square"
    expect(followTimestamps(words, before, after)).toBe("Walk with me.\n00:00 Start\n00:30 Union Station\n0:00 The square")
    expect(followTimestamps(words, before, before)).toBe(words)
  })

  it("leaves a time over a gap at its distance from the clip after it", () => {
    const gapped = footage([video("a", 10_000, 50_000)])
    const moved = footage([video("a", 20_000, 50_000)])
    expect(followTime(gapped, moved, 5_000)).toBe(15_000)
  })
})
