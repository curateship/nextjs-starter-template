import { describe, expect, it } from "vitest"

import {
  createInitialEditorState,
  editorReducer,
  type EditorClip,
  type EditorState,
} from "@/components/video-editor/editor-store"
import { adsOf, clipAdTemplate, layAd, moveAd } from "@/lib/video/ads"
import { DEFAULT_CLIP_PREVIEW_RECIPE } from "@/lib/video/clip-preview-recipe"
import { subtitleOwnerAt, subtitlesFollowEdit } from "@/lib/video/subtitle-follow"
import type { Subtitle } from "@/lib/video/subtitles"
import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"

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
const line = (id: string, startMs: number, endMs: number, text = id): Subtitle => ({ id, startMs, endMs, text })

function editorWith(clips: EditorClip[][], subtitles: Subtitle[]): EditorState {
  return createInitialEditorState({
    aspect: "9:16",
    tracks: clips.map((lane, index) => ({ id: `lane-${index}`, muted: false, clips: lane })),
    subtitles,
  })
}

describe("which clip a line belongs to", () => {
  it("picks a voice line over a video with sound over a still, and the lowest picture lane last", () => {
    const tracks = [
      { id: "top", muted: false, clips: [video("upper-still", 0, 10_000, { kind: "image" })] },
      { id: "pic", muted: false, clips: [video("lower-still", 0, 10_000, { kind: "image" })] },
    ]
    expect(subtitleOwnerAt(tracks, 1_000)?.id).toBe("lower-still")
    const withVideo = [...tracks, { id: "vid", muted: false, clips: [video("talking", 0, 10_000)] }]
    expect(subtitleOwnerAt(withVideo, 1_000)?.id).toBe("talking")
    const withVoice = [
      { id: "voice", muted: false, clips: [video("voice", 0, 10_000, { kind: "audio" })] },
      ...withVideo,
    ]
    expect(subtitleOwnerAt(withVoice, 1_000)?.id).toBe("voice")
  })

  it("never gives a line to music, a muted video or words", () => {
    const tracks = [
      { id: "words", muted: false, clips: [video("title", 0, 10_000, { kind: "text", fontId: "inter" } as Partial<EditorClip>)] },
      { id: "music", muted: false, duck: true, clips: [video("song", 0, 10_000, { kind: "audio" })] },
    ]
    expect(subtitleOwnerAt(tracks, 1_000)).toBeNull()
    expect(subtitleOwnerAt([{ id: "v", muted: false, clips: [video("quiet", 0, 10_000, { muted: true })] }], 1_000)?.id).toBe("quiet")
  })
})

