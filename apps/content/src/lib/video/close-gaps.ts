import { LEFT_OF_CUT, RIGHT_OF_CUT } from "./clip-fades"
import { sourceMsAt } from "./clip-playback"
import type { ProjectTimeline } from "./timeline-schema"
import { MIN_CLIP_MS } from "./timeline-utils"

/**
 * Closing gaps (`workspace/docs/close-gaps.md`). Tyler, 6 Dec 2026, on the
 * Rain walk: "gap is not closed". When footage goes, everything after it
 * moves up; when footage gets longer, everything after it moves along.
 *
 * Tyler, 8 Dec 2026, asked which lanes move: "Every lane but music". Text,
 * stickers and other pictures move with the footage under them. Background
 * music (the lane that ducks under the voice, background-music.ts) keeps
 * playing under the whole video, and is only cut short at the video's new end.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]
type NewId = () => string

/** Gaps shorter than one frame at 25 frames a second are rounding, not gaps. */
const SMALLEST_GAP_MS = 40

/** The music lane: it ducks under the voice, and never moves with an edit. */
function isMusicLane(track: Track) {
  return track.duck === true
}

/** A lane an edit to the footage moves: not the music, the ads, or a locked lane. */
export function followsFootage(track: Track) {
  return !isMusicLane(track) && !track.ads && !track.locked
}

/**
 * Footage: a video filling the frame, on a lane that can move. A picture in
 * a corner, an ad, and a Clip preview clip (which its own tool lays) are not.
 */
export function isFootageClip(clip: Clip, track: Track) {
  return (
    clip.kind === "video" &&
    followsFootage(track) &&
    !clip.ad &&
    !clip.preview &&
    (clip.scale ?? 1) >= 1 &&
    (clip.boxWidth ?? 1) >= 1 &&
    (clip.boxHeight ?? 1) >= 1
  )
}

/** Sound and pictures that play a file, which a cut splits so they stay in step. */
function playsAFile(clip: Clip) {
  return clip.kind === "video" || clip.kind === "audio"
}

/**
 * The right-hand piece of a clip cut `offsetMs` in, laid at `startMs`. It
 * carries on from the same moment of its file, and drops what belongs only
 * to the clip's start: the blend coming in, the fades in, and a Subscribe
 * sticker's press.
 */
export function cutPiece(clip: Clip, offsetMs: number, startMs: number, newId: NewId): Clip {
  return {
    ...clip,
    ...RIGHT_OF_CUT,
    id: newId(),
    startMs,
    durationMs: clip.durationMs - offsetMs,
    trimStartMs: sourceMsAt(clip, offsetMs),
    transition: undefined,
    pressFor: undefined,
    // A voice line cut in two is no longer the line the AI read.
    origin: clip.kind === "audio" ? undefined : clip.origin,
    wordTimes: clip.wordTimes
      ?.filter((word) => word.endMs > offsetMs)
      .map((word) => ({
        startMs: Math.max(0, word.startMs - offsetMs),
        endMs: word.endMs - offsetMs,
      })),
  }
}

/** A piece a cut leaves shorter than the shortest clip allowed is no clip at all. */
function sliversDropped(pieces: Clip[]) {
  return pieces.filter((piece) => piece.durationMs >= MIN_CLIP_MS)
}

function sortClips(clips: Clip[]) {
  return [...clips].sort((a, b) => a.startMs - b.startMs)
}

function endOf(clips: Iterable<Clip>) {
  let end = 0
  for (const clip of clips) end = Math.max(end, clip.startMs + clip.durationMs)
  return end
}

function videoEnd(tracks: Track[]) {
  return endOf(tracks.filter((track) => !isMusicLane(track)).flatMap((track) => track.clips))
}

/**
 * The stretch from `atMs` to `atMs + lengthMs` taken out of every lane but
 * the music, and everything after it moved up. A clip wholly inside it goes
 * with it, as its subtitles do (subtitle-follow.ts). A clip running into or
 * out of it loses the part inside: one that plays a file is cut, so its
 * sound and picture stay in step; text, shapes and stills just get shorter.
 * The music is then cut at the video's new end, unless `keepMusic` says the
 * caller opens the same room again elsewhere, as a move does.
 */
export function closeStretch(
  tracks: Track[],
  atMs: number,
  lengthMs: number,
  newId: NewId,
  { keepMusic = false }: { keepMusic?: boolean } = {}
): Track[] {
  if (lengthMs <= 0) return tracks
  const gapEnd = atMs + lengthMs
  const endBefore = videoEnd(tracks)
  const closed = tracks.map((track) => {
    if (!followsFootage(track)) return track
    if (!track.clips.some((clip) => clip.startMs + clip.durationMs > atMs)) return track
    const clips = track.clips.flatMap((clip): Clip[] => {
      const start = clip.startMs
      const end = start + clip.durationMs
      if (end <= atMs) return [clip]
      if (start >= gapEnd) return [{ ...clip, startMs: start - lengthMs }]
      if (start >= atMs && end <= gapEnd) return []
      if (start < atMs) {
        if (end <= gapEnd) return sliversDropped([{ ...clip, ...(playsAFile(clip) ? LEFT_OF_CUT : {}), durationMs: atMs - start }])
        if (!playsAFile(clip)) return [{ ...clip, durationMs: clip.durationMs - lengthMs }]
        return sliversDropped([
          { ...clip, ...LEFT_OF_CUT, durationMs: atMs - start },
          cutPiece(clip, gapEnd - start, atMs, newId),
        ])
      }
      // Starts inside the stretch and runs on past it.
      if (!playsAFile(clip)) return sliversDropped([{ ...clip, startMs: atMs, durationMs: end - gapEnd }])
      return sliversDropped([{ ...cutPiece(clip, gapEnd - start, atMs, newId), id: clip.id }])
    })
    return { ...track, clips: sortClips(clips) }
  })
  return keepMusic ? closed : musicToVideoEnd(closed, endBefore)
}

