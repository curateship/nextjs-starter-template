import { describe, expect, it, vi } from "vitest"

import { DEFAULT_CAPTION_LOOK } from "@/lib/video/caption-look"
import {
  createEditorStore,
  createInitialEditorState,
  editorReducer,
  GROUP_MOVE_WHY,
  planGroupMove,
  timelineOf,
  type EditorClip,
  type EditorTrack,
} from "./editor-store"
import { clipAdTemplate, layAd, placeAds } from "@/lib/video/ads"
import { clipSchema } from "@/lib/video/timeline-schema"
import { MAX_TIMELINE_TRACKS } from "@/lib/video/timeline-schema"

function caption(id: string, startMs: number): EditorClip {
  return {
    id,
    kind: "text",
    name: "Caption",
    text: id,
    fontId: "inter",
    startMs,
    durationMs: 800,
    trimStartMs: 0,
  }
}

const START = createInitialEditorState({
  aspect: "9:16",
  tracks: [
    {
      id: "footage",
      muted: false,
      clips: [
        {
          id: "clip-1",
          kind: "video",
          name: "Talking",
          mediaId: "media-1",
          startMs: 0,
          durationMs: 8_000,
          trimStartMs: 0,
        },
      ],
    },
  ],
})

describe("what belongs to the whole video and can be undone", () => {
  const words = (video: string) => ({ video, subscribe: "Subscribe" })

  it("puts the end screen backdrop on and off, each in one Undo step", () => {
    const on = editorReducer(START, { type: "SET_END_SCREEN_BACKDROP", backdrop: words("Watch next") })
    const off = editorReducer(on, { type: "SET_END_SCREEN_BACKDROP", backdrop: null })
    expect(off.endScreenBackdrop).toBeNull()
    const back = editorReducer(off, { type: "UNDO" })
    expect(back.endScreenBackdrop).toEqual(words("Watch next"))
    expect(editorReducer(back, { type: "UNDO" }).endScreenBackdrop).toBeNull()
    expect(editorReducer(back, { type: "REDO" }).endScreenBackdrop).toBeNull()
    expect(editorReducer(back, { type: "DROP_LAST_STEP" }).endScreenBackdrop).toBeNull()
  })

  it("takes a whole run of typing back in one step, also when another edit ends it", () => {
    const on = editorReducer(START, { type: "SET_END_SCREEN_BACKDROP", backdrop: words("Watch next") })
    const typed = ["M", "Mo", "Mor", "More"].reduce(
      (state, letters) => editorReducer(state, { type: "SET_END_SCREEN_BACKDROP", backdrop: words(letters), transient: true }),
      on
    )
    const done = editorReducer(typed, { type: "SET_END_SCREEN_BACKDROP", backdrop: words("More") })
    expect(editorReducer(done, { type: "UNDO" }).endScreenBackdrop).toEqual(words("Watch next"))
    const cut = editorReducer(typed, { type: "SET_AD_BREAK_MINUTES", minutes: 10 })
    const undone = editorReducer(cut, { type: "UNDO" })
    expect([undone.endScreenBackdrop, undone.adBreakMinutes]).toEqual([words("Watch next"), null])
    // Typed and typed back leaves nothing to undo.
    const same = editorReducer(typed, { type: "SET_END_SCREEN_BACKDROP", backdrop: words("Watch next") })
    expect(same.past).toHaveLength(on.past.length)
  })

  it("comes back with an earlier version, is saved with the video, and is refused in a locked window", () => {
    const timeline = { aspect: "16:9" as const, tracks: START.tracks, endScreenBackdrop: words("Watch next"), adBreakMinutes: 12 }
    const restored = editorReducer(START, { type: "RESTORE_TIMELINE", timeline })
    expect([restored.endScreenBackdrop, restored.adBreakMinutes]).toEqual([words("Watch next"), 12])
    const store = createEditorStore(createInitialEditorState(timeline), "Walk")
    expect(timelineOf(store)).toEqual(timeline)
    store.setLock("read-only")
    store.dispatch({ type: "SET_END_SCREEN_BACKDROP", backdrop: null })
    store.dispatch({ type: "SET_AD_BREAK_MINUTES", minutes: 5 })
    expect(timelineOf(store)).toEqual(timeline)
  })
})

describe("rewriting the opening line", () => {
  const opening = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "words",
        muted: false,
        clips: [
          { ...caption("a", 0), text: "Stop" },
          { ...caption("b", 900), text: "watching this" },
        ],
      },
    ],
  })

  it("puts the new words across the clips they came from", () => {
    const after = editorReducer(opening, {
      type: "REWRITE_HOOK",
      lines: [
        { clipId: "a", text: "Do not scroll" },
        { clipId: "b", text: "past this" },
      ],
    })
    expect(after.tracks[0].clips.map((clip) => clip.text)).toEqual([
      "Do not scroll",
      "past this",
    ])
    // Where and how long they are is untouched — only the words changed.
    expect(after.tracks[0].clips.map((clip) => clip.startMs)).toEqual([0, 900])
  })

  it("puts the old line back in one press of undo", () => {
    const after = editorReducer(opening, {
      type: "REWRITE_HOOK",
      lines: [{ clipId: "a", text: "Something else" }],
    })
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(
      opening.tracks
    )
  })

  it("quietens only the opening of the footage and lays the new line over it", () => {
    const talking = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        { id: "words", muted: false, clips: [{ ...caption("a", 0), text: "Stop" }] },
        {
          id: "cam",
          muted: false,
          clips: [
            {
              id: "take",
              kind: "video",
              name: "Piece to camera",
              mediaId: "m",
              startMs: 0,
              durationMs: 30_000,
              trimStartMs: 0,
            },
          ],
        },
      ],
    })

    const after = editorReducer(talking, {
      type: "REWRITE_HOOK",
      lines: [{ clipId: "a", text: "Do not scroll" }],
      spoken: {
        how: "quieten",
        clipId: "take",
        untilMs: 2_000,
        voice: {
          id: "newvoice",
          kind: "audio",
          name: "Do not scroll",
          mediaId: "spoken",
          startMs: 0,
          durationMs: 1_800,
          trimStartMs: 0,
        },
      },
    })

    const [opening, rest] = after.tracks[1].clips
    // The take is cut in two: the first two seconds silent, the remainder as
    // it was, still pointing at the right moment of the recording.
    expect(opening).toMatchObject({ durationMs: 2_000, muted: true, trimStartMs: 0 })
    expect(rest).toMatchObject({
      startMs: 2_000,
      durationMs: 28_000,
      trimStartMs: 2_000,
    })
    expect(rest.muted).toBeFalsy()
    // And the new line is on a lane of its own.
    expect(after.tracks.at(-1)?.clips[0].id).toBe("newvoice")
    // One press of undo puts the take back in one piece.
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(talking.tracks)
  })

  it("does nothing when there is nothing to change", () => {
    expect(editorReducer(opening, { type: "REWRITE_HOOK", lines: [] })).toBe(
      opening
    )
  })
})

describe("dropping in a voiceover", () => {
  const audio: EditorClip = {
    id: "voice",
    kind: "audio",
    name: "Voiceover",
    mediaId: "media-voice",
    startMs: 0,
    durationMs: 4_000,
    trimStartMs: 0,
  }

  it("puts the sound at the bottom and its words on top", () => {
    const after = editorReducer(START, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [caption("b", 1_000), caption("a", 0)],
    })

    expect(after.tracks[0].clips.map((clip) => clip.id)).toEqual(["a", "b"])
    expect(after.tracks.at(-1)?.clips[0].id).toBe("voice")
    // The sound is what you would want to move next, so it is what is picked.
    expect(after.selectedClipId).toBe("voice")
  })

  it("adds no empty lane when there is nothing to say", () => {
    const after = editorReducer(START, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [],
    })
    expect(after.tracks).toHaveLength(START.tracks.length + 1)
  })

  it("never goes past the most tracks a save allows", () => {
    const full = createInitialEditorState({
      aspect: "9:16",
      tracks: Array.from({ length: 49 }, (_, index) => ({
        id: `lane-${index}`,
        muted: false,
        clips: [],
      })),
    })
    // The sound and its words need two lanes and only one is left.
    const refused = editorReducer(full, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [caption("a", 0)],
    })
    expect(refused).toBe(full)
    // The sound alone fits in the last one.
    const soundOnly = editorReducer(full, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [],
    })
    expect(soundOnly.tracks).toHaveLength(50)
  })

  it("comes off in one press of undo", () => {
    const after = editorReducer(START, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [caption("a", 0), caption("b", 1_000)],
    })
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(START.tracks)
  })

  it("turns the original down under a translation, and undo turns it back up", () => {
    const after = editorReducer(START, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [caption("a", 0)],
      quieten: { clipId: "clip-1", volume: 0.2 },
    })
    const original = after.tracks
      .flatMap((track) => track.clips)
      .find((clip) => clip.id === "clip-1")
    // Still there, still where it was, only quieter.
    expect(original).toMatchObject({ startMs: 0, durationMs: 8_000, volume: 0.2 })
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(START.tracks)
  })

  it("never turns up a clip that was already quieter", () => {
    const quiet = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          ...START.tracks[0],
          clips: [{ ...START.tracks[0].clips[0], volume: 0.1 }],
        },
      ],
    })
    const after = editorReducer(quiet, {
      type: "INSERT_VOICEOVER",
      audio,
      captions: [],
      quieten: { clipId: "clip-1", volume: 0.2 },
    })
    expect(after.tracks[0].clips[0].volume).toBe(0.1)
  })
})

