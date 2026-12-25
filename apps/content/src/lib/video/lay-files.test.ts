import { describe, expect, it } from "vitest"

import {
  createInitialEditorState,
  editorReducer,
  type EditorClip,
  type EditorTrack,
} from "@/components/video-editor/editor-store"
import { layFiles } from "@/lib/video/lay-files"

const clip = (id: string, startMs: number, durationMs: number, extra: Partial<EditorClip> = {}): EditorClip => ({
  id,
  kind: "video",
  name: id,
  mediaId: `media-${id}`,
  startMs,
  durationMs,
  trimStartMs: 0,
  sourceDurationMs: durationMs,
  ...extra,
})
const words = (id: string, startMs: number, durationMs: number) =>
  clip(id, startMs, durationMs, { kind: "text", text: id, mediaId: undefined, sourceDurationMs: undefined })

let ids = 0
const newId = () => `new-${++ids}`

/** Words, two pieces of a walk, and the music under them. */
const walk = (): EditorTrack[] => [
  { id: "words", muted: false, clips: [words("title", 12_000, 4_000)] },
  { id: "footage", muted: false, clips: [clip("a", 0, 10_000), clip("b", 10_000, 10_000)] },
  { id: "music", muted: false, duck: true, clips: [clip("song", 0, 20_000, { kind: "audio" })] },
]
const files = [clip("one", 0, 3_000), clip("two", 0, 2_000)]

function laid(tracks: EditorTrack[], clips: EditorClip[], atMs: number, trackId?: string) {
  const answer = layFiles(tracks, clips, atMs, trackId, newId)
  if ("refusal" in answer) throw new Error(answer.refusal)
  return answer
}
const places = (tracks: EditorTrack[], id: string) =>
  tracks.find((track) => track.id === id)!.clips.map((one) => [one.id, one.startMs, one.durationMs])

describe("several files dragged out of Media together", () => {
  it("lays them end to end between two clips, and what comes after moves later on every track but the music", () => {
    const { tracks } = laid(walk(), files, 10_400, "footage")
    expect(places(tracks, "footage")).toEqual([
      ["a", 0, 10_000],
      ["one", 10_000, 3_000],
      ["two", 13_000, 2_000],
      ["b", 15_000, 10_000],
    ])
    expect(places(tracks, "words")).toEqual([["title", 17_000, 4_000]])
    expect(places(tracks, "music")).toEqual([["song", 0, 20_000]])
  })

  it("goes to the nearest edge of a clip it is let go over, to the start, and to the end", () => {
    expect(places(laid(walk(), files, 14_000, "footage").tracks, "footage").map(([id]) => id)).toEqual(["a", "one", "two", "b"])
    expect(places(laid(walk(), files, 4_000, "footage").tracks, "footage").map(([id]) => id)).toEqual(["one", "two", "a", "b"])
    expect(places(laid(walk(), files, 90_000, "footage").tracks, "footage").slice(2)).toEqual([
      ["one", 20_000, 3_000],
      ["two", 23_000, 2_000],
    ])
  })

  it("starts an empty video at 0:00", () => {
    const empty: EditorTrack[] = [{ id: "footage", muted: false, clips: [] }]
    expect(places(laid(empty, files, 45_000, "footage").tracks, "footage")[0]).toEqual(["one", 0, 3_000])
    expect(laid([], files, 45_000).tracks).toHaveLength(1)
  })

  it("puts sound files on a track of their own from the same spot, and a drop on the music track goes to the footage", () => {
    const { tracks } = laid(walk(), [...files, clip("street", 0, 5_000, { kind: "audio" })], 9_000, "music")
    expect(places(tracks, "footage").map(([id]) => id)).toEqual(["a", "one", "two", "b"])
    expect(tracks).toHaveLength(4)
    expect(tracks[3].clips.map((one) => [one.id, one.startMs])).toEqual([["street", 10_000]])
    // Sounds alone make no room: nothing under them has to move.
    const alone = laid(walk(), [clip("street", 0, 5_000, { kind: "audio" })], 9_000, "footage").tracks
    expect(places(alone, "footage")).toEqual(places(walk(), "footage"))
    expect(alone[3].clips[0].startMs).toBe(9_000)
  })

  it("never goes in before the end of the Clip preview at the start", () => {
    const tracks = walk()
    tracks[1].clips = [clip("p", 0, 5_000, { preview: "clip" }), clip("a", 5_000, 10_000)]
    expect(places(laid(tracks, files, 100, "footage").tracks, "footage").map(([id]) => id)).toEqual(["p", "one", "two", "a"])
  })

  it("refuses the whole drop when a track would hold too many clips", () => {
    const full: EditorTrack[] = [
      { id: "footage", muted: false, clips: Array.from({ length: 499 }, (_, index) => clip(`c${index}`, index * 1000, 1000)) },
    ]
    expect(layFiles(full, files, 0, "footage", newId)).toEqual({
      refusal: "A track holds 500 clips and this would make 501, so nothing was added.",
    })
  })

  it("is one Undo, picks the new clips, and takes the subtitles after the spot along", () => {
    const state = createInitialEditorState({
      aspect: "16:9",
      tracks: walk(),
      subtitles: [
        { id: "s1", startMs: 2_000, endMs: 4_000, text: "before" },
        { id: "s2", startMs: 12_000, endMs: 14_000, text: "after" },
      ],
    })
    const next = editorReducer(state, { type: "LAY_FILES", ...laid(state.tracks, files, 10_000, "footage") })
    expect(next.selectedClipIds).toEqual(["one", "two"])
    expect(next.subtitles.map((line) => [line.id, line.startMs])).toEqual([
      ["s1", 2_000],
      ["s2", 17_000],
    ])
    const undone = editorReducer(next, { type: "UNDO" })
    expect(undone.tracks).toEqual(state.tracks)
    expect(undone.subtitles).toEqual(state.subtitles)
  })
})