describe("subtitles follow the edit", () => {
  it("carries three lines with a clip dragged from 0:10 to 0:50, as one Undo", () => {
    const lines = [line("a", 11_000, 12_000), line("b", 13_000, 14_000), line("c", 15_000, 16_000)]
    let state = editorWith([[video("clip", 10_000, 8_000)]], lines)
    state = editorReducer(state, { type: "MOVE_CLIP", clipId: "clip", toTrackId: "lane-0", startMs: 50_000 })
    expect(state.subtitles.map((one) => one.startMs)).toEqual([51_000, 53_000, 55_000])
    state = editorReducer(state, { type: "UNDO" })
    expect(state.subtitles).toEqual(lines)
  })

  it("leaves a line over no clip where it is", () => {
    const loose = line("loose", 30_000, 31_000)
    let state = editorWith([[video("clip", 0, 8_000)]], [loose])
    state = editorReducer(state, { type: "MOVE_CLIP", clipId: "clip", toTrackId: "lane-0", startMs: 40_000 })
    expect(state.subtitles).toEqual([loose])
  })

  it("cuts a line over a trimmed-away end short, and drops one wholly trimmed off", () => {
    let state = editorWith([[video("clip", 0, 10_000)]], [line("kept", 5_000, 8_000), line("gone", 8_500, 9_500)])
    state = editorReducer(state, { type: "UPDATE_CLIP", clipId: "clip", patch: { durationMs: 7_000 } })
    expect(state.subtitles).toEqual([line("kept", 5_000, 7_000)])
  })

  it("keeps a line's place in the speech when the left edge is trimmed", () => {
    let state = editorWith([[video("clip", 0, 10_000)]], [line("a", 5_000, 6_000)])
    // Trimming 2 seconds off the front moves the clip's start to 2 seconds.
    state = editorReducer(state, {
      type: "UPDATE_CLIP",
      clipId: "clip",
      patch: { startMs: 2_000, durationMs: 8_000, trimStartMs: 2_000 },
    })
    expect(state.subtitles).toEqual([line("a", 5_000, 6_000)])
  })

  it("shares lines between the halves of a cut, splitting the one across it", () => {
    let state = editorWith([[video("clip", 0, 10_000)]], [line("before", 1_000, 2_000), line("across", 4_000, 6_000, "one two three four")])
    state = editorReducer(state, { type: "SPLIT_CLIP", clipId: "clip", atMs: 5_000 })
    expect(state.subtitles.map(({ startMs, endMs, text }) => ({ startMs, endMs, text }))).toEqual([
      { startMs: 1_000, endMs: 2_000, text: "before" },
      { startMs: 4_000, endMs: 5_000, text: "one two" },
      { startMs: 5_000, endMs: 6_000, text: "three four" },
    ])
    // The second half's lines go with it when it moves.
    const right = state.tracks[0].clips.find((clip) => clip.id !== "clip")!
    state = editorReducer(state, { type: "MOVE_CLIP", clipId: right.id, toTrackId: "lane-0", startMs: 20_000 })
    expect(state.subtitles.at(-1)).toMatchObject({ startMs: 20_000, endMs: 21_000, text: "three four" })
  })

  it("pulls every later line 2 seconds earlier when 2 seconds are cut from the middle, as one Undo", () => {
    const lines = [line("a", 1_000, 2_000), line("cut", 4_500, 5_500), line("b", 8_000, 9_000), line("c", 12_000, 13_000)]
    let state = editorWith([[video("clip", 0, 20_000)]], lines)
    state = editorReducer(state, {
      type: "APPLY_JUMP_CUTS",
      clipId: "clip",
      removals: [{ clipStartMs: 4_000, clipEndMs: 6_000 }],
      rippleClipIds: [],
    })
    expect(state.subtitles.map((one) => [one.id, one.startMs])).toEqual([
      ["a", 1_000],
      ["b", 6_000],
      ["c", 10_000],
    ])
    state = editorReducer(state, { type: "UNDO" })
    expect(state.subtitles).toEqual(lines)
  })

  it("deletes a deleted clip's lines, moves the later ones up with the gap, and Undo brings both back", () => {
    const lines = [line("a", 1_000, 2_000), line("other", 21_000, 22_000)]
    let state = editorWith([[video("clip", 0, 10_000), video("next", 20_000, 5_000)]], lines)
    state = editorReducer(state, { type: "DELETE_CLIP", clipId: "clip" })
    // Deleted footage closes its gap (close-gaps.md), so "next" moved up 10 seconds.
    expect(state.subtitles).toEqual([line("other", 11_000, 12_000)])
    state = editorReducer(state, { type: "UNDO" })
    expect(state.subtitles).toEqual(lines)
    expect(state.tracks[0].clips).toHaveLength(2)
  })

  it("moves lines with the speech when a clip is played twice as fast", () => {
    let state = editorWith([[video("clip", 0, 10_000)]], [line("a", 4_000, 6_000)])
    state = editorReducer(state, { type: "SET_CLIP_SPEED", clipId: "clip", speed: 2 })
    expect(state.subtitles).toEqual([line("a", 2_000, 3_000)])
  })

  it("slides lines along with a clip added to the preview at the start, and back with a ×", () => {
    let state = editorWith([[video("clip", 0, 10_000)]], [line("a", 4_000, 5_000)])
    state = editorReducer(state, {
      type: "CLIP_PREVIEW_ADD",
      atMs: 7_000,
      durationMs: 2_000,
      recipe: { ...DEFAULT_CLIP_PREVIEW_RECIPE, text: false },
    })
    // The line stays on the walk's footage, never copied onto the preview clip showing the same file.
    expect(state.subtitles).toEqual([line("a", 6_000, 7_000)])
    const added = state.tracks.flatMap((track) => track.clips).find((clip) => clip.preview === "clip")!
    state = editorReducer(state, {
      type: "CLIP_PREVIEW_REMOVE",
      clipId: added.id,
      recipe: { ...DEFAULT_CLIP_PREVIEW_RECIPE, text: false },
    })
    expect(state.subtitles).toEqual([line("a", 4_000, 5_000)])
  })

  it("keeps lines over a clip swapped for another in the same place", () => {
    const before = [{ id: "l", muted: false, clips: [video("old", 0, 10_000)] }]
    const after = [{ id: "l", muted: false, clips: [video("new", 0, 10_000, { mediaId: "other" })] }]
    const lines = [line("a", 1_000, 2_000)]
    expect(subtitlesFollowEdit(before, after, lines, { makeId: () => "x" })).toBe(lines)
  })

  it("moves lines with a slider still being dragged but never drops one", () => {
    const before = [{ id: "l", muted: false, clips: [video("clip", 0, 10_000)] }]
    const after = [{ id: "l", muted: false, clips: [video("clip", 0, 2_000)] }]
    const lines = [line("a", 5_000, 6_000)]
    expect(subtitlesFollowEdit(before, after, lines, { transient: true, makeId: () => "x" })).toEqual(lines)
  })
})