describe("cutting pieces out of a clip", () => {
  const talking = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "track",
        muted: false,
        clips: [
          {
            id: "source",
            kind: "video",
            name: "Talking",
            mediaId: "media-1",
            startMs: 0,
            durationMs: 3_000,
            trimStartMs: 0,
          },
          {
            id: "after",
            kind: "video",
            name: "Next",
            mediaId: "media-2",
            startMs: 3_000,
            durationMs: 1_000,
            trimStartMs: 0,
          },
        ],
      },
    ],
  })

  it("leaves the pieces either side, closed up, still on the right frames", () => {
    const after = editorReducer(talking, {
      type: "APPLY_JUMP_CUTS",
      clipId: "source",
      removals: [{ clipStartMs: 1_000, clipEndMs: 1_500 }],
      rippleClipIds: [],
    })

    const [first, second] = after.tracks[0].clips
    expect(first).toMatchObject({ startMs: 0, durationMs: 1_000, trimStartMs: 0 })
    // The second piece butts up against the first, but still points at the
    // moment of the recording it came from.
    expect(second).toMatchObject({
      startMs: 1_000,
      durationMs: 1_500,
      trimStartMs: 1_500,
    })
  })

  it("shuffles what comes after back by however much was taken out", () => {
    const after = editorReducer(talking, {
      type: "APPLY_JUMP_CUTS",
      clipId: "source",
      removals: [{ clipStartMs: 1_000, clipEndMs: 1_500 }],
      rippleClipIds: ["after"],
    })
    expect(
      after.tracks[0].clips.find((clip) => clip.id === "after")?.startMs
    ).toBe(2_500)
  })

  it("takes several cuts at once, and undoes them all in one press", () => {
    const after = editorReducer(talking, {
      type: "APPLY_JUMP_CUTS",
      clipId: "source",
      removals: [
        { clipStartMs: 400, clipEndMs: 700 },
        { clipStartMs: 1_300, clipEndMs: 1_550 },
      ],
      rippleClipIds: [],
    })
    const kept = after.tracks[0].clips
      .filter((clip) => clip.mediaId === "media-1")
      .reduce((total, clip) => total + clip.durationMs, 0)
    expect(kept).toBe(3_000 - 550)

    const undone = editorReducer(after, { type: "UNDO" })
    expect(
      undone.tracks[0].clips.filter((clip) => clip.mediaId === "media-1")
    ).toHaveLength(1)
  })

  it("ignores cuts too small to matter, and cuts that are not on a clip", () => {
    expect(
      editorReducer(talking, {
        type: "APPLY_JUMP_CUTS",
        clipId: "source",
        removals: [{ clipStartMs: 500, clipEndMs: 540 }],
        rippleClipIds: [],
      })
    ).toBe(talking)

    expect(
      editorReducer(talking, {
        type: "APPLY_JUMP_CUTS",
        clipId: "nothing-here",
        removals: [{ clipStartMs: 0, clipEndMs: 500 }],
        rippleClipIds: [],
      })
    ).toBe(talking)
  })
})

describe("dropping captions onto the timeline", () => {
  it("puts them all on one new lane above everything else", () => {
    const after = editorReducer(START, {
      type: "INSERT_CAPTIONS",
      captions: [caption("b", 2_000), caption("a", 500)],
    })

    expect(after.tracks).toHaveLength(2)
    // Captions belong over the picture, so their lane goes on top.
    expect(after.tracks[0].clips.map((clip) => clip.id)).toEqual(["a", "b"])
    expect(after.tracks[1].id).toBe("footage")
  })

  it("comes off again in one press of undo, however many there were", () => {
    const after = editorReducer(START, {
      type: "INSERT_CAPTIONS",
      captions: [caption("a", 0), caption("b", 1_000), caption("c", 2_000)],
    })
    const undone = editorReducer(after, { type: "UNDO" })

    expect(undone.tracks).toHaveLength(1)
    expect(undone.tracks[0].clips.map((clip) => clip.id)).toEqual(["clip-1"])
  })

  it("does nothing at all when there were no captions", () => {
    const after = editorReducer(START, { type: "INSERT_CAPTIONS", captions: [] })
    expect(after).toBe(START)
  })

  it("leaves nothing selected, so the inspector does not jump", () => {
    const after = editorReducer(
      { ...START, selectedClipId: "clip-1" },
      { type: "INSERT_CAPTIONS", captions: [caption("a", 0)] }
    )
    expect(after.selectedClipId).toBeNull()
  })
})

describe("playing a clip faster or slower", () => {
  function speedState(clips: EditorClip[]) {
    return createInitialEditorState({
      aspect: "9:16",
      tracks: [{ id: "footage", muted: false, clips }],
    })
  }

  const eightSecondTake: EditorClip = {
    id: "clip-1",
    kind: "video",
    name: "Talking",
    mediaId: "media-1",
    startMs: 0,
    durationMs: 8_000,
    trimStartMs: 0,
    sourceDurationMs: 8_000,
  }

  it("gives a clip at twice the speed half the timeline room", () => {
    const after = editorReducer(speedState([eightSecondTake]), {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 2,
    })
    const clip = after.tracks[0].clips[0]
    expect(clip.speed).toBe(2)
    expect(clip.durationMs).toBe(4_000)
  })

  it("keeps the same stretch of recording when the speed changes", () => {
    const after = editorReducer(speedState([eightSecondTake]), {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 0.5,
    })
    const clip = after.tracks[0].clips[0]
    expect(clip.durationMs * (clip.speed ?? 1)).toBe(8_000)
  })

  it("stores nothing when the speed is put back to normal", () => {
    const sped = editorReducer(speedState([eightSecondTake]), {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 2,
    })
    const back = editorReducer(sped, {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 1,
    })
    expect(back.tracks[0].clips[0].speed).toBeUndefined()
    expect(back.tracks[0].clips[0].durationMs).toBe(8_000)
  })

  it("takes only the room up to the next clip when it is slowed down", () => {
    const next: EditorClip = {
      id: "clip-2",
      kind: "video",
      name: "Next",
      mediaId: "media-2",
      startMs: 10_000,
      durationMs: 2_000,
      trimStartMs: 0,
    }
    const after = editorReducer(speedState([eightSecondTake, next]), {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 0.5,
    })
    // Sixteen seconds is what it wanted; ten is what there was.
    expect(after.tracks[0].clips[0].durationMs).toBe(10_000)
    expect(after.tracks[0].clips[1].startMs).toBe(10_000)
  })

  it("splits a sped-up clip at the right moment of the recording", () => {
    const sped = editorReducer(speedState([eightSecondTake]), {
      type: "SET_CLIP_SPEED",
      clipId: "clip-1",
      speed: 2,
    })
    // The clip now holds 4s of timeline. Cutting 1s in is 2s into the file.
    const after = editorReducer(sped, {
      type: "SPLIT_CLIP",
      clipId: "clip-1",
      atMs: 1_000,
    })
    const [left, right] = after.tracks[0].clips
    expect(left.durationMs).toBe(1_000)
    expect(right.trimStartMs).toBe(2_000)
    expect(right.durationMs).toBe(3_000)
    expect(right.speed).toBe(2)
  })
})

describe("colour on a clip", () => {
  function coloured() {
    let state = START
    for (const patch of [
      { brightness: 0.2 },
      { contrast: 1.1 },
      { saturation: 1.3 },
    ]) {
      state = editorReducer(state, {
        type: "UPDATE_CLIP",
        clipId: "clip-1",
        patch,
      })
    }
    return state
  }
  const clipOf = (state: typeof START) => state.tracks[0].clips[0]

  it("resets all three at once, and one undo brings all three back", () => {
    const before = coloured()
    const reset = editorReducer(before, {
      type: "UPDATE_CLIP",
      clipId: "clip-1",
      patch: {
        brightness: undefined,
        contrast: undefined,
        saturation: undefined,
      },
    })
    expect(clipOf(reset)).toMatchObject({
      brightness: undefined,
      contrast: undefined,
      saturation: undefined,
    })
    const undone = editorReducer(reset, { type: "UNDO" })
    expect(clipOf(undone)).toMatchObject({
      brightness: 0.2,
      contrast: 1.1,
      saturation: 1.3,
    })
  })

  const media = {
    mediaId: "media-2",
    url: "https://example.test/new",
    name: "New",
    sourceDurationMs: 10_000,
  }

  it("keeps the colour when the footage is swapped for a picture", () => {
    const after = editorReducer(coloured(), {
      type: "REPLACE_CLIP_MEDIA",
      clipId: "clip-1",
      media: { ...media, fileType: "image" },
    })
    expect(clipOf(after).brightness).toBe(0.2)
  })

  it("drops the colour when the footage is swapped for sound", () => {
    const after = editorReducer(coloured(), {
      type: "REPLACE_CLIP_MEDIA",
      clipId: "clip-1",
      media: { ...media, fileType: "audio" },
    })
    expect(clipOf(after)).toMatchObject({
      brightness: undefined,
      contrast: undefined,
      saturation: undefined,
    })
  })
})

