import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, findClip, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { checkOpening, moveHint } from "@/lib/video/opening-check"
import { newBellSoundClip } from "@/lib/video/social-stickers"
import { DEFAULT_SUBTITLE_CHECK, readSubtitleCheck, subtitleProblems } from "@/lib/video/subtitle-check"
import type { Subtitle } from "@/lib/video/subtitles"
import { newTurnOnCcClip } from "@/lib/video/turn-on-cc"

const line = (id: string, startMs: number, endMs: number): Subtitle => ({ id, startMs, endMs, text: id })
const clip = (id: string, kind: EditorClip["kind"], startMs: number, durationMs: number, extra: Partial<EditorClip> = {}): EditorClip => ({
  id,
  kind,
  name: id,
  startMs,
  durationMs,
  trimStartMs: 0,
  ...extra,
})

/** A minute's walk, the text from 0:01.5 to 0:06.5, and the Subscribe button for 4.5 seconds from `stickerMs`. */
function walk(stickerMs?: number, videoMs = 60_000): EditorTrack[] {
  return [
    ...(stickerMs === undefined
      ? []
      : [{ id: "sticker", muted: false, clips: [clip("subscribe", "shape", stickerMs, 4_500, { shape: "subscribe", socialPlatform: "youtube" })] }]),
    { id: "words", muted: false, clips: [{ ...newTurnOnCcClip("cc"), startMs: 1_500 }] },
    { id: "footage", muted: false, clips: [clip("walk", "video", 0, videoMs, { mediaId: "m", sourceDurationMs: videoMs })] },
  ]
}
const check = (tracks: EditorTrack[], subtitles: Subtitle[], wait = 2, aspect: "16:9" | "9:16" = "16:9") =>
  checkOpening({ tracks, aspect, subtitles }, wait)

describe("the opening: subtitles", () => {
  it("flags a first subtitle 1 second after the text is gone, and not one 2 seconds after", () => {
    expect(check(walk(), [line("a", 7_500, 9_000)]).earlyIds).toEqual(["a"])
    expect(check(walk(), [line("a", 8_500, 10_000)]).earlyIds).toEqual([])
  })

  it("counts from whichever is gone last, the text or the button", () => {
    // The button from 0:03.5 is gone at 0:08, so a subtitle waits until 0:10.
    expect(check(walk(3_500), [line("a", 8_500, 10_000)]).move?.toMs).toBe(10_000)
    expect(check(walk(3_500), [line("a", 10_000, 12_000)]).earlyIds).toEqual([])
  })

  it("moves only what has to, keeps every length, and stops at the first that fits", () => {
    const lines = [line("a", 7_000, 9_000), line("b", 9_000, 10_000), line("c", 11_000, 12_000), line("d", 20_000, 21_000)]
    const { move, earlyIds } = check(walk(), lines)
    expect(earlyIds).toEqual(["a"])
    expect(move?.subtitles.map((one) => [one.id, one.startMs, one.endMs])).toEqual([
      ["a", 8_500, 10_500],
      ["b", 10_500, 11_500],
      ["c", 11_500, 12_500],
      ["d", 20_000, 21_000],
    ])
    expect(moveHint(move!, "this")).toBe("Moves this to 0:08.5, and 2 after it.")
    expect(check(walk(), move!.subtitles).earlyIds).toEqual([])
  })

  it("leaves a subtitle that ends before the text comes in alone, and follows the text wherever a preview moved it", () => {
    expect(check(walk(), [line("a", 0, 1_400)]).earlyIds).toEqual([])
    const later = walk().map((track) => ({ ...track, clips: track.clips.map((one) => (one.id === "cc" ? { ...one, startMs: 10_500 } : one)) }))
    expect(check(later, [line("intro", 2_000, 4_000), line("a", 16_000, 17_000)]).earlyIds).toEqual(["a"])
    expect(check(later, [line("a", 16_000, 17_000)]).move?.toMs).toBe(17_500)
  })

  it("moves nothing when the video ends first", () => {
    const found = check(walk(undefined, 10_000), [line("a", 7_000, 9_000)])
    expect(found.earlyIds).toEqual(["a"])
    expect(found.move).toBeNull()
  })

  it("is off without the text, on a tall video, and at 0 seconds", () => {
    const early = [line("a", 2_000, 4_000)]
    expect(check(walk(1_500).filter((track) => track.id !== "words"), early)).toMatchObject({ earlyIds: [], sticker: null })
    expect(check(walk(1_500), early, 2, "9:16")).toMatchObject({ earlyIds: [], sticker: null })
    expect(check(walk(1_500), early, 0)).toMatchObject({ earlyIds: [], sticker: null })
  })

  it("counts in Needs fixing, and an older saved check starts on 2 seconds", () => {
    expect(subtitleProblems([line("a", 0, 1_000)], DEFAULT_SUBTITLE_CHECK, { words: [], anyYear: false }, ["a"]).get("a")).toEqual([
      "Too soon after the opening",
    ])
    expect(readSubtitleCheck({ charsPerLine: 40, linesPerSubtitle: 2, charsPerSecond: 18 }).secondsAfterOpening).toBe(2)
  })
})

