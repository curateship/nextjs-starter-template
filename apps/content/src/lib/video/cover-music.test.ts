import { describe, expect, it } from "vitest"

import { createInitialEditorState, editorReducer, type EditorClip, type EditorState } from "@/components/video-editor/editor-store"
import { findCaptionSource } from "@/lib/video/captions"
import { musicSource } from "@/lib/video/clip-preview"
import { coverChoices, coversOver, FOOTAGE_MUTED, nextCover, NOTHING_ELSE_QUIET, NOTHING_QUIET } from "@/lib/video/cover-music"
import { reviewRows, rowsToCheck } from "@/lib/video/review-list"
import type { Subtitle } from "@/lib/video/subtitles"
import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import { usedRanges } from "@/lib/video/trim-to-used"
import { DEFAULT_WALK_EDIT_SETTINGS, type WalkEditSettings } from "@/lib/video/walk-edit-settings"
import type { WalkScanMetrics } from "@/lib/video/walk-scan"

const SECONDS = 120
const settings = DEFAULT_WALK_EDIT_SETTINGS

/** Two minutes of street at -30 dB, with music, bursts and louder places where a test puts them, in seconds. */
function scan({ music = [], loud = [], level = [] }: { music?: [number, number][]; loud?: [number, number][]; level?: [number, number, number][] }): WalkScanMetrics {
  const steps = SECONDS * 2
  const flat = (value: number) => Array.from({ length: steps }, () => value)
  const tone = flat(5)
  const sound = flat(-30)
  for (const [from, to, db] of level) sound.fill(db, from * 2, to * 2)
  for (const [from, to] of music) tone.fill(95, from * 2, to * 2)
  for (const [from, to] of loud) sound.fill(-5, from * 2, to * 2)
  return { stepMs: 500, bright: flat(120), sharp: flat(200), spread: flat(50), change: flat(100), jolt: flat(5), loud: sound, tone }
}

/** A loud burst every `gap` seconds, so no quiet stretch is longer than that less the burst and a second either side. */
const bursts = (gap: number): [number, number][] => Array.from({ length: Math.floor(SECONDS / gap) }, (_, index) => [index * gap, index * gap + 1])

const walk = (extra: Partial<EditorClip> = {}): EditorClip => ({
  id: "walk",
  kind: "video",
  name: "walk",
  mediaId: "walk",
  startMs: 0,
  durationMs: SECONDS * 1000,
  trimStartMs: 0,
  sourceDurationMs: SECONDS * 1000,
  ...extra,
})
const editor = (clip = walk(), subtitles: Subtitle[] = []) =>
  createInitialEditorState({ aspect: "16:9", tracks: [{ id: "footage", muted: false, clips: [clip] }], subtitles })
const musicRow = (state: EditorState, metrics: WalkScanMetrics) =>
  reviewRows({ tracks: state.tracks, scans: new Map([["walk", metrics]]), settings, marks: [], kept: state.reviewKept }).find((row) => row.kind === "music")!

/** One press of Cover. */
function press(state: EditorState, metrics: WalkScanMetrics) {
  const { clipId, startMs, endMs } = musicRow(state, metrics)
  const found = nextCover(state.tracks, { clipId: clipId!, startMs, endMs }, metrics, settings)
  if ("refusal" in found) throw new Error(found.refusal)
  return editorReducer(state, { type: "REVIEW_COVER", clipId: clipId!, startMs, endMs, pieces: found.pieces })
}
const covers = (state: EditorState) => state.tracks.flatMap((track) => track.clips).filter((clip) => clip.cover)
const seconds = (choices: ReturnType<typeof coverChoices>) => choices.map((pieces) => pieces.map((piece) => [piece.fromMs / 1000, piece.toMs / 1000]))

