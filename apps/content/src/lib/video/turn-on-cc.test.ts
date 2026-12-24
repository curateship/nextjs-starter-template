import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorClip } from "@/components/video-editor/editor-store"
import { findTurnOnCc, lacksTurnOnCc } from "@/lib/video/turn-on-cc"

const walk: EditorClip = { id: "walk", kind: "video", name: "walk.mp4", mediaId: "m", startMs: 0, durationMs: 60_000, trimStartMs: 0 }
const words = (startMs: number): EditorClip => ({ id: `t${startMs}`, kind: "text", name: "Text", text: "Hello", startMs, durationMs: 4_000, trimStartMs: 0 })

/** The "Turn on CC" tile in Elements (social-stickers.md, Features/15 Part 2). */
describe("the Turn on CC text", () => {
  it("lands at the playhead on the top lane, looking as the walking-tour skill lays it", () => {
    let state = createInitialEditorState({ aspect: "16:9", tracks: [{ id: "top", muted: false, clips: [words(30_000)] }, { id: "footage", muted: false, clips: [walk] }] })
    state = editorReducer(state, { type: "ADD_TURN_ON_CC", atMs: 12_000 })
    expect(state.tracks).toHaveLength(2)
    const clip = state.tracks[0].clips.find((each) => each.name === "Turn on CC")!
    expect(clip).toMatchObject({
      kind: "text",
      text: "Turn on CC (subtitles) for the stories along the way",
      fontId: "inter",
      fontSize: 48,
      color: "#ffffff",
      strokeColor: "#000000",
      strokeWidth: 4,
      x: 0.5,
      y: 0.12,
      startMs: 12_000,
      durationMs: 5_000,
    })
    // It is the clip picked, and one Undo takes it away whole.
    expect(state.selectedClipId).toBe(clip.id)
    state = editorReducer(state, { type: "UNDO" })
    expect(findTurnOnCc(state.tracks)).toBeNull()
    expect(state.tracks[0].clips).toHaveLength(1)
  })

  it("takes a new lane at the top when the top lane is busy for those 5 seconds", () => {
    let state = createInitialEditorState({ aspect: "16:9", tracks: [{ id: "top", muted: false, clips: [words(13_000)] }, { id: "footage", muted: false, clips: [walk] }] })
    state = editorReducer(state, { type: "ADD_TURN_ON_CC", atMs: 12_000 })
    expect(state.tracks).toHaveLength(3)
    expect(state.tracks[0].clips.map((clip) => clip.name)).toEqual(["Turn on CC"])
  })

  it("adds nothing on a second click: it picks the one there, and that is no Undo step", () => {
    let state = createInitialEditorState({ aspect: "16:9", tracks: [{ id: "footage", muted: false, clips: [walk] }] })
    state = editorReducer(state, { type: "ADD_TURN_ON_CC", atMs: 1_500 })
    const first = findTurnOnCc(state.tracks)!
    state = editorReducer(state, { type: "SELECT_CLIP", clipId: null })
    const steps = state.past.length
    state = editorReducer(state, { type: "ADD_TURN_ON_CC", atMs: 40_000 })
    expect(state.tracks.flatMap((track) => track.clips).filter((clip) => clip.kind === "text")).toHaveLength(1)
    expect(state.selectedClipId).toBe(first.id)
    expect(state.past).toHaveLength(steps)
  })

  it("is missing only on a wide video with subtitles and no such text", () => {
    const tracks = [{ id: "footage", muted: false, clips: [walk] }]
    const line = [{ id: "s", startMs: 0, endMs: 2_000, text: "Union Square" }]
    expect(lacksTurnOnCc({ aspect: "16:9", subtitles: line, tracks })).toBe(true)
    expect(lacksTurnOnCc({ aspect: "4:3", subtitles: line, tracks })).toBe(true)
    expect(lacksTurnOnCc({ aspect: "9:16", subtitles: line, tracks })).toBe(false)
    expect(lacksTurnOnCc({ aspect: "1:1", subtitles: line, tracks })).toBe(false)
    expect(lacksTurnOnCc({ aspect: "16:9", subtitles: [], tracks })).toBe(false)
    const skillLaid: EditorClip = { ...words(1_500), text: "Turn on CC (subtitles) for the stories along the way" }
    expect(lacksTurnOnCc({ aspect: "16:9", subtitles: line, tracks: [{ id: "top", muted: false, clips: [skillLaid] }, ...tracks] })).toBe(false)
  })
})
