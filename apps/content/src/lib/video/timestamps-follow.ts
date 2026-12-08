import { clipMsAt, sourceEndMs, sourceMsAt } from "./clip-playback"
import { readStamp, writeTime } from "./preview-timestamps"
import { subtitleOwnerAt } from "./subtitle-follow"
import type { ProjectTimeline } from "./timeline-schema"

/**
 * Timestamps follow the cut (`workspace/docs/timestamps.md`). A time typed in
 * the description, such as "12:40 Union Station", points at a moment of the
 * footage. When an edit moves that footage, the time moves with it, the same
 * way a subtitle follows the clip under it (subtitle-follow.ts).
 *
 * Tyler, 8 Dec 2026, of a time inside a stretch that gets cut: "Moves to the
 * cut". It lands where the footage picks up again. 0:00 always stays 0:00,
 * because YouTube needs the first time there.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

function fileOf(clip: Clip) {
  return clip.mediaId ?? clip.url ?? null
}

function endOf(tracks: Track[]) {
  let end = 0
  for (const track of tracks) for (const clip of track.clips) end = Math.max(end, clip.startMs + clip.durationMs)
  return end
}

/** The first clip start after `atMs`, to step over a gap where nothing owns the moment. */
function nextStart(tracks: Track[], atMs: number) {
  let next: number | null = null
  for (const track of tracks) {
    for (const clip of track.clips) if (clip.startMs > atMs && (next === null || clip.startMs < next)) next = clip.startMs
  }
  return next
}

/**
 * Where the clips after the edit play the owner's file: the owner itself if
 * it is still there, then other clips of the same file. A preview clip plays
 * a moment a second time, so it counts only for a time inside the preview.
 */
function homesOf(owner: Clip, after: Track[]) {
  const file = fileOf(owner)
  const homes: Clip[] = []
  for (const track of after) {
    for (const clip of track.clips) {
      if (clip.id === owner.id) homes.unshift(clip)
      else if (file && fileOf(clip) === file && !!clip.preview === !!owner.preview) homes.push(clip)
    }
  }
  return homes
}

/** Where the moment at `atMs` before the edit plays after it. */
export function followTime(before: Track[], after: Track[], atMs: number): number {
  if (atMs <= 0) return 0
  // A time over nothing keeps its distance from the clip after it.
  if (!subtitleOwnerAt(before, atMs)) {
    const next = nextStart(before, atMs)
    return next === null ? atMs : Math.max(0, followTime(before, after, next) - (next - atMs))
  }
  let at = atMs
  // Each step moves to a later clip, so this ends; the cap is a guard.
  for (let step = 0; step < 10_000; step++) {
    const owner = subtitleOwnerAt(before, at)
    if (!owner) {
      const next = nextStart(before, at)
      if (next === null) break
      at = next
      continue
    }
    const fileMs = sourceMsAt(owner, at - owner.startMs)
    const homes = homesOf(owner, after)
    const playing = homes.find((home) => home.trimStartMs <= fileMs && fileMs < sourceEndMs(home))
    if (playing) return Math.round(playing.startMs + clipMsAt(playing, fileMs))
    // Cut away: the next piece of the same file the owner played, where the footage picks up.
    const ownerEnd = sourceEndMs(owner)
    const later = homes
      .filter((home) => home.trimStartMs > fileMs && home.trimStartMs < ownerEnd)
      .sort((a, b) => a.trimStartMs - b.trimStartMs)[0]
    if (later) return later.startMs
    at = owner.startMs + owner.durationMs
  }
  return Math.min(atMs, endOf(after))
}

/** The description's words with every timestamp moved to where its moment plays after the edit. */
export function followTimestamps(words: string, before: Track[], after: Track[]): string {
  if (before === after) return words
  let changed = false
  const lines = words.split("\n").map((line, index) => {
    const stamp = readStamp(line, index)
    if (!stamp) return line
    const ms = followTime(before, after, stamp.ms)
    // Whole seconds are what the line says, so only a move past a second changes it.
    if (Math.floor(ms / 1000) === Math.floor(stamp.ms / 1000)) return line
    changed = true
    return `${stamp.indent}${writeTime(ms, stamp)}${stamp.rest}`
  })
  return changed ? lines.join("\n") : words
}