describe("picking several clips", () => {
  const three = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "words",
        muted: false,
        clips: [caption("a", 0), caption("b", 1_000), caption("c", 2_000)],
      },
    ],
  })

  it("adds a clip with Shift held, and the inspector moves to it", () => {
    let state = editorReducer(three, { type: "SELECT_CLIP", clipId: "a" })
    state = editorReducer(state, {
      type: "SELECT_CLIP",
      clipId: "c",
      additive: true,
    })
    expect(state.selectedClipIds).toEqual(["a", "c"])
    expect(state.selectedClipId).toBe("c")
  })

  it("takes a clip back out when it is clicked again with Shift", () => {
    let state = editorReducer(three, { type: "SELECT_CLIP", clipId: "a" })
    state = editorReducer(state, { type: "SELECT_CLIP", clipId: "c", additive: true })
    state = editorReducer(state, { type: "SELECT_CLIP", clipId: "c", additive: true })
    expect(state.selectedClipIds).toEqual(["a"])
    expect(state.selectedClipId).toBe("a")
  })

  it("drops the group when anything else moves the selection", () => {
    let state = editorReducer(three, { type: "SELECT_CLIP", clipId: "a" })
    state = editorReducer(state, { type: "SELECT_CLIP", clipId: "b", additive: true })
    state = editorReducer(state, { type: "DELETE_CLIP", clipId: "b" })
    expect(state.selectedClipId).toBeNull()
    expect(state.selectedClipIds).toEqual([])
  })

  it("deletes every picked clip at once, and one undo brings them all back", () => {
    let state = editorReducer(three, { type: "SELECT_CLIP", clipId: "a" })
    state = editorReducer(state, { type: "SELECT_CLIP", clipId: "c", additive: true })
    state = editorReducer(state, { type: "DELETE_CLIPS", clipIds: state.selectedClipIds })
    const left = state.tracks.flatMap((track) => track.clips.map((clip) => clip.id))
    expect(left).toEqual(["b"])
    expect(state.selectedClipId).toBeNull()
    expect(state.selectedClipIds).toEqual([])
    state = editorReducer(state, { type: "UNDO" })
    const back = state.tracks.flatMap((track) => track.clips.map((clip) => clip.id))
    expect(back.sort()).toEqual(["a", "b", "c"])
  })
})

describe("what stays picked", () => {
  const two = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      { id: "top", muted: false, clips: [caption("a", 0), caption("b", 1_000)] },
      { id: "bottom", muted: false, clips: [caption("c", 0)] },
    ],
  })

  it("keeps the picked clip through Undo and Redo", () => {
    let state = editorReducer(two, { type: "SELECT_CLIP", clipId: "a" })
    state = editorReducer(state, { type: "UPDATE_CLIP", clipId: "a", patch: { text: "New" } })
    state = editorReducer(state, { type: "UNDO" })
    expect([state.selectedClipId, state.selectedClipIds]).toEqual(["a", ["a"]])
    state = editorReducer(state, { type: "REDO" })
    expect([state.selectedClipId, state.selectedClipIds]).toEqual(["a", ["a"]])
  })

  it("lets go of a clip Undo takes off the timeline", () => {
    let state = editorReducer(two, { type: "DELETE_CLIP", clipId: "a" })
    state = editorReducer(state, { type: "UNDO" })
    state = editorReducer(state, { type: "SELECT_CLIPS", clipIds: ["b", "a"] })
    state = editorReducer(state, { type: "REDO" })
    expect([state.selectedClipId, state.selectedClipIds]).toEqual(["b", ["b"]])
  })

  it("counts only clips that exist once a track is deleted", () => {
    let state = editorReducer(two, { type: "SELECT_CLIPS", clipIds: ["a", "b", "c"] })
    state = editorReducer(state, { type: "DELETE_TRACK", trackId: "top" })
    expect([state.selectedClipId, state.selectedClipIds]).toEqual(["c", ["c"]])
    state = editorReducer(two, { type: "SELECT_CLIPS", clipIds: ["c", "a"] })
    state = editorReducer(state, { type: "DELETE_TRACK", trackId: "top" })
    expect([state.selectedClipId, state.selectedClipIds]).toEqual(["c", ["c"]])
  })
})

describe("picking clips with a box and moving them together", () => {
  // Two lanes of words, then one locked lane:
  //   top:    a 0-0.8s, b 1-1.8s
  //   middle: c 0-0.8s, d 3-3.8s
  //   bottom: e 5-5.8s (locked)
  const lanes = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      { id: "top", muted: false, clips: [caption("a", 0), caption("b", 1_000)] },
      { id: "middle", muted: false, clips: [caption("c", 0), caption("d", 3_000)] },
      { id: "bottom", muted: false, locked: true, clips: [caption("e", 5_000)] },
    ],
  })
  const where = (state: { tracks: EditorTrack[] }) =>
    Object.fromEntries(
      state.tracks.flatMap((track) =>
        track.clips.map((clip) => [clip.id, `${track.id}@${clip.startMs}`])
      )
    )

  it("picks what the box touches, and keeps the same state for the same picks", () => {
    const picked = editorReducer(lanes, { type: "SELECT_CLIPS", clipIds: ["a", "c"] })
    expect(picked.selectedClipIds).toEqual(["a", "c"])
    expect(picked.selectedClipId).toBe("c")
    expect(editorReducer(picked, { type: "SELECT_CLIPS", clipIds: ["a", "c"] })).toBe(picked)
    const none = editorReducer(picked, { type: "SELECT_CLIPS", clipIds: [] })
    expect(none.selectedClipId).toBeNull()
  })

  it("moves every picked clip by the same time, and keeps them picked", () => {
    let state = editorReducer(lanes, { type: "SELECT_CLIPS", clipIds: ["a", "c"] })
    state = editorReducer(state, { type: "MOVE_CLIPS", clipIds: ["a", "c"], deltaMs: 5_000, deltaLanes: 0 })
    expect(where(state)).toMatchObject({ a: "top@5000", c: "middle@5000", b: "top@1000" })
    expect(state.tracks[0].clips.map((clip) => clip.id)).toEqual(["b", "a"])
    expect(state.selectedClipIds).toEqual(["a", "c"])
  })

  it("moves the group down a lane together", () => {
    const state = editorReducer(lanes, { type: "MOVE_CLIPS", clipIds: ["b"], deltaMs: 0, deltaLanes: 1 })
    expect(where(state).b).toBe("middle@1000")
  })

  it("snaps the group against a clip it would land on, at the nearest time it all fits", () => {
    // b would land on d at 3s. The nearest fit is b just before d: a at 1.2s, b at 2.2s.
    const state = editorReducer(lanes, { type: "MOVE_CLIPS", clipIds: ["a", "b"], deltaMs: 2_000, deltaLanes: 1 })
    expect(where(state)).toMatchObject({ a: "middle@1200", b: "middle@2200", c: "middle@0", d: "middle@3000" })
  })

  it("snaps a group dragged over the first clip to just after it, keeping its spacing", () => {
    const row = createInitialEditorState({
      aspect: "9:16",
      tracks: [{ id: "one", muted: false, clips: [caption("x", 0), caption("y", 2_000), caption("z", 3_000)] }],
    })
    const plan = planGroupMove(row.tracks, ["y", "z"], -1_800, 0)
    expect([plan.fits, plan.deltaMs]).toEqual([true, -1_200])
    expect(where(editorReducer(row, { type: "MOVE_CLIPS", clipIds: ["y", "z"], deltaMs: -1_800, deltaLanes: 0 }))).toEqual({
      x: "one@0",
      y: "one@800",
      z: "one@1800",
    })
  })

  it("goes past the last clip when no gap is wide enough", () => {
    // A lane of 0.8s clips end to end has no gap for a and b together.
    const full = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        { id: "top", muted: false, clips: [caption("a", 0), caption("b", 900)] },
        { id: "low", muted: false, clips: [caption("p", 0), caption("q", 800), caption("r", 1_600), caption("s", 2_400)] },
      ],
    })
    const plan = planGroupMove(full.tracks, ["a", "b"], 0, 1)
    // The end of the lane is always free, so it snaps after s.
    expect([plan.fits, plan.deltaMs]).toEqual([true, 3_200])
  })

  it("stops at 0:00 and at the first and last lanes it may use", () => {
    // Held at 0:00 and the top lane, where a sits, so it snaps to the first room: after b, at 1.8s.
    const early = planGroupMove(lanes.tracks, ["d"], -9_000, -4)
    expect([early.deltaMs, early.deltaLanes]).toEqual([-1_200, -1])
    const up = editorReducer(lanes, { type: "MOVE_CLIPS", clipIds: ["d"], deltaMs: -1_000, deltaLanes: -4 })
    expect(where(up).d).toBe("top@2000")
    // Five lanes down stops at the bottom lane, which is locked here, so the
    // group springs back.
    const low = planGroupMove(lanes.tracks, ["d"], 0, 5)
    expect([low.deltaLanes, low.fits]).toEqual([1, false])
  })

  it("does not move a group holding a clip on a locked lane", () => {
    const state = editorReducer(lanes, { type: "MOVE_CLIPS", clipIds: ["d", "e"], deltaMs: 1_000, deltaLanes: 0 })
    expect(state).toBe(lanes)
  })

  it("says why a group springs back, and nothing when it lands", () => {
    expect(planGroupMove(lanes.tracks, ["d", "e"], 1_000, 0).why).toBe(GROUP_MOVE_WHY.locked)
    expect(planGroupMove(lanes.tracks, ["d"], 0, 5).why).toBe(GROUP_MOVE_WHY.locked)
    expect(planGroupMove(lanes.tracks, ["a", "c"], 5_000, 0).why).toBeNull()
  })

  it("takes the whole move back with one Undo", () => {
    let state = editorReducer(lanes, { type: "MOVE_CLIPS", clipIds: ["a", "c", "d"], deltaMs: 6_000, deltaLanes: 0 })
    expect(where(state)).toMatchObject({ a: "top@6000", c: "middle@6000", d: "middle@9000" })
    state = editorReducer(state, { type: "UNDO" })
    expect(where(state)).toEqual(where(lanes))
  })

  it("carries the subtitles over a moved clip with it", () => {
    const footage = createInitialEditorState({
      aspect: "16:9",
      tracks: [
        {
          id: "footage",
          muted: false,
          clips: [
            { id: "v1", kind: "video", name: "Walk", mediaId: "m1", startMs: 0, durationMs: 4_000, trimStartMs: 0 },
          ],
        },
      ],
      subtitles: [{ id: "s1", startMs: 1_000, endMs: 2_000, text: "Bloor and Yonge" }],
    })
    const state = editorReducer(footage, { type: "MOVE_CLIPS", clipIds: ["v1"], deltaMs: 10_000, deltaLanes: 0 })
    expect(state.subtitles.map((line) => [line.startMs, line.endMs])).toEqual([[11_000, 12_000]])
  })

  describe("with ads in the group", () => {
    const MIN = 60_000
    let count = 0
    const newId = () => `group-ad-${++count}`
    function withAd(mode: "over" | "pause") {
      const base = createInitialEditorState({
        aspect: "16:9",
        tracks: [
          {
            id: "footage",
            muted: false,
            clips: [
              { id: "talk", kind: "video", name: "Talk", mediaId: "talk", startMs: 0, durationMs: 6 * MIN, trimStartMs: 0, sourceDurationMs: 20 * MIN },
            ],
          },
          { id: "words", muted: false, clips: [caption("w", 10_000)] },
        ],
      })
      const tracks = placeAds(
        base.tracks,
        clipAdTemplate({ shelfId: "shelf-1", name: "Sponsor", mediaId: "sponsor", url: "https://example.com/sponsor.mp4", fileType: "video", durationMs: 30_000, mode }),
        1,
        newId
      )
      if (!Array.isArray(tracks)) throw new Error(tracks.refusal)
      const state = editorReducer(base, { type: "EDIT_ADS", tracks })
      const ad = state.tracks.find((track) => track.ads)!.clips[0]
      return { state, adId: ad.id, adStart: ad.startMs }
    }

    it("moves an ad in time only, so the group keeps its lanes", () => {
      const { state, adId, adStart } = withAd("over")
      const moved = editorReducer(state, { type: "MOVE_CLIPS", clipIds: [adId, "w"], deltaMs: 5_000, deltaLanes: 1 })
      const ad = moved.tracks.find((track) => track.ads)!.clips[0]
      expect(ad.startMs).toBe(adStart + 5_000)
      expect(ad.ad?.auto).toBeUndefined()
      expect(where(moved).w).toBe("words@15000")
    })

    it("does not move a group holding a pause ad", () => {
      const { state, adId } = withAd("pause")
      const wordsClip = state.tracks.find((track) => track.id === "words")!.clips[0]
      expect(
        editorReducer(state, { type: "MOVE_CLIPS", clipIds: [adId, wordsClip.id], deltaMs: 5_000, deltaLanes: 0 })
      ).toBe(state)
      expect(planGroupMove(state.tracks, [adId, wordsClip.id], 5_000, 0).why).toBe(GROUP_MOVE_WHY.pauseAd)
    })

    it("never lands a clip other than an ad on the Ads lane", () => {
      const { state } = withAd("over")
      const plan = planGroupMove(state.tracks, ["talk"], 0, -1)
      expect(plan.deltaLanes).toBe(0)
    })
  })
})