describe("saving subtitles", () => {
  it("keeps them on the timeline and leaves a timeline without them unchanged", () => {
    const saved = requireCanonicalTimeline({
      aspect: "9:16",
      tracks: [],
      subtitles: [line("a", 0, 1_000, "Hello")],
    })
    expect(saved.subtitles).toEqual([line("a", 0, 1_000, "Hello")])
    expect(requireCanonicalTimeline({ aspect: "9:16", tracks: [] }).subtitles).toBeUndefined()
  })

  it("takes a whole run of typing back with one Undo", () => {
    let state = editorWith([], [line("a", 0, 1_000, "")])
    for (const text of ["H", "Hi", "Hi there"]) {
      state = editorReducer(state, { type: "SET_SUBTITLES", subtitles: [line("a", 0, 1_000, text)], transient: true })
    }
    state = editorReducer(state, { type: "SET_SUBTITLES", subtitles: [line("a", 0, 1_000, "Hi there")] })
    expect(state.subtitles[0].text).toBe("Hi there")
    state = editorReducer(state, { type: "UNDO" })
    expect(state.subtitles[0].text).toBe("")
  })
})

describe("a line that runs over a cut", () => {
  // Three clips end to end, and a line from 1 second before the second cut to 1.5 after it.
  const three = () => [video("a", 0, 2_000), video("b", 2_000, 8_000, { sourceDurationMs: 8_000 }), video("c", 10_000, 7_000)]
  const over = line("over", 9_000, 11_500, "Queen Street West")
  const times = (state: EditorState) => state.subtitles.map(({ startMs, endMs, text }) => [startMs, endMs, text])

  it("keeps its whole length when both clips move together", () => {
    const start = editorWith([three()], [over])
    expect(times(editorReducer(start, { type: "DELETE_CLIP", clipId: "a" }))).toEqual([[7_000, 9_500, "Queen Street West"]])
  })

  it("keeps it over more than one cut, and past a trim that makes room", () => {
    const start = editorWith([[...three().slice(0, 2), video("c", 10_000, 1_000), video("d", 11_000, 5_000)]], [over])
    expect(times(editorReducer(start, { type: "DELETE_CLIP", clipId: "a" }))).toEqual([[7_000, 9_500, "Queen Street West"]])
    const shorter = editorReducer(start, { type: "UPDATE_CLIP", clipId: "a", patch: { durationMs: 1_000 }, ripple: true })
    expect(times(shorter)).toEqual([[8_000, 10_500, "Queen Street West"]])
  })

  it("ends at its own clip's end once the next clip is gone or somewhere else", () => {
    const start = editorWith([[video("b", 0, 8_000), video("c", 8_000, 7_000)]], [line("over", 7_000, 9_500, "Queen Street West")])
    const apart = subtitlesFollowEdit(
      start.tracks,
      [{ ...start.tracks[0], clips: [video("b", 20_000, 8_000), video("c", 40_000, 7_000)] }],
      start.subtitles,
      { makeId: () => "new" }
    )
    expect(apart.map(({ startMs, endMs }) => [startMs, endMs])).toEqual([[27_000, 28_000]])
  })

  it("keeps the second half whole when the clip is cut in two under it", () => {
    const start = editorWith([three()], [over])
    const cut = editorReducer(start, { type: "SPLIT_CLIP", clipId: "b", atMs: 9_500 })
    expect(times(cut).map(([from, to]) => [from, to])).toEqual([[9_000, 9_500], [9_500, 11_500]])
  })

  it("is left alone by a change that moves nothing, even past the end of the footage", () => {
    const start = editorWith([[video("walk", 0, 7_000, { sourceDurationMs: 8_000 })]], [line("last", 6_000, 8_000, "Snow on the way")])
    const patches: Partial<EditorClip>[] = [{ warmth: 0.06 }, { grain: "medium" }, { volume: 0.5 }, { muted: true }]
    for (const patch of patches) {
      expect(times(editorReducer(start, { type: "UPDATE_CLIP", clipId: "walk", patch }))).toEqual([[6_000, 8_000, "Snow on the way"]])
      expect(times(editorReducer(start, { type: "UPDATE_CLIPS", patches: [{ clipId: "walk", patch }] }))).toEqual([[6_000, 8_000, "Snow on the way"]])
    }
  })

  it("leaves no piece on a second copy of the file, where the first was trimmed before it", () => {
    // The clip stops at 7 seconds of its file and the line runs to the 8th; the copy plays all 8.
    const held = [video("c", 0, 7_000, { mediaId: "same", sourceDurationMs: 8_000 })]
    const start = editorWith([held], [line("last", 6_000, 8_000, "Snow on the way")])
    const after = subtitlesFollowEdit(
      start.tracks,
      [{ ...start.tracks[0], clips: [video("copy", 0, 8_000, { mediaId: "same" }), { ...held[0], startMs: 8_000 }] }],
      start.subtitles,
      { makeId: () => "new" }
    )
    expect(after.map(({ startMs, endMs, text }) => [startMs, endMs, text])).toEqual([[14_000, 15_000, "Snow on the way"]])
  })
})