describe("picking the street sound", () => {
  const music = { fromMs: 50_000, toMs: 60_000 }

  it("never covers with a gust, which is a Windy find and no longer a Loud one", () => {
    const gusty = scan({ music: [[50, 60]], loud: [[62, 75]] })
    const windy = { ...gusty, low: gusty.loud.map((level) => (level === -5 ? 95 : 20)) }
    const off = { ...settings, finders: { ...settings.finders, windy: { on: false, level: "medium" as const } } }
    for (const each of [settings, off]) {
      const choices = coverChoices(windy, each, music, 10_000).flat()
      expect(choices.length).toBeGreaterThan(0)
      expect(choices.filter((piece) => piece.fromMs < 75_000 && piece.toMs > 62_000)).toEqual([])
    }
  })

  it("takes the closest stretch first, then further away", () => {
    const choices = seconds(coverChoices(scan({ music: [[50, 60]] }), settings, music, 10_000))
    // A second either side is left out, and the finder hears a held note a little past its end.
    const gaps = choices.map(([[from, to]]) => (to <= 50 ? 50 - to : from - 60))
    expect(gaps[0]).toBeLessThanOrEqual(2)
    expect(gaps).toEqual([...gaps].sort((a, b) => a - b))
    expect(choices.length).toBeGreaterThan(5)
  })

  it("leaves out music, loud bursts and a second either side, with those finders switched off too", () => {
    const metrics = scan({ music: [[50, 60], [30, 38]], loud: [[70, 71]] })
    const off: WalkEditSettings = {
      ...settings,
      finders: { ...settings.finders, music: { ...settings.finders.music, on: false }, loud: { ...settings.finders.loud, on: false } },
    }
    const ranges = seconds(coverChoices(metrics, off, music, 8_000)).flat()
    expect(ranges.length).toBeGreaterThan(0)
    for (const [from, to] of ranges) {
      for (const [badFrom, badTo] of [[50, 60], [30, 38], [70, 71]]) expect(to <= badFrom - 1 || from >= badTo + 1).toBe(true)
    }
  })

  it("leaves out places much louder or quieter than the street by the music, and levels the rest to it", () => {
    const choices = coverChoices(scan({ music: [[50, 60]], level: [[0, 39, -50], [75, 120, -27]] }), settings, music, 10_000)
    expect(choices.every(([piece]) => piece.fromMs >= 39_000)).toBe(true)
    expect(choices.find(([piece]) => piece.fromMs >= 75_000)![0].changeDb).toBe(-3)
  })

  it("joins several when none is long enough, and has nothing when the walk has no quiet", () => {
    const [first] = coverChoices(scan({ music: [[50, 60]], loud: bursts(8) }), settings, { fromMs: 50_000, toMs: 60_000 }, 7_000)
    expect(first.length).toBeGreaterThan(1)
    // Less the fifth of a second each plays over the one before.
    expect(first.reduce((sum, piece) => sum + piece.toMs - piece.fromMs - 200, 200)).toBe(7_000)
    expect(coverChoices(scan({ music: [[50, 60]], loud: bursts(3) }), settings, { fromMs: 50_000, toMs: 60_000 }, 7_000)).toEqual([])
  })
})