describe("pasting copied clips", () => {
  // Three clips with a one-second gap and then a two-second gap between them.
  const copied = [
    { clip: caption("p1", 0), lane: 0 },
    { clip: caption("p2", 1_800), lane: 0 },
    { clip: caption("p3", 4_600), lane: 0 },
  ]
  const empty = createInitialEditorState()

  it("keeps the gaps between the clips, starting at the playhead", () => {
    const after = editorReducer(empty, {
      type: "PASTE_CLIPS",
      clips: copied,
      atMs: 5_000,
    })
    expect(after.tracks[0].clips.map((clip) => clip.startMs)).toEqual([
      5_000, 6_800, 9_600,
    ])
    expect(after.selectedClipIds).toEqual(["p1", "p2", "p3"])
    expect(after.past).toHaveLength(1)
  })

  it("lands on the lane it is aimed at, and lower lanes follow it", () => {
    const after = editorReducer(empty, {
      type: "PASTE_CLIPS",
      clips: [
        { clip: caption("top", 0), lane: 0 },
        { clip: caption("under", 0), lane: 1 },
      ],
      atMs: 0,
      trackId: empty.tracks[1].id,
    })
    expect(after.tracks[1].clips.map((clip) => clip.id)).toEqual(["top"])
    expect(after.tracks[2].clips.map((clip) => clip.id)).toEqual(["under"])
  })

  it("goes onto a new lane whole when one clip would overlap", () => {
    const busy = createInitialEditorState({
      aspect: "9:16",
      tracks: [{ id: "words", muted: false, clips: [caption("in-the-way", 7_000)] }],
    })
    const after = editorReducer(busy, {
      type: "PASTE_CLIPS",
      clips: copied,
      atMs: 5_000,
      trackId: "words",
    })
    expect(after.tracks[0].clips.map((clip) => clip.id)).toEqual(["in-the-way"])
    expect(after.tracks[1].clips.map((clip) => clip.startMs)).toEqual([
      5_000, 6_800, 9_600,
    ])
  })

  it("is refused whole when a lane would pass its clip limit", () => {
    const crowded = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          id: "words",
          muted: false,
          clips: Array.from({ length: 499 }, (_, index) =>
            caption(`c-${index}`, index * 1_000)
          ),
        },
      ],
    })
    const after = editorReducer(crowded, {
      type: "PASTE_CLIPS",
      clips: copied,
      atMs: 600_000,
      trackId: "words",
    })
    expect(after).toBe(crowded)
  })

  it("is refused whole when there is no room for another lane", () => {
    const full = createInitialEditorState({
      aspect: "9:16",
      tracks: Array.from({ length: 50 }, (_, index) => ({
        id: `lane-${index}`,
        muted: false,
        clips: [caption(`c-${index}`, 0)],
      })),
    })
    const after = editorReducer(full, {
      type: "PASTE_CLIPS",
      clips: copied,
      atMs: 0,
    })
    expect(after).toBe(full)
  })
})

describe("laying music under the project", () => {
  const music = (id: string, startMs: number, fadeOutMs?: number): EditorClip => ({
    id,
    kind: "audio",
    name: "Song",
    mediaId: "song",
    startMs,
    durationMs: 4_000,
    trimStartMs: 0,
    fadeOutMs,
  })

  it("adds one ducked lane at the bottom, and one undo takes it all away", () => {
    const clips = [music("m1", 0), music("m2", 4_000, 2_000)]
    const laid = editorReducer(START, { type: "ADD_MUSIC_TRACK", clips })

    const lane = laid.tracks.at(-1)!
    expect(laid.tracks).toHaveLength(START.tracks.length + 1)
    expect(lane.duck).toBe(true)
    expect(lane.clips.map((clip) => clip.id)).toEqual(["m1", "m2"])
    expect(laid.selectedClipId).toBe("m1")

    const undone = editorReducer(laid, { type: "UNDO" })
    expect(undone.tracks).toEqual(START.tracks)
  })

  it("adds both tracks of a blend or neither, when only one fits", () => {
    const lanes = (count: number) =>
      createInitialEditorState({
        aspect: "16:9",
        tracks: Array.from({ length: count }, (_, index) => ({ id: `lane-${index}`, muted: false, clips: [] })),
      })
    const add = { type: "ADD_MUSIC_TRACK", clips: [music("m1", 0)], blended: [music("m2", 3_000)] } as const
    const full = lanes(49)
    expect(editorReducer(full, { ...add, clips: [...add.clips], blended: [...add.blended] })).toBe(full)
    expect(editorReducer(lanes(48), { ...add, clips: [...add.clips], blended: [...add.blended] }).tracks).toHaveLength(50)
  })

  it("replaces the old music and puts it back in one Undo, and no subtitle moves", () => {
    // The old song sits on an ordinary track, where a subtitle over it counts as its own.
    const before = createInitialEditorState({
      aspect: "16:9",
      tracks: [{ id: "songs", muted: false, clips: [music("old", 0)] }],
      subtitles: [{ id: "line", startMs: 1_000, endMs: 2_000, text: "Hello" }],
    })
    const after = editorReducer(before, { type: "ADD_MUSIC_TRACK", clips: [music("m1", 0)], replacing: ["old"] })
    expect(after.tracks.flatMap((track) => track.clips.map((clip) => clip.id))).toEqual(["m1"])
    expect(after.subtitles).toBe(before.subtitles)
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(before.tracks)

    const swapped = editorReducer(before, {
      type: "SWAP_SONG",
      tracks: [{ id: "songs", muted: false, clips: [{ ...music("new", 0), mediaId: "other" }] }],
    })
    expect(swapped.subtitles).toBe(before.subtitles)
    expect(editorReducer(swapped, { type: "UNDO" }).tracks).toEqual(before.tracks)
  })

  it("does nothing with no clips", () => {
    expect(editorReducer(START, { type: "ADD_MUSIC_TRACK", clips: [] })).toBe(
      START
    )
  })

  it("keeps the fade on the end when a faded clip is split", () => {
    const laid = editorReducer(START, {
      type: "ADD_MUSIC_TRACK",
      clips: [music("m1", 0, 2_000)],
    })
    const split = editorReducer(laid, {
      type: "SPLIT_CLIP",
      clipId: "m1",
      atMs: 1_000,
    })
    const [left, right] = split.tracks.at(-1)!.clips
    expect(left.fadeOutMs).toBeUndefined()
    expect(right.fadeOutMs).toBe(2_000)
  })
})

