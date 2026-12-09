import { describe, expect, it } from "vitest"

import {
  createInitialEditorState,
  editorReducer,
  type EditorClip,
  type EditorState,
  type EditorTrack,
} from "@/components/video-editor/editor-store"
import { closeGaps, closeStretch, findGaps, gapsLeftMessage, openStretch } from "@/lib/video/close-gaps"
import type { Subtitle } from "@/lib/video/subtitles"

const video = (id: string, startMs: number, durationMs: number, extra: Partial<EditorClip> = {}): EditorClip => ({
  id,
  kind: "video",
  name: id,
  mediaId: `media-${id}`,
  startMs,
  durationMs,
  trimStartMs: 0,
  sourceDurationMs: 600_000,
  ...extra,
})
const words = (id: string, startMs: number, durationMs: number): EditorClip => ({
  id,
  kind: "text",
  name: id,
  text: id,
  fontId: "inter",
  startMs,
  durationMs,
  trimStartMs: 0,
})
const song = (id: string, startMs: number, durationMs: number) => video(id, startMs, durationMs, { kind: "audio" })

let ids = 0
const newId = () => `new-${++ids}`

/** Lane 0 words, lane 1 footage, lane 2 the music, as a walk is laid. */
function walk(): EditorTrack[] {
  return [
    { id: "words", muted: false, clips: [words("title", 12_000, 4_000)] },
    {
      id: "footage",
      muted: false,
      clips: [video("a", 0, 10_000), video("b", 10_000, 10_000), video("c", 20_000, 10_000)],
    },
    { id: "music", muted: false, duck: true, clips: [song("song", 0, 30_000)] },
  ]
}

function editorWith(tracks: EditorTrack[], subtitles: Subtitle[] = []): EditorState {
  return createInitialEditorState({ aspect: "16:9", tracks, subtitles })
}

const lane = (state: EditorState | EditorTrack[], id: string) =>
  ("tracks" in state ? state.tracks : state).find((track) => track.id === id)!.clips
const places = (clips: EditorClip[]) => clips.map((clip) => [clip.id, clip.startMs, clip.durationMs])

