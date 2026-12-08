import { describe, expect, it } from "vitest"

import {
  addToPreview,
  applyRecipe,
  beatLength,
  INSIDE_PREVIEW_MESSAGE,
  matchesRecipe,
  moveInPreview,
  NO_VIDEO_MESSAGE,
  previewOf,
  previewWarnings,
  removeFromPreview,
  replaceInPreview,
  walkTimeOf,
  type Laid,
} from "./clip-preview"
import { DEFAULT_CLIP_PREVIEW_RECIPE, readClipPreviewRecipe, type ClipPreviewRecipe } from "./clip-preview-recipe"
import { requireCanonicalTimeline, type ProjectTimeline } from "./timeline-schema"

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

const video = (id: string, startMs: number, durationMs: number, extra: Partial<Clip> = {}): Clip => ({
  id,
  kind: "video",
  name: id,
  mediaId: `file-${id}`,
  url: `https://files.test/${id}.mp4`,
  startMs,
  durationMs,
  trimStartMs: 0,
  sourceDurationMs: 600_000,
  ...extra,
})
const lane = (id: string, clips: Clip[], extra: Partial<Track> = {}): Track => ({ id, muted: false, clips, ...extra })

/** A walk of two camera files on one lane under an empty words lane. */
function walk(): Track[] {
  return [
    lane("words", []),
    lane("walk", [video("a", 0, 60_000), video("b", 60_000, 60_000, { trimStartMs: 5_000 })]),
  ]
}

const plain: ClipPreviewRecipe = { ...DEFAULT_CLIP_PREVIEW_RECIPE, text: false, fadeInMs: 0 }

let next = 0
const makeId = () => `id-${(next += 1)}`

function laid(result: Laid) {
  if ("refusal" in result) throw new Error(result.refusal)
  return result.tracks
}
const clipsOf = (tracks: Track[]) => tracks.flatMap((track) => track.clips)
const find = (tracks: Track[], id: string) => clipsOf(tracks).find((clip) => clip.id === id)!

