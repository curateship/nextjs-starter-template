import { formatSeconds } from "./subtitle-check"
import { sortSubtitles, subtitleTime, type Subtitle } from "./subtitles"
import type { AspectRatio, ProjectTimeline } from "./timeline-schema"
import { findTurnOnCc, isWide } from "./turn-on-cc"

/**
 * The opening's timing (`workspace/docs/subtitles.md`, "The opening"). A walk
 * opens on the "Turn on CC" text and the Subscribe button. Tyler, 24 Dec 2026:
 * "the subtitles text needs to wait for 2 seconds to appear after the turn on
 * subtitles text and subscribe and bell", and of the button, "make it wait 2
 * secs". The wait is a number in the ⋮ of Projects, under Subtitles, and 0 switches both
 * rules off.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** A start this much too soon is a frame's rounding, not a mistake. */
const ROUNDING_MS = 40

export type OpeningCheck = {
  /** The subtitles that come in too soon, the first one first. */
  earlyIds: string[]
  /**
   * What Move it does: the first early subtitle to `toMs`, and the `after`
   * ones behind it that would overlap otherwise. Null when the video ends
   * before they would.
   */
  move: { subtitles: Subtitle[]; toMs: number; after: number } | null
  /** The Subscribe button when it comes in too soon after the text. Its `move` is null with no room there. */
  sticker: { clipId: string; words: string; move: { trackId: string; toMs: number } | null } | null
}

const NOTHING: OpeningCheck = { earlyIds: [], move: null, sticker: null }

export function checkOpening(
  { tracks, aspect, subtitles }: { tracks: Track[]; aspect: AspectRatio; subtitles: Subtitle[] },
  waitSeconds: number
): OpeningCheck {
  const text = findTurnOnCc(tracks)
  if (!text || !isWide(aspect) || !(waitSeconds > 0)) return NOTHING
  const waitMs = waitSeconds * 1000
  const textEndMs = text.startMs + text.durationMs
  const sticker = openingSticker(tracks, text, textEndMs + waitMs)
  const clearMs = Math.round(Math.max(textEndMs, sticker ? sticker.clip.startMs + sticker.clip.durationMs : 0) + waitMs)
  const videoEndMs = Math.max(...tracks.flatMap((track) => track.clips.map((clip) => clip.startMs + clip.durationMs)))

  const lines = sortSubtitles(subtitles)
  // One that ends before the text comes in is not part of the opening.
  const early = lines.filter((line) => line.endMs > text.startMs && line.startMs < clearMs - ROUNDING_MS)
  return {
    earlyIds: early.map((line) => line.id),
    move: early.length ? pushedTo(lines, lines.indexOf(early[0]), clearMs, videoEndMs) : null,
    sticker: sticker ? stickerTooSoon(tracks, sticker, text, waitSeconds, videoEndMs) : null,
  }
}

/** The Subscribe button that shows with the text or straight after it. One later in the video is on its own. */
function openingSticker(tracks: Track[], text: Clip, beforeMs: number) {
  return tracks
    .flatMap((track) => track.clips.filter((clip) => clip.shape === "subscribe").map((clip) => ({ clip, track })))
    .filter(({ clip }) => clip.startMs + clip.durationMs > text.startMs && clip.startMs < beforeMs)
    .sort((a, b) => a.clip.startMs - b.clip.startMs)[0]
}

function pushedTo(lines: Subtitle[], first: number, toMs: number, videoEndMs: number): OpeningCheck["move"] {
  const subtitles = [...lines]
  let freeMs = toMs
  let index = first
  // Tyler, 25 Dec 2026: "Only what has to". The first one that already fits ends it.
  for (; index < lines.length && (index === first || lines[index].startMs < freeMs); index++) {
    const line = lines[index]
    const endMs = freeMs + Math.max(0, line.endMs - line.startMs)
    subtitles[index] = { ...line, startMs: freeMs, endMs }
    freeMs = endMs
  }
  return freeMs > videoEndMs ? null : { subtitles, toMs, after: index - first - 1 }
}

function stickerTooSoon(
  tracks: Track[],
  { clip, track }: { clip: Clip; track: Track },
  text: Clip,
  waitSeconds: number,
  videoEndMs: number
): OpeningCheck["sticker"] {
  const waitedMs = clip.startMs - text.startMs
  if (waitedMs >= waitSeconds * 1000 - ROUNDING_MS) return null
  const waited = waitedMs < 0 ? "before" : waitedMs < 100 ? "at the same time as" : `${formatSeconds(Math.floor(waitedMs / 100) * 100)} after`
  const toMs = Math.round(text.startMs + waitSeconds * 1000)
  const endMs = toMs + clip.durationMs
  const free = (candidate: Track) =>
    !candidate.ads &&
    !candidate.locked &&
    candidate.clips.every((other) => other.id === clip.id || other.startMs >= endMs || other.startMs + other.durationMs <= toMs)
  // Its own track, or one over it: a track further down could hide it behind the footage.
  const above = tracks.slice(0, tracks.indexOf(track))
  const home = endMs > videoEndMs || track.locked ? undefined : [track, ...above].find(free)
  return {
    clipId: clip.id,
    words: `The Subscribe button comes in ${waited} the Turn on CC text. It should wait ${formatSeconds(waitSeconds * 1000)}.`,
    move: home ? { trackId: home.id, toMs } : null,
  }
}

/** "Moves this to 0:25.0, and 2 after it." `it` names what is moved where the button is. */
export function moveHint(move: NonNullable<OpeningCheck["move"]>, it: string) {
  return `Moves ${it} to ${subtitleTime(move.toMs)}${move.after ? `, and ${move.after} after it` : ""}.`
}