/**
 * Room opened at `atMs` on every lane but the music: everything from there
 * on moves `lengthMs` later. A clip running across `atMs` that plays a file
 * is cut there and its second piece moves along; text, shapes and stills
 * running across it get longer, so they stay over the footage they covered.
 * `except` names clips the caller places itself.
 */
export function openStretch(
  tracks: Track[],
  atMs: number,
  lengthMs: number,
  newId: NewId,
  except: ReadonlySet<string> = new Set()
): Track[] {
  if (lengthMs <= 0) return tracks
  return tracks.map((track) => {
    if (!followsFootage(track)) return track
    if (!track.clips.some((clip) => !except.has(clip.id) && clip.startMs + clip.durationMs > atMs)) return track
    const clips = track.clips.flatMap((clip): Clip[] => {
      if (except.has(clip.id)) return [clip]
      const start = clip.startMs
      const end = start + clip.durationMs
      if (end <= atMs) return [clip]
      if (start >= atMs) return [{ ...clip, startMs: start + lengthMs }]
      if (!playsAFile(clip)) return [{ ...clip, durationMs: clip.durationMs + lengthMs }]
      return [
        { ...clip, ...LEFT_OF_CUT, durationMs: atMs - start },
        cutPiece(clip, atMs - start, atMs + lengthMs, newId),
      ]
    })
    return { ...track, clips: sortClips(clips) }
  })
}

/**
 * Music that ran to the end of the video still does after the video got
 * shorter: what plays past the new end is cut, and a clip that would start
 * after it goes. Music that stopped early stays as it was.
 */
function musicToVideoEnd(tracks: Track[], endBefore: number): Track[] {
  const endNow = videoEnd(tracks)
  if (endNow >= endBefore) return tracks
  return tracks.map((track) => {
    if (!isMusicLane(track) || endOf(track.clips) < endBefore - 1) return track
    const clips = track.clips.flatMap((clip): Clip[] => {
      if (clip.startMs >= endNow) return []
      if (clip.startMs + clip.durationMs <= endNow) return [clip]
      return [{ ...clip, durationMs: endNow - clip.startMs }]
    })
    return { ...track, clips }
  })
}

/**
 * Whether footage still shows anywhere in the stretch, on any lane. A clip
 * taken off from under a cutaway leaves the cutaway showing, so nothing
 * needs to close.
 */
export function footageCovers(tracks: Track[], fromMs: number, toMs: number): boolean {
  return tracks.some((track) =>
    track.clips.some(
      (clip) =>
        isFootageClip(clip, track) && clip.startMs < toMs && fromMs < clip.startMs + clip.durationMs
    )
  )
}

export type Gap = { startMs: number; endMs: number }

/**
 * Stretches of the video where nothing at all plays, before the last clip
 * ends: no footage, no picture, no words and no sound, the music aside.
 * That is black on screen, which an export would keep (Part 4 of
 * `workspace/tasks/Features/06-walk-editing-and-route-map.md`). Only a
 * timeline with footage has gaps worth a warning.
 */
export function findGaps(tracks: Track[]): Gap[] {
  const hasFootage = tracks.some((track) => track.clips.some((clip) => isFootageClip(clip, track)))
  if (!hasFootage) return []
  const spans = tracks
    .filter((track) => !isMusicLane(track))
    .flatMap((track) => track.clips)
    .filter((clip) => clip.durationMs > 0)
    .map((clip) => ({ startMs: clip.startMs, endMs: clip.startMs + clip.durationMs }))
    .sort((a, b) => a.startMs - b.startMs)
  const gaps: Gap[] = []
  let reached = 0
  for (const span of spans) {
    if (span.startMs - reached >= SMALLEST_GAP_MS) gaps.push({ startMs: reached, endMs: span.startMs })
    reached = Math.max(reached, span.endMs)
  }
  return gaps
}

/** Every gap closed, the last first so the earlier ones stay where they were found. */
export function closeGaps(tracks: Track[], newId: NewId): Track[] {
  let next = tracks
  for (const gap of [...findGaps(tracks)].reverse()) {
    next = closeStretch(next, gap.startMs, gap.endMs - gap.startMs, newId)
  }
  return next
}

/**
 * Why gaps are still there after Close gaps, or null when none are. A lane an
 * edit never moves (the Ads lane, locked or not) keeps its clips where they
 * were while the footage moves up, so a clip on it past a gap holds that gap
 * open. Said in the error toast, naming the lane, so the warning that stays
 * has a reason.
 */
export function gapsLeftMessage(tracks: Track[]): string | null {
  const gaps = findGaps(tracks)
  if (!gaps.length) return null
  const count = gaps.length === 1 ? "1 gap stayed" : `${gaps.length} gaps stayed`
  const holding = tracks.filter(
    (track) =>
      !isMusicLane(track) &&
      !followsFootage(track) &&
      track.clips.some((clip) => clip.startMs + clip.durationMs > gaps[0].startMs)
  )
  const it = gaps.length === 1 ? "it" : "them"
  if (holding.some((track) => track.ads)) {
    return `${count}, because the ads on the Ads track never move with an edit. Move or delete the ads after ${it}, then press Close gaps again.`
  }
  return `${count}. Move the clips after ${it} by hand.`
}