describe("fades when a clip is cut", () => {
  const faded = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "footage",
        muted: false,
        clips: [
          {
            id: "take",
            kind: "video",
            name: "Talking",
            mediaId: "media-1",
            startMs: 0,
            durationMs: 8_000,
            trimStartMs: 0,
            fadeInMs: 3_000,
            fadeOutMs: 1_500,
            pictureFadeInMs: 500,
            pictureFadeOutMs: 1_000,
          },
        ],
      },
    ],
  })
  const fadesOf = (clip: EditorClip) => ({
    fadeInMs: clip.fadeInMs,
    fadeOutMs: clip.fadeOutMs,
    pictureFadeInMs: clip.pictureFadeInMs,
    pictureFadeOutMs: clip.pictureFadeOutMs,
  })

  it("keeps the fades in on the left half and the fades out on the right", () => {
    const split = editorReducer(faded, {
      type: "SPLIT_CLIP",
      clipId: "take",
      atMs: 4_000,
    })
    const [left, right] = split.tracks[0].clips
    expect(fadesOf(left)).toEqual({
      fadeInMs: 3_000,
      fadeOutMs: undefined,
      pictureFadeInMs: 500,
      pictureFadeOutMs: undefined,
    })
    expect(fadesOf(right)).toEqual({
      fadeInMs: undefined,
      fadeOutMs: 1_500,
      pictureFadeInMs: undefined,
      pictureFadeOutMs: 1_000,
    })
  })

  it("puts both fades back on one press of undo", () => {
    const split = editorReducer(faded, {
      type: "SPLIT_CLIP",
      clipId: "take",
      atMs: 4_000,
    })
    expect(editorReducer(split, { type: "UNDO" }).tracks).toEqual(faded.tracks)
  })

  it("fades only the two ends of a take that jump cuts cut into pieces", () => {
    const after = editorReducer(faded, {
      type: "APPLY_JUMP_CUTS",
      clipId: "take",
      removals: [
        { clipStartMs: 2_000, clipEndMs: 2_500 },
        { clipStartMs: 5_000, clipEndMs: 5_500 },
      ],
      rippleClipIds: [],
    })
    const pieces = after.tracks[0].clips
    expect(pieces).toHaveLength(3)
    expect(pieces.map(fadesOf)).toEqual([
      {
        fadeInMs: 3_000,
        fadeOutMs: undefined,
        pictureFadeInMs: 500,
        pictureFadeOutMs: undefined,
      },
      {
        fadeInMs: undefined,
        fadeOutMs: undefined,
        pictureFadeInMs: undefined,
        pictureFadeOutMs: undefined,
      },
      {
        fadeInMs: undefined,
        fadeOutMs: 1_500,
        pictureFadeInMs: undefined,
        pictureFadeOutMs: 1_000,
      },
    ])
  })
})

describe("adding words or a sticker", () => {
  const sticker = (id: string): EditorClip => ({ ...caption(id, 0), text: "🔥" })

  it("goes on a new lane at the top when the footage is under the playhead", () => {
    const after = editorReducer(START, {
      type: "ADD_OVERLAY",
      clip: sticker("s1"),
      atMs: 1_000,
    })
    expect(after.tracks).toHaveLength(2)
    expect(after.tracks[0].clips.map((clip) => clip.id)).toEqual(["s1"])
    expect(after.tracks[0].clips[0].startMs).toBe(1_000)
    expect(after.tracks[1].id).toBe("footage")
    expect(after.selectedClipId).toBe("s1")
  })

  it("reuses a lane above the footage that has room", () => {
    const once = editorReducer(START, {
      type: "ADD_OVERLAY",
      clip: sticker("s1"),
      atMs: 0,
    })
    const twice = editorReducer(once, {
      type: "ADD_OVERLAY",
      clip: sticker("s2"),
      atMs: 5_000,
    })
    expect(twice.tracks).toHaveLength(2)
    expect(twice.tracks[0].clips.map((clip) => clip.id)).toEqual(["s1", "s2"])
  })

  it("never takes an empty lane under the footage", () => {
    const withLaneBelow = {
      ...START,
      tracks: [...START.tracks, { id: "below", muted: false, clips: [] }],
    }
    const after = editorReducer(withLaneBelow, {
      type: "ADD_OVERLAY",
      clip: sticker("s1"),
      atMs: 0,
    })
    expect(after.tracks.map((track) => track.id).slice(1)).toEqual([
      "footage",
      "below",
    ])
    expect(after.tracks[0].clips.map((clip) => clip.id)).toEqual(["s1"])
  })

  it("can go under a lane that only holds sound", () => {
    const soundOnTop = {
      ...START,
      tracks: [
        {
          id: "voice",
          muted: false,
          clips: [
            {
              id: "v1",
              kind: "audio" as const,
              name: "Voice",
              mediaId: "m2",
              startMs: 0,
              durationMs: 8_000,
              trimStartMs: 0,
            },
          ],
        },
        { id: "words", muted: false, clips: [] },
        ...START.tracks,
      ],
    }
    const after = editorReducer(soundOnTop, {
      type: "ADD_OVERLAY",
      clip: sticker("s1"),
      atMs: 0,
    })
    expect(after.tracks).toHaveLength(3)
    expect(after.tracks[1].clips.map((clip) => clip.id)).toEqual(["s1"])
  })
})

describe("swapping a small picture for footage", () => {
  it("puts the clip back to the full frame", () => {
    const picture = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          id: "stickers",
          muted: false,
          clips: [
            {
              id: "logo",
              kind: "image",
              name: "logo.png",
              mediaId: "m1",
              scale: 0.3,
              x: 0.2,
              y: 0.8,
              startMs: 0,
              durationMs: 3_000,
              trimStartMs: 0,
            },
          ],
        },
      ],
    })
    const swapped = (fileType: "image" | "video") =>
      editorReducer(picture, {
        type: "REPLACE_CLIP_MEDIA",
        clipId: "logo",
        media: {
          mediaId: "m2",
          url: "https://example.test/m2",
          name: "new",
          fileType,
          sourceDurationMs: 10_000,
        },
      }).tracks[0].clips[0]
    expect(swapped("image")).toMatchObject({ scale: 0.3, x: 0.2, y: 0.8 })
    const video = swapped("video")
    expect(video.scale).toBeUndefined()
    expect(video.x).toBeUndefined()
    expect(video.y).toBeUndefined()
  })
})

describe("a locked window", () => {
  it("refuses changes to the timeline and says so, but still selects", () => {
    const refused = vi.fn()
    const store = createEditorStore(START, "Reel", refused)
    store.setLock("read-only")

    store.dispatch({ type: "DELETE_CLIP", clipId: "clip-1" })
    store.dispatch({ type: "SET_ASPECT", aspect: "1:1" })
    expect(refused).toHaveBeenCalledTimes(2)
    expect(store.getSnapshot().state.tracks).toBe(START.tracks)
    expect(store.getSnapshot().state.aspect).toBe("9:16")

    store.dispatch({ type: "SELECT_CLIP", clipId: "clip-1" })
    expect(store.getSnapshot().state.selectedClipId).toBe("clip-1")
    expect(refused).toHaveBeenCalledTimes(2)
  })

  it("stops costly work before it runs only while locked", () => {
    const refused = vi.fn()
    const store = createEditorStore(START, "Reel", refused)
    expect(store.refuseIfLocked()).toBe(false)
    store.setLock("read-only")
    expect(store.refuseIfLocked()).toBe(true)
    expect(refused).toHaveBeenCalledTimes(1)
  })

  it("lets a clash replace read-only, never the other way round", () => {
    const store = createEditorStore(START, "Reel")
    store.setLock("read-only")
    store.setLock("conflict")
    store.setLock("read-only")
    expect(store.getSnapshot().lock).toBe("conflict")
    expect(store.getSnapshot().saveStatus).toBe("error")
  })
})

describe("Escape in the middle of a drag that writes as it goes (Polish/14 Part 9)", () => {
  it("puts the clip back and keeps no undo or redo step for it", () => {
    const store = createEditorStore(START, "Reel")
    store.dispatch({ type: "UPDATE_CLIP", clipId: "clip-1", patch: { scale: 0.6 } })
    store.dispatch({ type: "UPDATE_CLIP", clipId: "clip-1", patch: { scale: 0.4 }, transient: true })
    store.dispatch({ type: "DROP_LAST_STEP" })
    const { state } = store.getSnapshot()
    expect(state.tracks).toEqual(START.tracks)
    expect(state.past).toEqual([])
    expect(state.future).toEqual([])
  })

  it("does nothing with no step to drop", () => {
    expect(editorReducer(START, { type: "DROP_LAST_STEP" })).toBe(START)
  })
})

