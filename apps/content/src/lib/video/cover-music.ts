import { clipSpeed, sourceMsAt } from "./clip-playback"
import { MIN_FADE_MS } from "./clip-fades"
import { MAX_LEVEL_RAISE_DB, MIN_LEVEL_DB } from "./clip-level"
import { patchClipStretch } from "./review-list"
import { MAX_TIMELINE_TRACKS, type ProjectTimeline } from "./timeline-schema"
import { MIN_MUSIC_SECONDS, type WalkEditSettings } from "./walk-edit-settings"
import { findStretches } from "./walk-finders"
import type { WalkScanMetrics } from "./walk-scan"

/**
 * Cover on a Music row in Trim clips (`workspace/docs/cover-music.md`): the
 * footage goes silent where the music plays, and street sound from a quiet
 * part of the same file plays there instead. Tyler, 19 Dec 2026: "Content
 * picks, I can change". One press takes the closest quiet stretch, and each
 * press after it the next one along.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** The Music row being covered: its footage clip, and where it plays on the timeline. */
export type CoveredStretch = { clipId: string; startMs: number; endMs: number }
/** A part of the file laid over the music, and how much louder or quieter it plays to match the street there. */
export type CoverPiece = { fromMs: number; toMs: number; changeDb: number }

export const NOTHING_QUIET = "No quiet stretch in this walk to cover it with."
export const NOTHING_ELSE_QUIET = "This is the only quiet stretch in this walk to cover it with."
export const FOOTAGE_MUTED = "This footage is muted, so there is no music to cover."
export const COVER_NO_ROOM = `This video already has ${MAX_TIMELINE_TRACKS} tracks, the most it can hold. Delete an empty one, then press Cover again.`

/** Kept clear either side of music, loud bursts and wind, where either may still be heard. */
const CLEAR_MS = 1_000
/** How much of the walk either side of the music says how loud the street is there. */
const STREET_MS = 10_000
/** Further from the street's own loudness than this, and the cover would be heard as another place. */
const NEAR_DB = 6
/** The shortest quiet stretch worth joining to another. */
const SHORTEST_JOIN_MS = 2_000
/**
 * How long two joined stretches play over each other, one fading out as the
 * next fades in. The cover's own two ends have no fade: the footage beside
 * them cuts straight, so fading there dropped the sound 15 dB for a tenth of a
 * second, measured in an export (19 Dec 2026).
 */
const FADE_MS = MIN_FADE_MS

type Range = { fromMs: number; toMs: number }