describe("Add to preview", () => {
  it("puts the seconds from the playhead at 0:00 and moves the whole video later", () => {
    const tracks = laid(addToPreview(walk(), { atMs: 20_000, durationMs: 3_000 }, plain, makeId))
    const preview = previewOf(tracks)
    expect(preview.endMs).toBe(3_000)
    expect(preview.pieces[0].clip).toMatchObject({ startMs: 0, durationMs: 3_000, trimStartMs: 20_000, mediaId: "file-a", preview: "clip" })
    expect(preview.lane).toBe(1)
    expect(find(tracks, "a").startMs).toBe(3_000)
    expect(find(tracks, "b").startMs).toBe(63_000)
  })

  it("adds each new clip after the ones already there, in the order picked", () => {
    let tracks = laid(addToPreview(walk(), { atMs: 20_000, durationMs: 3_000 }, plain, makeId))
    // The same moment of the walk is now 3 seconds later; the next pick is from file b.
    tracks = laid(addToPreview(tracks, { atMs: 80_000, durationMs: 2_000 }, plain, makeId))
    const { pieces, endMs } = previewOf(tracks)
    expect(pieces.map((part) => [part.clip.startMs, part.clip.mediaId, part.clip.trimStartMs])).toEqual([
      [0, "file-a", 20_000],
      [3_000, "file-b", 5_000 + 77_000 - 60_000],
    ])
    expect(endMs).toBe(5_000)
    expect(find(tracks, "a").startMs).toBe(5_000)
  })

  it("takes the footage at a speeded-up clip's own time", () => {
    const tracks = [lane("walk", [video("fast", 0, 10_000, { speed: 2, trimStartMs: 1_000 })])]
    const added = laid(addToPreview(tracks, { atMs: 4_000, durationMs: 1_000 }, plain, makeId))
    expect(previewOf(added).pieces[0].clip.trimStartMs).toBe(9_000)
  })

  it("refuses inside the preview, off any video, and with too little footage left", () => {
    const tracks = laid(addToPreview(walk(), { atMs: 20_000, durationMs: 3_000 }, plain, makeId))
    expect(addToPreview(tracks, { atMs: 1_000, durationMs: 3_000 }, plain, makeId)).toEqual({ refusal: INSIDE_PREVIEW_MESSAGE })
    expect(addToPreview(tracks, { atMs: 200_000, durationMs: 3_000 }, plain, makeId)).toEqual({ refusal: NO_VIDEO_MESSAGE })
    expect(addToPreview(tracks, { atMs: 61_500, durationMs: 3_000 }, plain, makeId)).toEqual({
      refusal: "Only 1.5 seconds are left in this clip. Move the playhead back or ask for fewer seconds.",
    })
    expect(addToPreview(tracks, { atMs: 62_990, durationMs: 3_000 }, plain, makeId)).toEqual({
      refusal: "The playhead is at the very end of this clip. Move it back a little or into the next clip.",
    })
  })

  it("never takes footage from a sound, a picture or an ad", () => {
    const tracks = [lane("music", [{ ...video("song", 0, 10_000), kind: "audio" }])]
    expect(addToPreview(tracks, { atMs: 1_000, durationMs: 1_000 }, plain, makeId)).toEqual({ refusal: NO_VIDEO_MESSAGE })
  })

  it("saves: the marks pass the timeline's own check", () => {
    const tracks = laid(addToPreview(walk(), { atMs: 20_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(() => requireCanonicalTimeline({ aspect: "16:9", tracks })).not.toThrow()
  })
})

describe("the parts kept in step", () => {
  function three(recipe: ClipPreviewRecipe = DEFAULT_CLIP_PREVIEW_RECIPE) {
    let tracks = walk()
    for (const atMs of [10_000, 30_000, 100_000]) {
      const at = atMs + previewOf(tracks).endMs
      tracks = laid(addToPreview(tracks, { atMs: at, durationMs: 3_000 }, recipe, makeId))
    }
    return tracks
  }

  it("crossfades into every clip but the first", () => {
    const { pieces } = previewOf(three())
    expect(pieces.map((part) => part.clip.transition)).toEqual([
      undefined,
      { kind: "crossfade", durationMs: 300 },
      { kind: "crossfade", durationMs: 300 },
    ])
  })

  it("lays the words over the whole preview on the lane above, in Tyler's look", () => {
    const tracks = three()
    const text = previewOf(tracks).text!
    expect(text.lane).toBe(0)
    expect(text.clip).toMatchObject({
      kind: "text",
      text: "In this video...",
      startMs: 0,
      durationMs: 9_000,
      fontId: "inter",
      fontSize: 56,
      color: "#ffffff",
      x: 0.17,
      y: 0.9,
      preview: "text",
    })
    expect(text.clip.highlightColor).toBeUndefined()

    // Typed over on the timeline, the words stay theirs; the recipe's switch turned off takes them away.
    const typed = tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => (clip.id === text.clip.id ? { ...clip, text: "Coming up" } : clip)),
    }))
    expect(previewOf(applyRecipe(typed, DEFAULT_CLIP_PREVIEW_RECIPE, makeId)).text!.clip.text).toBe("Coming up")
    expect(previewOf(applyRecipe(typed, { ...DEFAULT_CLIP_PREVIEW_RECIPE, text: false }, makeId)).text).toBeNull()
  })

  it("adds a lane on top for the words when the video is on the top lane, and takes it away with the last clip", () => {
    const added = laid(addToPreview(walk().slice(1), { atMs: 10_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(added).toHaveLength(2)
    expect(previewOf(added).text!.lane).toBe(0)
    expect(previewOf(added).lane).toBe(1)
    const cleared = laid(removeFromPreview(added, previewOf(added).pieces[0].clip.id, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(cleared.map((track) => track.id)).toEqual(["walk"])
  })

  it("keeps the words under the Ads lane", () => {
    const tracks = [lane("ads", [], { ads: true }), ...walk().slice(1)]
    const added = laid(addToPreview(tracks, { atMs: 10_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(added.map((track) => track.id)[0]).toBe("ads")
    expect(previewOf(added).text!.lane).toBe(1)
  })

  it("fades the video in after the preview, moves the fade along, and never touches one set by hand", () => {
    let tracks = laid(addToPreview(walk(), { atMs: 10_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(find(tracks, "a")).toMatchObject({ pictureFadeInMs: 1_500, fadeInMs: 1_500, previewFadeIn: true })
    // Take the only preview clip out: the fade it put in goes with it.
    tracks = laid(removeFromPreview(tracks, previewOf(tracks).pieces[0].clip.id, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(find(tracks, "a")).toMatchObject({ startMs: 0, pictureFadeInMs: undefined, fadeInMs: undefined, previewFadeIn: undefined })
    expect(previewOf(tracks).text).toBeNull()
    // The words lane was there before the tool ran, so it stays.
    expect(tracks.map((track) => track.id)).toEqual(["words", "walk"])

    const handSet = walk()
    handSet[1].clips[0] = { ...handSet[1].clips[0], pictureFadeInMs: 800 }
    const kept = laid(addToPreview(handSet, { atMs: 10_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(find(kept, "a").pictureFadeInMs).toBe(800)
    expect(find(kept, "a").previewFadeIn).toBeUndefined()
  })

  it("plays each clip's own sound with a short fade, or none, or music under it", () => {
    const own = previewOf(three()).pieces[0].clip
    expect(own).toMatchObject({ muted: undefined, fadeInMs: 200, fadeOutMs: 200 })
    const quiet = previewOf(three({ ...DEFAULT_CLIP_PREVIEW_RECIPE, sound: "none" })).pieces[0].clip
    expect(quiet).toMatchObject({ muted: true, fadeInMs: undefined })

    const music = { ...video("song", 0, 120_000, { trimStartMs: 4_000 }), kind: "audio" as const }
    let tracks = [...walk(), lane("music", [music])]
    const recipe = { ...DEFAULT_CLIP_PREVIEW_RECIPE, sound: "music" as const }
    tracks = laid(addToPreview(tracks, { atMs: 10_000, durationMs: 3_000 }, recipe, makeId))
    tracks = laid(addToPreview(tracks, { atMs: 40_000, durationMs: 3_000 }, recipe, makeId))
    const preview = previewOf(tracks)
    expect(preview.pieces.every((part) => part.clip.muted)).toBe(true)
    expect(preview.music!.clip).toMatchObject({ startMs: 0, durationMs: 6_000, trimStartMs: 4_000, fadeOutMs: 300, preview: "music" })
    expect(preview.music!.lane).toBe(tracks.length - 1)
    // The video's own music moved later with everything else.
    expect(find(tracks, "song").startMs).toBe(6_000)
  })

  it("falls back to the clips' own sound when the recipe asks for music and there is none", () => {
    const tracks = laid(addToPreview(walk(), { atMs: 10_000, durationMs: 3_000 }, { ...plain, sound: "music" }, makeId))
    expect(previewOf(tracks).pieces[0].clip.muted).toBeUndefined()
    expect(previewOf(tracks).music).toBeNull()
  })

  it("gives each clip a slow zoom when the recipe asks, and Apply takes it off again", () => {
    const zoomed = three({ ...DEFAULT_CLIP_PREVIEW_RECIPE, zoom: true })
    const first = previewOf(zoomed).pieces[0].clip
    expect(first.punchIns).toEqual([{ sourceStartMs: 10_000, sourceEndMs: 13_000, scale: 1.1, ease: "slow" }])
    const plainAgain = applyRecipe(zoomed, DEFAULT_CLIP_PREVIEW_RECIPE, makeId)
    expect(previewOf(plainAgain).pieces.every((part) => part.clip.punchIns === undefined)).toBe(true)
  })

  it("knows when the preview was laid with another recipe", () => {
    const tracks = three()
    expect(matchesRecipe(tracks, DEFAULT_CLIP_PREVIEW_RECIPE, makeId)).toBe(true)
    expect(matchesRecipe(tracks, { ...DEFAULT_CLIP_PREVIEW_RECIPE, crossfadeMs: 500 }, makeId)).toBe(false)
    expect(previewOf(applyRecipe(tracks, { ...DEFAULT_CLIP_PREVIEW_RECIPE, crossfadeMs: 0 }, makeId)).pieces[1].clip.transition).toBeUndefined()
  })
})

describe("the preview's list", () => {
  function picked() {
    let tracks = walk()
    for (const [atMs, durationMs] of [
      [10_000, 3_000],
      [20_000, 2_000],
      [30_000, 1_000],
    ]) {
      tracks = laid(addToPreview(tracks, { atMs: atMs + previewOf(tracks).endMs, durationMs }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    }
    return tracks
  }

  it("reorders without moving anything else, the crossfades following", () => {
    const tracks = picked()
    const [one, two, three] = previewOf(tracks).pieces.map((part) => part.clip.id)
    const moved = laid(moveInPreview(tracks, three, 0, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    const pieces = previewOf(moved).pieces
    expect(pieces.map((part) => part.clip.id)).toEqual([three, one, two])
    expect(pieces.map((part) => part.clip.startMs)).toEqual([0, 1_000, 4_000])
    expect(pieces[0].clip.transition).toBeUndefined()
    expect(pieces[1].clip.transition).toEqual({ kind: "crossfade", durationMs: 300 })
    expect(find(moved, "a").startMs).toBe(6_000)
  })

  it("closes the gap when a clip is taken out, the words shrinking with it", () => {
    const tracks = picked()
    const middle = previewOf(tracks).pieces[1].clip.id
    const after = laid(removeFromPreview(tracks, middle, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    const preview = previewOf(after)
    expect(preview.pieces.map((part) => [part.clip.startMs, part.clip.durationMs])).toEqual([
      [0, 3_000],
      [3_000, 1_000],
    ])
    expect(preview.text!.clip.durationMs).toBe(4_000)
    expect(find(after, "a").startMs).toBe(4_000)
  })

  it("replaces one clip's footage at its place and length, nothing else moving", () => {
    const tracks = picked()
    const second = previewOf(tracks).pieces[1].clip
    const replaced = laid(replaceInPreview(tracks, second.id, 6_000 + 50_000, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    const now = previewOf(replaced).pieces[1].clip
    expect(now).toMatchObject({ startMs: 3_000, durationMs: 2_000, trimStartMs: 50_000, transition: { kind: "crossfade", durationMs: 300 } })
    expect(now.id).not.toBe(second.id)
    expect(find(replaced, "a").startMs).toBe(6_000)
  })

  it("says where each clip came from in the video", () => {
    const tracks = picked()
    expect(walkTimeOf(tracks, previewOf(tracks).pieces[0].clip)).toBe(6_000 + 10_000)
  })

  it("leaves a clip dragged away by hand marked but out of place", () => {
    const tracks = picked()
    const first = previewOf(tracks).pieces[0].clip.id
    const dragged = tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) => (clip.id === first ? { ...clip, startMs: 200_000 } : clip)),
    }))
    const preview = previewOf(dragged)
    expect(preview.pieces).toHaveLength(0)
    expect(preview.stray.map((part) => part.clip.id)).toContain(first)
  })
})

describe("warnings", () => {
  it("flags a crossfade with no footage before it and a clip under a second, never neighbours from one camera file", () => {
    let tracks = walk()
    for (const [atMs, durationMs] of [
      [10_000, 3_000],
      [30_000, 3_000],
      [60_100, 800],
    ]) {
      tracks = laid(addToPreview(tracks, { atMs: atMs + previewOf(tracks).endMs, durationMs }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    }
    expect(previewWarnings(tracks).map((warning) => warning.text)).toEqual([
      "Clip 3 is shorter than 1 second.",
    ])
    const onlyA = laid(addToPreview(walk(), { atMs: 10_000, durationMs: 3_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(previewWarnings(onlyA)).toEqual([])
    const early = [lane("walk", [video("x", 0, 10_000), video("y", 10_000, 10_000)])]
    let fromStart = laid(addToPreview(early, { atMs: 1_000, durationMs: 2_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    fromStart = laid(addToPreview(fromStart, { atMs: 2_000 + 10_100, durationMs: 2_000 }, DEFAULT_CLIP_PREVIEW_RECIPE, makeId))
    expect(previewWarnings(fromStart).map((warning) => warning.text)).toContain(
      "Clip 2 starts too near the start of its file for the crossfade."
    )
  })
})

describe("cuts on the beat", () => {
  it("ends a clip on the beat nearest the seconds asked, never under a second or past the footage", () => {
    const music = { ...video("song", 0, 120_000), kind: "audio" as const }
    const tracks = [...walk(), lane("music", [music])]
    const beats = new Map([["file-song", [500, 1_200, 2_600, 3_400, 9_000]]])
    expect(beatLength(tracks, { seconds: 3, leftMs: 10_000, beats })).toBe(2_600)
    expect(beatLength(tracks, { seconds: 3, leftMs: 2_000, beats })).toBe(1_200)
    expect(beatLength(tracks, { seconds: 3, leftMs: 10_000, beats: new Map() })).toBe(3_000)
  })
})

describe("the recipe", () => {
  it("reads a saved recipe, each bad part falling back to the starting one", () => {
    expect(readClipPreviewRecipe(null)).toEqual(DEFAULT_CLIP_PREVIEW_RECIPE)
    expect(readClipPreviewRecipe({ seconds: 2.5, crossfadeMs: 50, sound: "loud", words: "Coming up" })).toEqual({
      ...DEFAULT_CLIP_PREVIEW_RECIPE,
      seconds: 2.5,
      words: "Coming up",
    })
  })
})