describe("restoring a version from History", () => {
  const version = {
    aspect: "16:9" as const,
    tracks: [{ id: "older", muted: false, clips: [caption("then", 0)] }],
  }

  it("puts the version on screen, shape and all, with nothing selected", () => {
    const selected = editorReducer(START, { type: "SELECT_CLIP", clipId: "clip-1" })
    const after = editorReducer(selected, { type: "RESTORE_TIMELINE", timeline: version })
    expect(after.tracks).toEqual(version.tracks)
    expect(after.aspect).toBe("16:9")
    expect(after.selectedClipId).toBeNull()
    expect(after.selectedClipIds).toEqual([])
  })

  it("comes off in one press of undo", () => {
    const after = editorReducer(START, { type: "RESTORE_TIMELINE", timeline: version })
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(START.tracks)
  })

  it("is refused in a read-only window", () => {
    const refused = vi.fn()
    const store = createEditorStore(START, "Reel", refused)
    store.setLock("read-only")
    store.dispatch({ type: "RESTORE_TIMELINE", timeline: version })
    expect(refused).toHaveBeenCalledOnce()
    expect(store.getSnapshot().state.tracks).toEqual(START.tracks)
  })
})

describe("a moving shot landing on its picture", () => {
  const still = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "pictures",
        muted: false,
        clips: [
          {
            id: "seven",
            kind: "image",
            name: "Lighthouse",
            mediaId: "still",
            startMs: 5_000,
            durationMs: 4_000,
            trimStartMs: 0,
            motion: "push-in",
          },
        ],
      },
    ],
  })
  const land = {
    type: "LAND_MOVING_SHOT" as const,
    clipId: "seven",
    clipMediaId: "still",
    pieces: [
      {
        mediaId: "shot",
        url: "https://example.test/shot",
        durationMs: 4_000,
        origin: {
          tool: "animate" as const,
          model: "gemini-omni-1.1-flash",
          prompt: "The lamp turning",
          firstFrameMediaId: "still",
          referenceMediaIds: [],
          extras: [],
          aspectRatio: "9:16" as const,
          quality: "720p" as const,
        },
      },
    ],
  }

  it("swaps the picture in one step, and one Undo brings it back", () => {
    const landed = editorReducer(still, land)
    expect(landed.tracks[0].clips[0]).toMatchObject({ id: "seven", kind: "video", mediaId: "shot" })
    expect(editorReducer(landed, { type: "UNDO" }).tracks).toEqual(still.tracks)
  })

  it("changes nothing when the picture has gone", () => {
    const gone = editorReducer(still, { type: "DELETE_CLIP", clipId: "seven" })
    expect(editorReducer(gone, land)).toBe(gone)
  })
})

describe("making a clip again", () => {
  const voiceOrigin = {
    tool: "voice" as const,
    model: "eleven_multilingual_v2",
    prompt: "Scene four.",
    voice: { id: "rachel", name: "Rachel", speaker: "elevenlabs" as const },
  }
  const spoken = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      { id: "words", muted: false, clips: [{ ...caption("c1", 1_000), spokenBy: "line" }] },
      {
        id: "voices",
        muted: false,
        clips: [
          {
            id: "line",
            kind: "audio",
            name: "Scene four",
            mediaId: "old-sound",
            startMs: 1_000,
            durationMs: 2_000,
            trimStartMs: 0,
            origin: voiceOrigin,
          },
        ],
      },
    ],
  })

  it("swaps a voice line and its captions in one step, and one Undo brings both back", () => {
    const remade = editorReducer(spoken, {
      type: "REMAKE_VOICE_LINE",
      clipId: "line",
      look: DEFAULT_CAPTION_LOOK,
      line: {
        mediaId: "new-sound",
        url: "https://example.test/new.mp3",
        name: "Scene four again",
        durationMs: 2_500,
        captions: [{ startMs: 0, endMs: 2_500, text: "Scene four, again." }],
        origin: { ...voiceOrigin, prompt: "Scene four, again." },
      },
    })
    expect(remade.tracks[1].clips[0]).toMatchObject({ mediaId: "new-sound", durationMs: 2_500 })
    expect(remade.tracks[0].clips.map((clip) => clip.text)).toEqual(["Scene four, again."])
    expect(editorReducer(remade, { type: "UNDO" }).tracks).toEqual(spoken.tracks)
  })

  it("forgets the recipe when a voice line is cut, but not when a picture is", () => {
    const cut = editorReducer(spoken, { type: "SPLIT_CLIP", clipId: "line", atMs: 2_000 })
    expect(cut.tracks[1].clips.map((clip) => clip.origin)).toEqual([undefined, undefined])

    const pictureOrigin = {
      tool: "first-frame" as const,
      model: "gemini-2.5-flash-image",
      prompt: "Mia in a kitchen",
      referenceMediaIds: [],
      actorId: "mia",
      extras: [],
      aspectRatio: "9:16" as const,
    }
    const picture = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          id: "pictures",
          muted: false,
          clips: [
            {
              id: "pic",
              kind: "image",
              name: "Mia",
              mediaId: "frame",
              startMs: 0,
              durationMs: 4_000,
              trimStartMs: 0,
              origin: pictureOrigin,
            },
          ],
        },
      ],
    })
    const halves = editorReducer(picture, { type: "SPLIT_CLIP", clipId: "pic", atMs: 2_000 })
    expect(halves.tracks[0].clips.map((clip) => clip.origin)).toEqual([pictureOrigin, pictureOrigin])
  })

  it("forgets the recipe when the clip is given another file", () => {
    const replaced = editorReducer(spoken, {
      type: "REPLACE_CLIP_MEDIA",
      clipId: "line",
      media: {
        mediaId: "upload",
        url: "https://example.test/upload.mp3",
        name: "upload.mp3",
        fileType: "audio",
        sourceDurationMs: 2_000,
      },
    })
    expect(replaced.tracks[1].clips[0].origin).toBeUndefined()
  })
})

describe("a sticker with its sound", () => {
  const sticker: EditorClip = {
    id: "sub",
    kind: "shape",
    name: "Subscribe button",
    shape: "subscribe",
    startMs: 0,
    durationMs: 3_500,
    trimStartMs: 0,
  }
  const click: EditorClip = {
    id: "click",
    kind: "audio",
    name: "Click (Subscribe)",
    stockSound: "click",
    startMs: 0,
    durationMs: 40,
    trimStartMs: 0,
  }

  it("lays the sound on a lane of its own at the press, with the sticker picked", () => {
    const after = editorReducer(START, {
      type: "ADD_OVERLAY_WITH_SOUNDS",
      clip: sticker,
      atMs: 2_000,
      sounds: [{ clip: click, atMs: 3_100 }],
    })
    const placed = after.tracks.flatMap((track) => track.clips)
    expect(placed.find((clip) => clip.id === "sub")?.startMs).toBe(2_000)
    expect(placed.find((clip) => clip.id === "click")?.startMs).toBe(3_100)
    const soundLane = after.tracks.find((track) => track.clips.some((clip) => clip.id === "click"))
    expect(soundLane?.clips).toHaveLength(1)
    expect(after.selectedClipId).toBe("sub")
  })

  it("comes off with one Undo", () => {
    const after = editorReducer(START, {
      type: "ADD_OVERLAY_WITH_SOUNDS",
      clip: sticker,
      atMs: 0,
      sounds: [
        { clip: click, atMs: 1_100 },
        { clip: { ...click, id: "ding" }, atMs: 2_200 },
      ],
    })
    expect(after.tracks.filter((track) => track.clips.some((clip) => clip.kind === "audio"))).toHaveLength(2)
    expect(after.selectedClipId).toBe("sub")
    expect(editorReducer(after, { type: "UNDO" }).tracks).toEqual(START.tracks)
  })
})

describe("a Subscribe click's link to its sticker", () => {
  const withClick = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      {
        id: "stickers",
        muted: false,
        clips: [
          { id: "sub", kind: "shape", name: "Subscribe button", shape: "subscribe", startMs: 0, durationMs: 3_500, trimStartMs: 0 },
        ],
      },
      {
        id: "click-lane",
        muted: false,
        clips: [
          { id: "click", kind: "audio", name: "Click", stockSound: "click", pressFor: "sub", startMs: 1_100, durationMs: 400, trimStartMs: 0 },
        ],
      },
    ],
  })
  const clicks = (state: typeof withClick) =>
    state.tracks.flatMap((track) => track.clips).filter((clip) => clip.kind === "audio")

  it("is not copied to a duplicate", () => {
    const after = editorReducer(withClick, { type: "DUPLICATE_CLIP", clipId: "click" })
    expect(clicks(after).map((clip) => clip.pressFor)).toEqual(["sub", undefined])
  })

  it("stays with the first piece of a split", () => {
    const after = editorReducer(withClick, { type: "SPLIT_CLIP", clipId: "click", atMs: 1_300 })
    expect(clicks(after).map((clip) => clip.pressFor)).toEqual(["sub", undefined])
  })
})