describe("closing a stretch", () => {
  it("moves later clips up, drops what was wholly inside, and cuts the music at the new end", () => {
    const tracks = closeStretch(walk(), 10_000, 10_000, newId)
    expect(places(lane(tracks, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["c", 10_000, 10_000],
    ])
    expect(lane(tracks, "words")).toEqual([])
    expect(places(lane(tracks, "music"))).toEqual([["song", 0, 20_000]])
  })

  it("shortens words across the stretch and cuts a clip playing a file into two pieces", () => {
    const tracks: EditorTrack[] = [
      { id: "words", muted: false, clips: [words("long", 5_000, 20_000)] },
      { id: "footage", muted: false, clips: [video("a", 0, 30_000)] },
    ]
    const closed = closeStretch(tracks, 10_000, 5_000, newId)
    expect(places(lane(closed, "words"))).toEqual([["long", 5_000, 15_000]])
    const pieces = lane(closed, "footage")
    expect(places(pieces)).toEqual([
      ["a", 0, 10_000],
      [pieces[1].id, 10_000, 15_000],
    ])
    // The second piece carries on from the same moment of the file.
    expect(pieces[1].trimStartMs).toBe(15_000)
  })

  it("never moves the music, the ads or a locked lane", () => {
    const tracks: EditorTrack[] = [
      { id: "ads", muted: false, ads: true, clips: [video("ad", 25_000, 5_000, { ad: { mode: "over" } })] },
      ...walk(),
    ]
    const closed = closeStretch(tracks, 0, 10_000, newId)
    expect(places(lane(closed, "ads"))).toEqual([["ad", 25_000, 5_000]])
  })
})

describe("opening a stretch", () => {
  it("moves what starts after it later, cuts footage across it, and leaves named clips alone", () => {
    const opened = openStretch(walk(), 15_000, 5_000, newId, new Set(["c"]))
    const footage = lane(opened, "footage")
    expect(places(footage)).toEqual([
      ["a", 0, 10_000],
      ["b", 10_000, 5_000],
      [footage[2].id, 20_000, 5_000],
      ["c", 20_000, 10_000],
    ])
    expect(places(lane(opened, "words"))).toEqual([["title", 12_000, 9_000]])
    expect(places(lane(opened, "music"))).toEqual([["song", 0, 30_000]])
  })
})

describe("finding gaps", () => {
  it("finds where nothing plays but the music, and nothing in a timeline with no footage", () => {
    const tracks = walk()
    tracks[1] = { ...tracks[1], clips: [video("a", 2_000, 8_000), video("c", 20_000, 10_000)] }
    expect(findGaps(tracks)).toEqual([
      { startMs: 0, endMs: 2_000 },
      { startMs: 10_000, endMs: 12_000 },
      { startMs: 16_000, endMs: 20_000 },
    ])
    expect(findGaps([{ id: "w", muted: false, clips: [words("t", 5_000, 1_000)] }])).toEqual([])
  })
})

describe("saying why gaps stayed", () => {
  it("says nothing once every gap is closed", () => {
    const tracks = walk()
    tracks[1] = { ...tracks[1], clips: [video("a", 0, 8_000), video("c", 20_000, 10_000)] }
    expect(gapsLeftMessage(closeGaps(tracks, newId))).toBeNull()
  })

  it("names the Ads track when an ad that never moves holds a gap open", () => {
    const tracks = walk()
    tracks[1] = { ...tracks[1], clips: [video("a", 0, 8_000), video("c", 20_000, 10_000)] }
    // The ad sits past the footage's new end, so closing leaves black before it.
    tracks.unshift({ id: "ads", muted: false, ads: true, locked: true, clips: [video("ad", 28_000, 2_000, { ad: { mode: "over" } })] })
    const closed = closeGaps(tracks, newId)
    expect(findGaps(closed).length).toBeGreaterThan(0)
    expect(gapsLeftMessage(closed)).toBe(
      "1 gap stayed, because the ads on the Ads track never move with an edit. Move or delete the ads after it, then press Close gaps again."
    )
  })
})

describe("the editor closes gaps", () => {
  it("closes the gap when footage is deleted, and Undo puts it back", () => {
    const state = editorReducer(editorWith(walk()), { type: "DELETE_CLIPS", clipIds: ["b"] })
    expect(places(lane(state, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["c", 10_000, 10_000],
    ])
    expect(places(lane(state, "music"))).toEqual([["song", 0, 20_000]])
    const undone = editorReducer(state, { type: "UNDO" })
    expect(places(lane(undone, "footage"))).toEqual(places(walk()[1].clips))
  })

  it("leaves the gap when other footage still shows there, and when words are deleted", () => {
    const tracks = walk()
    tracks.unshift({ id: "cutaway", muted: false, clips: [video("over", 10_000, 10_000)] })
    const state = editorReducer(editorWith(tracks), { type: "DELETE_CLIPS", clipIds: ["b", "title"] })
    expect(places(lane(state, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["c", 20_000, 10_000],
    ])
  })

  it("takes the subtitles over deleted footage with it and moves the later ones up", () => {
    const subtitles = [
      { id: "on-b", startMs: 11_000, endMs: 13_000, text: "On b" },
      { id: "on-c", startMs: 21_000, endMs: 23_000, text: "On c" },
    ]
    const state = editorReducer(editorWith(walk(), subtitles), { type: "DELETE_CLIP", clipId: "b" })
    expect(state.subtitles.map((line) => [line.id, line.startMs])).toEqual([["on-c", 11_000]])
  })

  it("closes the gap a trim leaves, from either edge", () => {
    const fromRight = editorReducer(editorWith(walk()), {
      type: "UPDATE_CLIP",
      clipId: "a",
      patch: { durationMs: 6_000 },
      ripple: true,
    })
    expect(places(lane(fromRight, "footage"))).toEqual([
      ["a", 0, 6_000],
      ["b", 6_000, 10_000],
      ["c", 16_000, 10_000],
    ])
    expect(places(lane(fromRight, "words"))).toEqual([["title", 8_000, 4_000]])

    const fromLeft = editorReducer(editorWith(walk()), {
      type: "UPDATE_CLIP",
      clipId: "b",
      patch: { startMs: 14_000, durationMs: 6_000, trimStartMs: 4_000 },
      ripple: true,
    })
    expect(places(lane(fromLeft, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["b", 10_000, 6_000],
      ["c", 16_000, 10_000],
    ])
    expect(lane(fromLeft, "footage")[1].trimStartMs).toBe(4_000)
  })

  it("moves what follows along when a trim makes footage longer", () => {
    const longer = editorReducer(editorWith(walk()), {
      type: "UPDATE_CLIP",
      clipId: "a",
      patch: { durationMs: 12_000 },
      ripple: true,
    })
    expect(places(lane(longer, "footage"))).toEqual([
      ["a", 0, 12_000],
      ["b", 12_000, 10_000],
      ["c", 22_000, 10_000],
    ])
    const fromLeft = editorReducer(
      editorWith([{ id: "footage", muted: false, clips: [video("a", 0, 10_000), video("b", 10_000, 10_000, { trimStartMs: 5_000 })] }]),
      { type: "UPDATE_CLIP", clipId: "b", patch: { startMs: 7_000, durationMs: 13_000, trimStartMs: 2_000 }, ripple: true }
    )
    expect(places(lane(fromLeft, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["b", 10_000, 13_000],
    ])
  })

  it("leaves a trim without the ripple mark as it always was", () => {
    const state = editorReducer(editorWith(walk()), { type: "UPDATE_CLIP", clipId: "a", patch: { durationMs: 6_000 } })
    expect(places(lane(state, "footage"))[1]).toEqual(["b", 10_000, 10_000])
  })

  it("moves footage along its lane to the nearest clip edge, its words going with it", () => {
    const later = editorReducer(editorWith(walk()), {
      type: "MOVE_CLIP",
      clipId: "b",
      toTrackId: "footage",
      startMs: 29_000,
      ripple: true,
    })
    expect(places(lane(later, "footage"))).toEqual([
      ["a", 0, 10_000],
      ["c", 10_000, 10_000],
      ["b", 20_000, 10_000],
    ])
    expect(places(lane(later, "words"))).toEqual([["title", 22_000, 4_000]])
    expect(places(lane(later, "music"))).toEqual([["song", 0, 30_000]])

    const earlier = editorReducer(editorWith(walk()), {
      type: "MOVE_CLIP",
      clipId: "c",
      toTrackId: "footage",
      startMs: 1_000,
      ripple: true,
    })
    expect(places(lane(earlier, "footage"))).toEqual([
      ["c", 0, 10_000],
      ["a", 10_000, 10_000],
      ["b", 20_000, 10_000],
    ])
  })

  it("does nothing when footage is let go back where it was", () => {
    const state = editorWith(walk())
    const same = editorReducer(state, { type: "MOVE_CLIP", clipId: "b", toTrackId: "footage", startMs: 11_000, ripple: true })
    expect(same.tracks).toBe(state.tracks)
  })

  it("closes every gap at once", () => {
    const tracks = walk()
    tracks[1] = { ...tracks[1], clips: [video("a", 2_000, 8_000), video("c", 20_000, 10_000)] }
    tracks[0] = { ...tracks[0], clips: [] }
    const state = editorReducer(editorWith(tracks), { type: "CLOSE_GAPS" })
    expect(places(lane(state, "footage"))).toEqual([
      ["a", 0, 8_000],
      ["c", 8_000, 10_000],
    ])
  })
})

describe("marks follow the cut", () => {
  it("moves the later marks up when a Review cut takes its own mark away", async () => {
    const { createInitialEditorState, editorReducer } = await import("@/components/video-editor/editor-store")
    const start = createInitialEditorState({
      aspect: "16:9",
      tracks: [
        {
          id: "footage",
          muted: false,
          clips: [{ id: "a", kind: "video", name: "a", mediaId: "walk", startMs: 0, durationMs: 60_000, trimStartMs: 0, sourceDurationMs: 60_000 }],
        },
      ],
      review: { marks: [{ id: "m1", startMs: 10_000, endMs: 20_000 }, { id: "m2", startMs: 30_000, endMs: 35_000 }] },
    })
    const cut = editorReducer(start, { type: "REVIEW_CUT", stretches: [{ startMs: 10_000, endMs: 20_000 }], markIds: ["m1"] })
    expect(cut.marks).toEqual([{ id: "m2", startMs: 20_000, endMs: 25_000 }])
    expect(editorReducer(cut, { type: "UNDO" }).marks).toHaveLength(2)
  })

  it("marks with I and O, either way round, and drops one too short", async () => {
    const { createInitialEditorState, editorReducer } = await import("@/components/video-editor/editor-store")
    let state = createInitialEditorState({ aspect: "16:9", tracks: [] })
    state = editorReducer(state, { type: "MARK_IN", atMs: 9_000 })
    state = editorReducer(state, { type: "MARK_OUT", atMs: 4_000 })
    expect(state.marks).toMatchObject([{ startMs: 4_000, endMs: 9_000 }])
    state = editorReducer(state, { type: "MARK_IN", atMs: 12_000 })
    state = editorReducer(state, { type: "MARK_OUT", atMs: 12_100 })
    expect(state.marks).toHaveLength(1)
    expect(state.markStartMs).toBeNull()
  })
})