describe("the opening: the Subscribe button", () => {
  it("says how soon it comes in, and leaves one 2 seconds after the text", () => {
    expect(check(walk(2_500), []).sticker).toMatchObject({
      words: "The Subscribe button comes in 1 second after the Turn on CC text. It should wait 2 seconds.",
      move: { trackId: "sticker", toMs: 3_500 },
    })
    expect(check(walk(1_500), []).sticker?.words).toContain("comes in at the same time as the Turn on CC text")
    expect(check(walk(500), []).sticker?.words).toContain("comes in before the Turn on CC text")
    expect(check(walk(3_500), []).sticker).toBeNull()
  })

  it("leaves a button later in the video alone", () => {
    const found = check(walk(30_000), [line("a", 8_500, 10_000)])
    expect(found.sticker).toBeNull()
    expect(found.earlyIds).toEqual([])
  })

  it("goes to a track over it when something is in its way, and says there is no room otherwise", () => {
    const busy = walk(1_500)
    busy[0].clips.push(clip("late", "text", 6_200, 2_000, { text: "Hi" }))
    expect(check(busy, []).sticker?.move).toBeNull()
    const withRoom = [{ id: "top", muted: false, clips: [] }, ...busy]
    expect(check(withRoom, []).sticker?.move).toEqual({ trackId: "top", toMs: 3_500 })
  })

  it("moves as one Undo step with its click and its ding, each as far from it as before", () => {
    const click = clip("click", "audio", 1_500 + 1_100, 200, { stockSound: "click", pressFor: "subscribe" })
    const bell = { ...newBellSoundClip("bell", "subscribe"), startMs: 1_500 + 2_200 }
    const tracks = [...walk(1_500), { id: "click", muted: false, clips: [click] }, { id: "bell", muted: false, clips: [bell] }]
    const state = createInitialEditorState({ aspect: "16:9", tracks })
    const { sticker } = check(state.tracks, [])
    const moved = editorReducer(state, {
      type: "MOVE_CLIP",
      clipId: sticker!.clipId,
      toTrackId: sticker!.move!.trackId,
      startMs: sticker!.move!.toMs,
    })
    expect(["subscribe", "click", "bell"].map((id) => findClip(moved.tracks, id)!.clip.startMs)).toEqual([3_500, 4_600, 5_700])
    // The button now ends later, so a subtitle that was fine is too soon.
    expect(check(state.tracks, [line("a", 8_500, 9_500)]).earlyIds).toEqual([])
    expect(check(moved.tracks, [line("a", 8_500, 9_500)]).earlyIds).toEqual(["a"])
    expect(editorReducer(moved, { type: "UNDO" }).tracks).toEqual(state.tracks)
  })
})