describe("the bell on a YouTube Subscribe sticker", () => {
  const start = createInitialEditorState({
    aspect: "16:9",
    tracks: [
      {
        id: "stickers",
        muted: false,
        clips: [
          { id: "sub", kind: "shape", name: "Subscribe button", shape: "subscribe", socialPlatform: "tiktok", startMs: 5_000, durationMs: 3_500, trimStartMs: 0 },
        ],
      },
      {
        id: "click-lane",
        muted: false,
        clips: [{ id: "click", kind: "audio", name: "Click", stockSound: "click", pressFor: "sub", startMs: 6_100, durationMs: 40, trimStartMs: 0 }],
      },
    ],
  })
  const bells = (state: typeof start) => state.tracks.flatMap((track) => track.clips).filter((clip) => clip.bellPress)
  const youtube = editorReducer({ ...start, selectedClipId: "sub" }, { type: "SET_SUBSCRIBE_APP", clipId: "sub", platform: "youtube" })

  it("brings its ding at the bell's press, on a lane of its own", () => {
    expect(bells(youtube)).toEqual([expect.objectContaining({ kind: "audio", stockSound: "chime", pressFor: "sub", startMs: 7_200 })])
    expect(youtube.tracks.map((track) => track.clips.map((clip) => clip.name))).toEqual([["Subscribe button"], ["Click"], ["Soft ding (bell)"]])
    expect(youtube.selectedClipId).toBe("sub")
    expect(bells(youtube).every((clip) => clipSchema.safeParse(clip).success)).toBe(true)
  })

  it("goes with one Undo, or with another app's button", () => {
    expect(editorReducer(youtube, { type: "UNDO" }).tracks).toEqual(start.tracks)
    const instagram = editorReducer(youtube, { type: "SET_SUBSCRIBE_APP", clipId: "sub", platform: "instagram" })
    expect(bells(instagram)).toEqual([])
    expect(instagram.tracks.map((track) => track.clips.map((clip) => clip.id))).toEqual([["sub"], ["click"]])
  })

  it("never lays a second one", () => {
    expect(editorReducer(youtube, { type: "SET_SUBSCRIBE_APP", clipId: "sub", platform: "youtube" })).toBe(youtube)
  })

  it("stays away when the sticker is gone before the bell is pressed", () => {
    const short = editorReducer(start, { type: "UPDATE_CLIP", clipId: "sub", patch: { durationMs: 2_000 } })
    const after = editorReducer(short, { type: "SET_SUBSCRIBE_APP", clipId: "sub", platform: "youtube" })
    expect(after.tracks[0].clips[0].socialPlatform).toBe("youtube")
    expect(bells(after)).toEqual([])
  })

  it("is not run into by a longer click sound", () => {
    const longer = editorReducer(youtube, { type: "UPDATE_CLIP", clipId: "click", patch: { stockSound: "riser", durationMs: 2_000 } })
    for (const track of longer.tracks) {
      track.clips.slice(1).forEach((clip, i) => expect(clip.startMs).toBeGreaterThanOrEqual(track.clips[i].startMs + track.clips[i].durationMs))
    }
  })
})

describe("a Subscribe sticker's click and ding (Polish/21 Part 9)", () => {
  const sound = (id: string, startMs: number, more: Partial<EditorClip> = {}): EditorClip => ({
    id, kind: "audio", name: id, stockSound: "click", startMs, durationMs: 400, trimStartMs: 0, ...more,
  })
  const walk = (extra: { click?: Partial<EditorClip>; clickLane?: EditorClip[]; locked?: boolean } = {}) =>
    createInitialEditorState({
      aspect: "16:9",
      tracks: [
        { id: "stickers", muted: false, clips: [{ id: "sub", kind: "shape", name: "Subscribe button", shape: "subscribe", socialPlatform: "youtube", startMs: 5_000, durationMs: 3_500, trimStartMs: 0 }] },
        { id: "ding-lane", muted: false, clips: [sound("ding", 7_200, { pressFor: "sub", bellPress: true })] },
        { id: "click-lane", muted: false, locked: extra.locked, clips: [sound("click", 6_100, { pressFor: "sub", ...extra.click }), ...(extra.clickLane ?? [])] },
        { id: "footage", muted: false, clips: [{ id: "talk", kind: "video", name: "Talk", mediaId: "talk", startMs: 0, durationMs: 60_000, trimStartMs: 0, sourceDurationMs: 60_000 }] },
      ],
      subtitles: [{ id: "s1", startMs: 6_100, endMs: 7_900, text: "Bloor and Yonge" }],
      review: { marks: [{ id: "m1", startMs: 6_100, endMs: 6_400 }] },
    } as never)
  const at = (state: ReturnType<typeof walk>) =>
    Object.fromEntries(state.tracks.flatMap((track) => track.clips).map((clip) => [clip.id, clip.startMs]))
  const move = (state: ReturnType<typeof walk>, startMs: number, clipId = "sub", toTrackId = "stickers") =>
    editorReducer(state, { type: "MOVE_CLIP", clipId, toTrackId, startMs, ripple: true })

  it("go where the button goes, and one Undo puts all three back", () => {
    const moved = move(walk(), 20_000)
    expect(at(moved)).toMatchObject({ sub: 20_000, click: 21_100, ding: 22_200, talk: 0 })
    expect(at(editorReducer(moved, { type: "UNDO" }))).toEqual(at(walk()))
    // Back again: still the button's own.
    expect(at(move(moved, 5_000))).toEqual(at(walk()))
  })

  it("leave the subtitles and marks over them alone, even when the click is a sound of your own", () => {
    for (const click of [{}, { stockSound: undefined, mediaId: "my-click" }]) {
      const before = walk({ click })
      for (const after of [move(before, 20_000), editorReducer(before, { type: "DELETE_CLIPS", clipIds: ["sub"] })]) {
        expect(after.subtitles).toBe(before.subtitles)
        expect(after.marks).toBe(before.marks)
      }
    }
  })

  it("stay put once moved by hand, and on a locked lane", () => {
    const byHand = move(walk(), 6_300, "click", "click-lane")
    expect(at(move(byHand, 20_000))).toMatchObject({ click: 6_300, ding: 22_200 })
    expect(at(editorReducer(byHand, { type: "DELETE_CLIP", clipId: "sub" }))).toEqual({ click: 6_300, talk: 0 })
    expect(at(move(walk({ locked: true }), 20_000))).toMatchObject({ click: 6_100, ding: 22_200 })
    expect(at(editorReducer(walk({ locked: true }), { type: "DELETE_CLIP", clipId: "sub" }))).toEqual({ click: 6_100, talk: 0 })
  })

  it("go with a button deleted off a locked lane, which does not move", () => {
    const start = walk()
    const locked = { ...start, tracks: start.tracks.map((track) => (track.id === "stickers" ? { ...track, locked: true } : track)) }
    expect(move(locked, 20_000)).toBe(locked)
    expect(at(editorReducer(locked, { type: "DELETE_CLIPS", clipIds: ["sub"] }))).toEqual({ talk: 0 })
  })

  it("still land when the video holds the most tracks it can, and one Undo takes all three", () => {
    const full = createInitialEditorState({
      aspect: "16:9",
      tracks: Array.from({ length: MAX_TIMELINE_TRACKS }, (_, index) => ({ id: `lane-${index}`, muted: false, clips: [] })),
    } as never)
    const laid = editorReducer(full, {
      type: "ADD_OVERLAY_WITH_SOUNDS",
      clip: { id: "sub", kind: "shape", name: "Subscribe button", shape: "subscribe", socialPlatform: "youtube", startMs: 0, durationMs: 3_500, trimStartMs: 0 },
      atMs: 2_000,
      sounds: [
        { clip: sound("click", 0, { pressFor: "sub" }), atMs: 3_100 },
        { clip: sound("ding", 0, { pressFor: "sub", bellPress: true }), atMs: 4_200 },
      ],
    })
    expect(at(laid)).toEqual({ sub: 2_000, click: 3_100, ding: 4_200 })
    expect(laid.tracks).toHaveLength(MAX_TIMELINE_TRACKS)
    expect(editorReducer(laid, { type: "UNDO" }).tracks).toEqual(full.tracks)
  })

  it("move once when picked with the button", () => {
    const together = editorReducer(walk(), { type: "MOVE_CLIPS", clipIds: ["sub", "click", "ding"], deltaMs: 1_000, deltaLanes: 0 })
    expect(at(together)).toMatchObject({ sub: 6_000, click: 7_100, ding: 8_200 })
    const some = editorReducer(walk(), { type: "MOVE_CLIPS", clipIds: ["sub", "talk"], deltaMs: 1_000, deltaLanes: 0 })
    expect(at(some)).toMatchObject({ sub: 6_000, click: 7_100, ding: 8_200, talk: 1_000 })
  })

  it("slide past a clip in the way on their lane", () => {
    const after = move(walk({ clickLane: [sound("other", 21_000, { durationMs: 1_000 })] }), 20_000)
    expect(at(after)).toMatchObject({ sub: 20_000, click: 20_600, other: 21_000, ding: 22_200 })
  })

  it("don't block each other on one lane", () => {
    const state = walk({ click: { durationMs: 1_000 } })
    const oneLane = {
      ...state,
      tracks: state.tracks
        .filter((track) => track.id !== "ding-lane")
        .map((track) => (track.id === "click-lane" ? { ...track, clips: [...track.clips, sound("ding", 7_200, { pressFor: "sub", bellPress: true })] } : track)),
    }
    expect(at(move(oneLane, 5_900))).toMatchObject({ sub: 5_900, click: 7_000, ding: 8_100 })
  })

  it("go with the button when it is deleted, and so do the lanes they leave empty", () => {
    const gone = editorReducer(walk({ clickLane: [sound("other", 30_000)] }), { type: "DELETE_CLIPS", clipIds: ["sub"] })
    expect(gone.tracks.map((track) => [track.id, track.clips.map((clip) => clip.id)])).toEqual([
      ["stickers", []],
      ["click-lane", ["other"]],
      ["footage", ["talk"]],
    ])
    expect(at(editorReducer(gone, { type: "UNDO" }))).toMatchObject({ sub: 5_000, click: 6_100, ding: 7_200 })
    // Deleting a sound alone leaves the button and the other sound.
    expect(at(editorReducer(walk(), { type: "DELETE_CLIP", clipId: "click" }))).toEqual({ sub: 5_000, ding: 7_200, talk: 0 })
  })
})