describe("an ad that stops the video taken off or moved", () => {
  let made = 0
  const newId = () => `made-${(made += 1)}`
  const sponsor = clipAdTemplate({ shelfId: "s", name: "Sponsor", mediaId: "sponsor", url: "u", fileType: "video", durationMs: 10_000, paid: false })
  // Either side of ads at 0:20 and 0:50, in the recording's own time.
  const lines = [line("one", 5_000, 7_000), line("two", 25_000, 27_000), line("three", 45_000, 47_000)]

  function withAds(...spots: number[]) {
    const start = editorWith([[video("walk", 0, 60_000)]], lines)
    return spots.reduce((state, atMs) => {
      const laid = layAd(state.tracks, sponsor, atMs, newId)
      if ("refusal" in laid) throw new Error(laid.refusal)
      return editorReducer(state, { type: "EDIT_ADS", tracks: laid.tracks })
    }, start)
  }
  const starts = (state: EditorState) => state.subtitles.map((one) => [one.id, one.startMs])

  it("keeps the lines after it, moved back with the video", () => {
    const state = withAds(20_000, 50_000)
    expect(starts(state)).toEqual([["one", 5_000], ["two", 35_000], ["three", 65_000]])
    const [first, second] = adsOf(state.tracks)
    const once = editorReducer(state, { type: "DELETE_CLIP", clipId: first.clip.id })
    expect(starts(once)).toEqual([["one", 5_000], ["two", 25_000], ["three", 55_000]])
    expect(editorReducer(once, { type: "DELETE_CLIP", clipId: second.clip.id }).subtitles).toEqual(lines)
  })

  it("keeps the lines it is dragged past", () => {
    const state = withAds(20_000)
    const moved = moveAd(state.tracks, adsOf(state.tracks)[0].clip.id, 50_000, newId)
    if (!Array.isArray(moved)) throw new Error(moved.refusal)
    expect(starts(editorReducer(state, { type: "EDIT_ADS", tracks: moved }))).toEqual([["one", 5_000], ["two", 25_000], ["three", 55_000]])
  })

  it("still drops the lines of a deleted clip when another copy of the file is on the timeline", () => {
    const copy = { mediaId: "walk" }
    const before = [{ id: "lane", muted: false, clips: [video("a", 0, 20_000, copy), video("b", 20_000, 40_000, { ...copy, trimStartMs: 20_000 })] }]
    const after = [{ ...before[0], clips: before[0].clips.slice(0, 1) }]
    expect(subtitlesFollowEdit(before, after, lines, { makeId: newId }).map((one) => one.id)).toEqual(["one"])
  })
})