function middle(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** How far a stretch of the file is from the music, in milliseconds. */
function distance(range: Range, music: Range) {
  return range.toMs <= music.fromMs ? music.fromMs - range.toMs : range.fromMs - music.toMs
}

/**
 * Every way to cover `music`, a stretch of the file, with `spanMs` of its
 * quiet parts, closest first. Each is one stretch, or several joined when none
 * is long enough. Anything the Music, Loud and Windy finders see is left out, even
 * with those finders switched off in Settings.
 */
export function coverChoices(scan: WalkScanMetrics, settings: WalkEditSettings, music: Range, spanMs: number, overlapMs = FADE_MS): CoverPiece[][] {
  const { stepMs, loud } = scan
  const heard = findStretches(scan, {
    ...settings,
    musicSeconds: MIN_MUSIC_SECONDS,
    finders: { ...settings.finders, music: { ...settings.finders.music, on: true }, loud: { ...settings.finders.loud, on: true }, windy: { ...settings.finders.windy, on: true } },
  }).filter((find) => find.kind === "music" || find.kind === "loud" || find.kind === "windy")
  const unfit = [...heard, music]
  const quiet = loud.map((_, step) => !unfit.some((range) => step * stepMs < range.toMs + CLEAR_MS && (step + 1) * stepMs > range.fromMs - CLEAR_MS))

  const levels = (range: Range) => loud.slice(Math.round(range.fromMs / stepMs), Math.ceil(range.toMs / stepMs))
  const quietLevels = (range: Range) => loud.filter((_, step) => quiet[step] && step * stepMs >= range.fromMs && step * stepMs < range.toMs)
  const beside = quietLevels({ fromMs: music.fromMs - STREET_MS, toMs: music.toMs + STREET_MS })
  const street = middle(beside.length ? beside : quietLevels({ fromMs: 0, toMs: loud.length * stepMs }))

  const runs: Range[] = []
  quiet.forEach((fits, step) => {
    if (!fits) return
    const last = runs[runs.length - 1]
    if (last && last.toMs === step * stepMs) last.toMs += stepMs
    else runs.push({ fromMs: step * stepMs, toMs: (step + 1) * stepMs })
  })
  const matched = (ranges: Range[]): CoverPiece[] =>
    ranges
      .map((range) => ({ ...range, changeDb: street - middle(levels(range)) }))
      .filter((piece) => Math.abs(piece.changeDb) <= NEAR_DB)
      .sort((a, b) => distance(a, music) - distance(b, music))

  const whole = matched(
    runs.flatMap((run) => {
      const before = run.toMs <= music.fromMs
      return Array.from({ length: Math.floor((run.toMs - run.fromMs) / spanMs) }, (_, index) =>
        before
          ? { fromMs: run.toMs - (index + 1) * spanMs, toMs: run.toMs - index * spanMs }
          : { fromMs: run.fromMs + index * spanMs, toMs: run.fromMs + (index + 1) * spanMs }
      )
    })
  )
  if (whole.length) return whole.map((piece) => [piece])

  const parts = matched(runs.filter((run) => run.toMs - run.fromMs >= SHORTEST_JOIN_MS))
  return parts.map((_, first) => {
    const joined: CoverPiece[] = []
    // Each part after the first starts under the one before it, so it adds that much less. They go round again
    // when all of them together are still too short.
    for (let left = spanMs, index = first; left > 0; index++) {
      const part = parts[index % parts.length]
      const takeMs = Math.min(part.toMs - part.fromMs, left + (joined.length ? overlapMs : 0))
      left -= takeMs - (joined.length ? overlapMs : 0)
      joined.push({ ...part, toMs: part.fromMs + takeMs })
    }
    return joined
  })
}

/** The cover clips over a stretch, in time order. */
export function coversOver(tracks: Track[], stretch: { startMs: number; endMs: number }): Clip[] {
  return tracks
    .flatMap((track) => track.clips.filter((clip) => clip.cover && clip.startMs < stretch.endMs && clip.startMs + clip.durationMs > stretch.startMs))
    .sort((a, b) => a.startMs - b.startMs)
}

/** The lanes with a stretch's cover taken off, and a lane left with nothing by that. The same lanes come back when it has none. */
export function withoutCover(tracks: Track[], stretch: { startMs: number; endMs: number }): Track[] {
  const gone = new Set(coversOver(tracks, stretch))
  if (!gone.size) return tracks
  return tracks.flatMap((track) => {
    if (!track.clips.some((clip) => gone.has(clip))) return [track]
    const clips = track.clips.filter((clip) => !gone.has(clip))
    return clips.length ? [{ ...track, clips }] : []
  })
}

/** The pieces this press lays: the closest choice, or the one after the cover already there. Or why there are none. */
export function nextCover(tracks: Track[], stretch: CoveredStretch, scan: WalkScanMetrics, settings: WalkEditSettings): { pieces: CoverPiece[] } | { refusal: string } {
  const track = tracks.find((lane) => lane.clips.some((clip) => clip.id === stretch.clipId))
  const clip = track?.clips.find((each) => each.id === stretch.clipId)
  if (!track || !clip) return { refusal: NOTHING_QUIET }
  if (track.muted || clip.muted) return { refusal: FOOTAGE_MUTED }
  const music = { fromMs: sourceMsAt(clip, stretch.startMs - clip.startMs), toMs: sourceMsAt(clip, stretch.endMs - clip.startMs) }
  const speed = clipSpeed(clip)
  const choices = coverChoices(scan, settings, music, music.toMs - music.fromMs, FADE_MS * speed)
  if (!choices.length) return { refusal: NOTHING_QUIET }
  const [laid] = coversOver(tracks, stretch)
  if (!laid) return { pieces: choices[0] }
  const now = choices.findIndex(([piece]) => Math.abs(piece.fromMs - laid.trimStartMs) < scan.stepMs)
  if (now >= 0 && choices.length === 1) return { refusal: NOTHING_ELSE_QUIET }
  return { pieces: choices[(now + 1) % choices.length] }
}

/**
 * The stretch split off its footage and silenced, with the pieces over it in
 * place of any cover already there. Null when the video can hold no more
 * tracks, and the same lanes when the footage is not there.
 *
 * The cover ends exactly where its footage does, so dragging that footage
 * carries it along and a cut through one cuts both (close-gaps.ts).
 */
export function layCover(tracks: Track[], stretch: CoveredStretch, pieces: CoverPiece[], newId: () => string): Track[] | null {
  const [before] = coversOver(tracks, stretch)
  const footage = tracks.flatMap((track) => track.clips).find((clip) => clip.id === stretch.clipId)
  const bare = withoutCover(tracks, stretch)
  const silenced = patchClipStretch(bare, stretch.clipId, stretch.startMs, stretch.endMs, { volume: 0 }, newId)
  if (!footage || silenced === bare) return tracks
  const centreMs = (stretch.startMs + stretch.endMs) / 2
  const silent = silenced
    .find((track) => track.clips.some((clip) => clip.id === footage.id))!
    .clips.find((clip) => clip.startMs <= centreMs && centreMs < clip.startMs + clip.durationMs)!

  // It plays as the footage did: its speed, its cleaning and its slider. Footage covered once is silent by now, so
  // the slider is read from the cover it had.
  const like = before ?? footage
  const speed = clipSpeed(footage)
  const endMs = silent.startMs + silent.durationMs
  const laid: Clip[] = []
  let startMs = silent.startMs
  for (const [index, piece] of pieces.entries()) {
    const clip: Clip = {
      id: newId(),
      kind: "audio",
      name: "Street sound",
      cover: true,
      mediaId: footage.mediaId,
      url: footage.url,
      sourceDurationMs: footage.sourceDurationMs,
      startMs,
      durationMs: (piece.toMs - piece.fromMs) / speed,
      trimStartMs: piece.fromMs,
      speed: footage.speed,
      volume: like.volume || undefined,
      voiceClean: footage.voiceClean,
      wind: footage.wind,
      levelDb: Math.round(Math.min(MAX_LEVEL_RAISE_DB, Math.max(MIN_LEVEL_DB, (footage.levelDb ?? 0) + piece.changeDb)) * 10) / 10 || undefined,
      fadeInMs: index > 0 ? FADE_MS : undefined,
      fadeOutMs: index < pieces.length - 1 ? FADE_MS : undefined,
    }
    laid.push(clip)
    startMs += clip.durationMs - FADE_MS
  }
  // Ends with its footage to the millisecond, whatever the rounding on the way.
  const last = laid[laid.length - 1]
  if (last) last.durationMs = endMs - last.startMs

  // Joined pieces play over each other, so each goes on the first cover lane with room.
  const next = [...silenced]
  for (const clip of laid) {
    const at = next.findIndex(
      (track) =>
        !track.locked && !track.muted && track.clips.length > 0 && track.clips.every((other) => other.cover && (other.startMs >= clip.startMs + clip.durationMs || other.startMs + other.durationMs <= clip.startMs))
    )
    if (at >= 0) next[at] = { ...next[at], clips: [...next[at].clips, clip].sort((a, b) => a.startMs - b.startMs) }
    else next.push({ id: newId(), muted: false, clips: [clip] })
  }
  return next.length > MAX_TIMELINE_TRACKS ? null : next
}