describe("ads on the timeline", () => {
  const MIN = 60_000
  let count = 0
  const newId = () => `ad-id-${++count}`

  function talk(durationMs: number): EditorClip {
    return {
      id: "talk",
      kind: "video",
      name: "Talk",
      mediaId: "talk",
      startMs: 0,
      durationMs,
      trimStartMs: 0,
      sourceDurationMs: 20 * MIN,
    }
  }

  function withAds(mode: "pause" | "over") {
    const base = createInitialEditorState({
      aspect: "9:16",
      tracks: [{ id: "footage", muted: false, clips: [talk(12 * MIN)] }],
    })
    const tracks = placeAds(
      base.tracks,
      clipAdTemplate({
        shelfId: "shelf-1",
        name: "Sponsor",
        mediaId: "sponsor",
        url: "https://example.com/sponsor.mp4",
        fileType: "video",
        durationMs: 30_000,
        mode,
      }),
      3,
      newId
    )
    if (!Array.isArray(tracks)) throw new Error(tracks.refusal)
    return editorReducer(base, { type: "EDIT_ADS", tracks })
  }

  const starts = (tracks: EditorTrack[]) =>
    tracks.flatMap((track) => track.clips.filter((clip) => clip.ad).map((clip) => clip.startMs))

  it("places ads as one undo step", () => {
    const state = withAds("over")
    expect(starts(state.tracks)).toEqual([3 * MIN, 6 * MIN, 9 * MIN])
    expect(starts(editorReducer(state, { type: "UNDO" }).tracks)).toEqual([])
  })

  it("spreads the placed ads again when the video gets shorter, in the same undo step", () => {
    const state = withAds("over")
    const cut = editorReducer(state, {
      type: "UPDATE_CLIP",
      clipId: "talk",
      patch: { durationMs: 11 * MIN },
    })
    expect(starts(cut.tracks)).toEqual([165_000, 330_000, 495_000])
    expect(starts(editorReducer(cut, { type: "UNDO" }).tracks)).toEqual([3 * MIN, 6 * MIN, 9 * MIN])
  })

  it("leaves locked ads where they were after a cut elsewhere, and will not drag them", () => {
    const state = withAds("over")
    const adsLane = state.tracks[0]
    const locked = editorReducer(state, { type: "TOGGLE_TRACK_LOCK", trackId: adsLane.id })
    const cut = editorReducer(locked, {
      type: "UPDATE_CLIP",
      clipId: "talk",
      patch: { durationMs: 11 * MIN },
    })
    expect(starts(cut.tracks)).toEqual([3 * MIN, 6 * MIN, 9 * MIN])
    const dragged = editorReducer(cut, {
      type: "MOVE_CLIP",
      clipId: adsLane.clips[0].id,
      toTrackId: adsLane.id,
      startMs: 2 * MIN,
    })
    expect(dragged).toBe(cut)
  })

  it("closes a pause ad's gap when the ad is deleted", () => {
    const state = withAds("pause")
    const first = state.tracks[0].clips[0]
    const deleted = editorReducer(state, { type: "DELETE_CLIP", clipId: first.id })
    expect(starts(deleted.tracks)).toHaveLength(2)
    // The video is 30 seconds shorter. The other two placed ads stay where
    // they were: the video without its placed ads is the same length.
    const footageEnd = Math.max(
      ...deleted.tracks.filter((track) => !track.ads).flatMap((track) =>
        track.clips.map((clip) => clip.startMs + clip.durationMs)
      )
    )
    expect(footageEnd).toBe(13 * MIN)
  })

  it("keeps other clips off the Ads lane and the Ads lane on top", () => {
    const state = withAds("over")
    const adsLane = state.tracks[0]
    const dropped = editorReducer(state, {
      type: "ADD_CLIP",
      clip: { ...talk(5_000), id: "drop" },
      atMs: 0,
      trackId: adsLane.id,
    })
    expect(dropped.tracks.find((track) => track.ads)?.clips.some((clip) => clip.id === "drop")).toBe(false)
    const captioned = editorReducer(dropped, {
      type: "INSERT_CAPTIONS",
      captions: [caption("words", 0)],
    })
    expect(captioned.tracks[0].ads).toBe(true)
  })
})

describe("pasting onto the Ads lane", () => {
  it("lands on the first lane under it instead", () => {
    const base = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        { id: "ads", muted: false, ads: true, clips: [] },
        { id: "footage", muted: false, clips: [] },
      ],
    })
    const pasted = editorReducer(base, {
      type: "PASTE_CLIPS",
      clips: [{ clip: caption("copy", 0), lane: 0 }],
      atMs: 0,
      trackId: "ads",
    })
    expect(pasted.tracks[0].clips).toHaveLength(0)
    expect(pasted.tracks[1].clips.map((clip) => clip.id)).toEqual(["copy"])
  })
})

describe("dragging and trimming a pause ad", () => {
  const MIN = 60_000
  let count = 0
  const newId = () => `drag-id-${++count}`

  function withOnePauseAd() {
    const base = createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          id: "footage",
          muted: false,
          clips: [
            {
              id: "talk",
              kind: "video",
              name: "Talk",
              mediaId: "talk",
              startMs: 0,
              durationMs: 12 * MIN,
              trimStartMs: 0,
              sourceDurationMs: 12 * MIN,
            },
          ],
        },
      ],
    })
    const laid = layAd(
      base.tracks,
      clipAdTemplate({
        shelfId: "shelf-1",
        name: "Sponsor",
        mediaId: "sponsor",
        url: "https://example.com/sponsor.mp4",
        fileType: "video",
        durationMs: 30_000,
      }),
      6 * MIN,
      newId
    )
    if ("refusal" in laid) throw new Error(laid.refusal)
    return { state: editorReducer(base, { type: "EDIT_ADS", tracks: laid.tracks }), adId: laid.clipId }
  }

  const adOf = (tracks: EditorTrack[]) => tracks[0].clips[0]

  it("stays at its cut when dropped 2 seconds to the right, inside its own gap", () => {
    const { state, adId } = withOnePauseAd()
    const moved = editorReducer(state, {
      type: "MOVE_CLIP",
      clipId: adId,
      toTrackId: state.tracks[0].id,
      startMs: 6 * MIN + 2_000,
    })
    expect(adOf(moved.tracks).startMs).toBe(6 * MIN)
  })

  it("lands where the video was when dropped past its end", () => {
    const { state, adId } = withOnePauseAd()
    const moved = editorReducer(state, {
      type: "MOVE_CLIP",
      clipId: adId,
      toTrackId: state.tracks[0].id,
      startMs: 8 * MIN,
    })
    // 8:00 on the timeline was 7:30 of the video, before the ad's 30 seconds.
    expect(adOf(moved.tracks).startMs).toBe(7.5 * MIN)
  })

  it("keeps its place and shrinks its gap when its left edge is trimmed", () => {
    const { state, adId } = withOnePauseAd()
    const trimmed = editorReducer(state, {
      type: "UPDATE_CLIP",
      clipId: adId,
      patch: { startMs: 6 * MIN + 10_000, durationMs: 20_000, trimStartMs: 10_000 },
    })
    expect(adOf(trimmed.tracks)).toMatchObject({ startMs: 6 * MIN, durationMs: 20_000, trimStartMs: 10_000 })
    const footageEnd = Math.max(
      ...trimmed.tracks[1].clips.map((clip) => clip.startMs + clip.durationMs)
    )
    expect(footageEnd).toBe(12 * MIN + 20_000)
  })
})

describe("splitting a clip at its scene changes", () => {
  const take = createInitialEditorState({
    aspect: "16:9",
    tracks: [
      {
        id: "footage",
        muted: false,
        clips: [
          {
            id: "take",
            kind: "video",
            name: "Shots",
            mediaId: "media-1",
            startMs: 1_000,
            durationMs: 10_000,
            trimStartMs: 5_000,
            fadeInMs: 500,
            fadeOutMs: 500,
          },
        ],
      },
    ],
  })

  it("cuts at every point as one step, and one Undo puts the clip back whole", () => {
    const split = editorReducer(take, { type: "SPLIT_CLIP_AT_MANY", clipId: "take", atMs: [3_000, 8_000, 5_000] })
    const clips = split.tracks[0].clips
    expect(clips.map((clip) => [clip.startMs, clip.durationMs, clip.trimStartMs])).toEqual([
      [1_000, 2_000, 5_000],
      [3_000, 2_000, 7_000],
      [5_000, 3_000, 9_000],
      [8_000, 3_000, 12_000],
    ])
    // The first piece keeps the clip's id and the fade in; the last the fade out.
    expect(clips[0]).toMatchObject({ id: "take", fadeInMs: 500, fadeOutMs: undefined })
    expect(clips[3].fadeOutMs).toBe(500)
    expect(new Set(clips.map((clip) => clip.id)).size).toBe(4)
    expect(editorReducer(split, { type: "UNDO" }).tracks).toEqual(take.tracks)
  })

  it("leaves out a point too near an edge, and changes nothing when every point is", () => {
    const split = editorReducer(take, { type: "SPLIT_CLIP_AT_MANY", clipId: "take", atMs: [1_010, 6_000] })
    expect(split.tracks[0].clips).toHaveLength(2)
    const none = editorReducer(take, { type: "SPLIT_CLIP_AT_MANY", clipId: "take", atMs: [1_010] })
    expect(none).toBe(take)
  })
})