describe("Cover", () => {
  const metrics = scan({ music: [[50, 60]] })

  it("silences the footage and plays street sound in its place, as one Undo step that keeps the row listed", () => {
    const before = editor()
    const row = musicRow(before, metrics)
    const state = press(before, metrics)
    const silent = state.tracks[0].clips.find((clip) => clip.volume === 0)!
    const [cover] = covers(state)
    expect(covers(state)).toHaveLength(1)
    expect(cover).toMatchObject({ kind: "audio", mediaId: "walk", startMs: silent.startMs, durationMs: silent.durationMs })
    // A fade at either end would be heard as a dip, since the footage beside it cuts straight.
    expect([cover.fadeInMs, cover.fadeOutMs]).toEqual([undefined, undefined])
    expect([silent.startMs, silent.startMs + silent.durationMs]).toEqual([row.startMs, row.endMs])
    expect(musicRow(state, metrics).covered).toBe(true)
    expect(rowsToCheck([musicRow(state, metrics)])).toEqual([])
    // The saved video may hold it.
    expect(() => requireCanonicalTimeline({ aspect: "16:9", tracks: state.tracks })).not.toThrow()

    const undone = editorReducer(state, { type: "UNDO" })
    expect(undone.tracks).toEqual(before.tracks)
  })

  it("swaps the stretch on another press, adds no second clip or track, and comes back to the first", () => {
    const first = press(editor(), metrics)
    const start = covers(first)[0].trimStartMs
    let state = press(first, metrics)
    expect(covers(state)).toHaveLength(1)
    expect(covers(state)[0].trimStartMs).not.toBe(start)
    expect(state.tracks).toHaveLength(first.tracks.length)
    let presses = 1
    while (covers(state)[0].trimStartMs !== start && presses < 50) {
      state = press(state, metrics)
      presses++
    }
    expect(covers(state)[0].trimStartMs).toBe(start)
    expect(presses).toBeGreaterThan(5)
  })

  it("leaves the cover on Keep and takes it off on Lower", () => {
    const state = press(editor(), metrics)
    const row = musicRow(state, metrics)
    const kept = editorReducer(state, { type: "REVIEW_KEEP", keys: [row.key], markIds: [] })
    expect(musicRow(kept, metrics)).toBeUndefined()
    expect(covers(kept)).toHaveLength(1)
    const lowered = editorReducer(state, { type: "REVIEW_PATCH", clipId: row.clipId!, startMs: row.startMs, endMs: row.endMs, patch: { volume: 0.25 } })
    expect(musicRow(lowered, metrics)).toMatchObject({ lowered: true, startMs: row.startMs, endMs: row.endMs })
    expect(musicRow(lowered, metrics).covered).toBeUndefined()
    expect(covers(lowered)).toHaveLength(0)
    expect(lowered.tracks).toHaveLength(1)
    expect(lowered.tracks[0].clips.map((clip) => clip.volume)).toEqual([undefined, 0.25, undefined])
  })

  it("plays at the footage's own speed and slider, and keeps the slider through a second press", () => {
    const fast = press(press(editor(walk({ durationMs: 60_000, speed: 2, volume: 0.5 })), metrics), metrics)
    const [cover] = covers(fast)
    const silent = fast.tracks[0].clips.find((clip) => clip.volume === 0)!
    expect(cover).toMatchObject({ speed: 2, volume: 0.5, startMs: silent.startMs, durationMs: silent.durationMs })
    const span = cover.durationMs * 2
    expect(cover.trimStartMs + span <= 50_000 || cover.trimStartMs >= 60_000).toBe(true)
  })

  it("lays joined stretches over each other on lanes of their own, ending with the footage", () => {
    const state = press(editor(), scan({ music: [[50, 60]], loud: bursts(8) }))
    const laid = coversOver(state.tracks, { startMs: 50_000, endMs: 60_000 })
    expect(laid.length).toBeGreaterThan(1)
    laid.slice(1).forEach((clip, index) => expect(laid[index].startMs + laid[index].durationMs - clip.startMs).toBeCloseTo(200))
    const silent = state.tracks[0].clips.find((clip) => clip.volume === 0)!
    const last = laid[laid.length - 1]
    expect(laid.map((clip) => [clip.fadeInMs, clip.fadeOutMs])).toEqual(
      laid.map((_, index) => [index > 0 ? 200 : undefined, index < laid.length - 1 ? 200 : undefined])
    )
    expect(last.startMs + last.durationMs).toBe(silent.startMs + silent.durationMs)
    expect(state.tracks).toHaveLength(3)
  })

  it("leaves the subtitles where they are, through the press and a second one", () => {
    const subtitles: Subtitle[] = [
      { id: "near", startMs: 40_000, endMs: 44_000, text: "Past the station" },
      { id: "over", startMs: 52_000, endMs: 56_000, text: "Down the hill" },
    ]
    const once = press(editor(walk(), subtitles), metrics)
    expect(once.subtitles).toEqual(subtitles)
    expect(press(once, metrics).subtitles).toEqual(subtitles)
  })

  it("is cut with the footage, and goes with it when the footage is moved or deleted", () => {
    const state = press(editor(), metrics)
    const silent = state.tracks[0].clips.find((clip) => clip.volume === 0)!
    const cut = editorReducer(state, { type: "REVIEW_CUT", stretches: [{ startMs: silent.startMs + 3_000, endMs: silent.startMs + 5_000 }] })
    const pieces = covers(cut)
    expect(pieces).toHaveLength(2)
    expect(pieces[1].trimStartMs - pieces[0].trimStartMs).toBe(5_000)
    expect(pieces[0].durationMs + pieces[1].durationMs).toBe(silent.durationMs - 2_000)

    const moved = editorReducer(state, { type: "MOVE_CLIP", clipId: silent.id, toTrackId: "footage", startMs: 0, ripple: true })
    expect(moved.tracks[0].clips.find((clip) => clip.id === silent.id)!.startMs).toBe(0)
    expect(covers(moved)[0]).toMatchObject({ startMs: 0, durationMs: silent.durationMs })

    expect(covers(editorReducer(state, { type: "DELETE_CLIP", clipId: silent.id }))).toHaveLength(0)
  })

  it("keeps the borrowed part of the file when the video is trimmed to what it uses", () => {
    // Only the music is left in the video; its cover reads a part the footage no longer shows.
    const state = press(editor(walk({ trimStartMs: 50_000, durationMs: 10_000 })), metrics)
    const [cover] = covers(state)
    const kept = usedRanges({ aspect: "16:9", tracks: state.tracks }, "walk", SECONDS * 1000)!
    expect(kept.some((range) => range.fromMs <= cover.trimStartMs && range.toMs >= cover.trimStartMs + cover.durationMs)).toBe(true)
  })

  it("is no voice to write subtitles from, and no song for the preview", () => {
    const { tracks } = press(editor(), metrics)
    expect(findCaptionSource(tracks)?.clip.kind).toBe("video")
    expect(musicSource(tracks)).toBeNull()
  })

  it("says why when there is nothing to cover with, or nothing playing", () => {
    const stretch = { clipId: "walk", startMs: 50_000, endMs: 60_000 }
    expect(nextCover(editor().tracks, stretch, scan({ music: [[50, 60]], loud: bursts(3) }), settings)).toEqual({ refusal: NOTHING_QUIET })
    expect(nextCover(editor(walk({ muted: true })).tracks, stretch, metrics, settings)).toEqual({ refusal: FOOTAGE_MUTED })
    // The street by the music runs to 75 seconds; the rest of the walk is another, far quieter place.
    const single = scan({ music: [[50, 60]], level: [[0, 45, -42], [75, 120, -42]] })
    const state = press(editor(), single)
    const row = musicRow(state, single)
    expect(nextCover(state.tracks, { clipId: row.clipId!, startMs: row.startMs, endMs: row.endMs }, single, settings)).toEqual({ refusal: NOTHING_ELSE_QUIET })
  })
})
