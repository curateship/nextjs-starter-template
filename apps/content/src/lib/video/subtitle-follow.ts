import { clipMsAt, clipSpeed, sourceEndMs, sourceMsAt } from "./clip-playback"
import { MIN_SUBTITLE_MS, sortSubtitles, type Subtitle } from "./subtitles"
import type { ProjectTimeline } from "./timeline-schema"

/**
 * Subtitles follow the edit (`workspace/docs/subtitles.md`, Part 5). Tyler,
 * 5 Dec 2026, asked what happens to three lines over a clip dragged from 0:10
 * to 0:50: "They go with the clip".
 *
 * A line belongs to the clip under it. Every edit to the lanes, whichever
 * tool made it, is read as a before and an after: each line is turned into
 * the stretch of its clip's file it sits over, and then found again in the
 * after. Moving, trimming, speeding up, cutting in two, a jump cut, a Clip
 * preview clip at the start and a pause ad all come out of that one rule, so
 * no tool has to know about subtitles.
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/**
 * Which clip a line at `atMs` belongs to when clips are stacked: the one with
 * speech first, a voice line, then a video with sound, then the lowest
 * picture lane. Words, shapes, ads, cover sound and a Subscribe sticker's own
 * sounds own nothing. Null over no clip.
 */
export function subtitleOwnerAt(tracks: Track[], atMs: number): Clip | null {
  let best: { clip: Clip; rank: number; lane: number } | null = null
  tracks.forEach((track, lane) => {
    if (track.ads) return
    for (const clip of track.clips) {
      if (clip.startMs > atMs || atMs >= clip.startMs + clip.durationMs) continue
      const rank = ownerRank(clip, track)
      if (rank === null) continue
      // Lower rank wins; between equals, the lane further down.
      if (!best || rank < best.rank || (rank === best.rank && lane > best.lane)) {
        best = { clip, rank, lane }
      }
    }
  })
  return (best as { clip: Clip } | null)?.clip ?? null
}

function ownerRank(clip: Clip, track: Track): number | null {
  if (clip.ad || clip.cover || clip.pressFor) return null
  const heard = !clip.muted && !track.muted && (clip.volume ?? 1) > 0
  // A voice line: a sound that is not a stock effect and not the music,
  // which sits on a lane that ducks under the voice (background-music.ts).
  if (clip.kind === "audio" && heard && !clip.stockSound && !track.duck) return 0
  if (clip.kind === "video" && heard) return 1
  if (clip.kind === "video" || clip.kind === "image") return 2
  return null
}

/** Under the line's start, or under its middle when its start is in a gap. */
function ownerOfLine(tracks: Track[], line: Subtitle) {
  return subtitleOwnerAt(tracks, line.startMs) ?? subtitleOwnerAt(tracks, (line.startMs + line.endMs) / 2)
}

/** The file a clip plays, so the second half of a cut can be found by it. */
function sourceKey(clip: Clip) {
  return clip.mediaId ?? clip.url ?? clip.stockSound ?? null
}

type Piece = { startMs: number; endMs: number }

/**
 * The lines after an edit that turned `before` into `after`. The same list
 * comes back when no line moved. `transient` is a slider still being
 * dragged: lines move with their clip but are never cut or dropped, so
 * dragging back puts them back.
 */
export function subtitlesFollowEdit(
  before: Track[],
  after: Track[],
  lines: Subtitle[],
  { transient = false, makeId }: { transient?: boolean; makeId: () => string }
): Subtitle[] {
  if (!lines.length || before === after) return lines
  const now = new Map<string, Clip>()
  for (const track of after) for (const clip of track.clips) now.set(clip.id, clip)
  const old = new Set<string>()
  for (const track of before) for (const clip of track.clips) old.add(clip.id)
  // Street sound over music plays another part of the same file, so it is never where a line went (cover-music.md).
  const added = [...now.values()].filter((clip) => !old.has(clip.id) && !clip.cover)
  const grown = grownHomes(before, now)

  let changed = false
  const out: Subtitle[] = []
  for (const line of lines) {
    const owner = ownerOfLine(before, line)
    const moved = owner ? now.get(owner.id) : undefined
    if (!owner || (moved && playsTheSame(owner, moved))) {
      out.push(line)
      continue
    }
    const pieces = transient
      ? moved
        ? [mapThrough(owner, moved, line)]
        : []
      : piecesAfter(before, now, owner, moved, [...grown, ...added.map(wholeHome)], line)
    if (!pieces.length) {
      // A clip swapped for another in its place (a moving shot, a line read
      // again) keeps the words over it; a deleted one takes them with it.
      const replaced = added.some((clip) => clip.startMs < line.endMs && line.startMs < clip.startMs + clip.durationMs)
      if (transient || (!moved && replaced)) out.push(line)
      else changed = true
      continue
    }
    const shared = shareWords(line.text, pieces)
    pieces.forEach((piece, index) => {
      const next = { ...line, id: index === 0 ? line.id : makeId(), ...piece, text: shared[index] }
      if (next.startMs !== line.startMs || next.endMs !== line.endMs || index > 0 || next.text !== line.text) changed = true
      out.push(next)
    })
  }
  return changed ? sortSubtitles(out) : lines
}

/** Whether the clip plays the same part of its file at the same place, as it does after a new colour or volume. */
function playsTheSame(owner: Clip, moved: Clip) {
  return (
    moved === owner ||
    (moved.startMs === owner.startMs &&
      moved.durationMs === owner.durationMs &&
      moved.trimStartMs === owner.trimStartMs &&
      clipSpeed(moved) === clipSpeed(owner))
  )
}

/** The same stretch of file, played where the clip is now, with no cutting. */
function mapThrough(owner: Clip, moved: Clip, line: Subtitle): Piece {
  const from = sourceMsAt(owner, line.startMs - owner.startMs)
  const to = sourceMsAt(owner, line.endMs - owner.startMs)
  return {
    startMs: Math.round(moved.startMs + clipMsAt(moved, from)),
    endMs: Math.round(moved.startMs + clipMsAt(moved, to)),
  }
}

/** A clip a line can have gone to, and the stretch of its file that is new there. */
type Home = { clip: Clip; fromMs: number; toMs: number }

function wholeHome(clip: Clip): Home {
  return { clip, fromMs: clip.trimStartMs, toMs: sourceEndMs(clip) }
}

/**
 * The clips that play more of their file than before, each with the part it
 * gained. Taking off an ad that stops the video joins the two pieces it cut:
 * the first grows over the second, and the second is gone.
 */
function grownHomes(before: Track[], now: Map<string, Clip>): Home[] {
  return before.flatMap((track) =>
    track.clips.flatMap((was): Home[] => {
      const clip = now.get(was.id)
      if (!clip || clip === was || clip.cover) return []
      const [wasFrom, wasTo, from, to] = [was.trimStartMs, sourceEndMs(was), clip.trimStartMs, sourceEndMs(clip)]
      return [
        ...(from < wasFrom ? [{ clip, fromMs: from, toMs: Math.min(to, wasFrom) }] : []),
        ...(to > wasTo ? [{ clip, fromMs: Math.max(from, wasTo), toMs: to }] : []),
      ]
    })
  )
}

/**
 * Where the line's stretch of file plays after the edit: in its own clip if
 * that is still there, then in clips of the same file that took that part
 * over, one that grew or one new to the timeline, which is where the second
 * half of a cut goes. What no clip plays any more has been trimmed or cut
 * away. A line that ran on over the next clip still does while that clip
 * follows on.
 */
function piecesAfter(before: Track[], now: Map<string, Clip>, owner: Clip, moved: Clip | undefined, others: Home[], line: Subtitle): Piece[] {
  const key = sourceKey(owner)
  const homes = [
    ...(moved ? [wholeHome(moved)] : []),
    ...(key ? others.filter(({ clip }) => clip.id !== owner.id && sourceKey(clip) === key) : []),
  ]
  let left: [number, number][] = [
    [sourceMsAt(owner, line.startMs - owner.startMs), sourceMsAt(owner, line.endMs - owner.startMs)],
  ]
  const pieces: Piece[] = []
  for (const { clip: home, fromMs: h0, toMs } of homes) {
    // Past its clip's end a line was over the next clip, never over the rest of this file, so another copy of the
    // file is no home for that part. Its own clip is, once it is trimmed longer.
    const h1 = home === moved ? toMs : Math.min(toMs, sourceEndMs(owner))
    const still: [number, number][] = []
    for (const [a, b] of left) {
      const from = Math.max(a, h0)
      const to = Math.min(b, h1)
      if (to <= from) {
        still.push([a, b])
        continue
      }
      pieces.push({
        startMs: Math.round(home.startMs + clipMsAt(home, from)),
        endMs: Math.round(home.startMs + clipMsAt(home, to)),
      })
      if (a < from) still.push([a, from])
      if (to < b) still.push([to, b])
    }
    left = still
    if (!left.length) break
  }
  runOn(before, now, owner, line, pieces)
  // A sliver left by a cut is no line at all.
  const shortest = Math.min(MIN_SUBTITLE_MS, line.endMs - line.startMs)
  return pieces.filter((piece) => piece.endMs - piece.startMs >= shortest).sort((a, b) => a.startMs - b.startMs)
}

/**
 * The part of a line past its own clip's end, over the clips it ran on to:
 * kept for as long as each of them still plays straight after the last. In a
 * walk cut end to end, lines run over the cuts, and closing a gap or making
 * room moves both sides of a cut together.
 */
function runOn(before: Track[], now: Map<string, Clip>, owner: Clip, line: Subtitle, pieces: Piece[]) {
  let at = owner.startMs + owner.durationMs
  while (at < line.endMs) {
    // A millisecond in, because clips laid end to end can miss each other by a fraction of one.
    const next = subtitleOwnerAt(before, at + 1)
    const nextNow = next && now.get(next.id)
    if (!nextNow) return
    const nowAt = nextNow.startMs + at - next.startMs
    const piece = pieces.find((each) => Math.abs(each.endMs - nowAt) <= 1)
    if (!piece) return
    const nextEnd = next.startMs + next.durationMs
    piece.endMs = Math.round(Math.min(nowAt + Math.min(line.endMs, nextEnd) - at, nextNow.startMs + nextNow.durationMs))
    at = nextEnd
  }
}

/**
 * A line cut in two shares its words by how long each piece is on screen,
 * at a space, and every piece keeps at least one word. A line of one word
 * keeps it in both.
 */
function shareWords(text: string, pieces: Piece[]): string[] {
  if (pieces.length === 1) return [text]
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length < pieces.length) return pieces.map(() => text)
  const total = pieces.reduce((sum, piece) => sum + piece.endMs - piece.startMs, 0)
  const shares: string[] = []
  let used = 0
  let time = 0
  pieces.forEach((piece, index) => {
    time += piece.endMs - piece.startMs
    const left = pieces.length - index - 1
    const upTo =
      index === pieces.length - 1
        ? words.length
        : Math.min(words.length - left, Math.max(used + 1, Math.round((words.length * time) / total)))
    shares.push(words.slice(used, upTo).join(" "))
    used = upTo
  })
  return shares
}
