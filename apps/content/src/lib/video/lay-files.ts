import { followsFootage, isFootageClip, openStretch } from "./close-gaps"
import { previewOf } from "./clip-preview"
import { MAX_TIMELINE_TRACKS, MAX_TRACK_CLIPS, type ProjectTimeline } from "./timeline-schema"

/**
 * Several files dragged out of Media in one go (`workspace/docs/media-panel.md`,
 * "Dragging several files"). Tyler, 25 Dec 2026, asked what happens to the clips
 * after the spot: "They move later". The files go in end to end at the clip
 * edge nearest where they were let go, and every track that moves when a gap
 * closes makes room for them (close-gaps.ts).
 */

type Track = ProjectTimeline["tracks"][number]
type Clip = Track["clips"][number]

/** `clips` in the order they are to play. Refused whole, with the reason, when the timeline can't hold them. */
export function layFiles(
  tracks: Track[],
  clips: Clip[],
  atMs: number,
  trackId: string | undefined,
  newId: () => string
): { tracks: Track[]; clipIds: string[] } | { refusal: string } {
  const pictures = clips.filter((clip) => clip.kind !== "audio")
  const sounds = clips.filter((clip) => clip.kind === "audio")

  let next = tracks
  let spotMs = Math.max(0, atMs)
  if (pictures.length) {
    // A drop aimed at a track that never makes room (the music, the ads, a locked one) goes to the footage.
    const target =
      tracks.find((track) => track.id === trackId && followsFootage(track)) ??
      tracks.find((track) => track.clips.some((clip) => isFootageClip(clip, track))) ??
      tracks.find(followsFootage)
    // The Clip preview at the start stays where it is, so nothing goes in before its end.
    spotMs = Math.max(nearestEdge(tracks, target, spotMs), previewOf(tracks).endMs)
    const row = endToEnd(pictures, spotMs)
    next = openStretch(tracks, spotMs, lengthOf(pictures), newId)
    next = target
      ? next.map((track) =>
          track.id === target.id ? { ...track, clips: [...track.clips, ...row].sort((a, b) => a.startMs - b.startMs) } : track
        )
      : [...next, { id: newId(), muted: false, clips: row }]
  }
  if (sounds.length) next = [...next, { id: newId(), muted: false, clips: endToEnd(sounds, spotMs) }]

  if (next.length > MAX_TIMELINE_TRACKS) {
    return { refusal: `A video holds ${MAX_TIMELINE_TRACKS} tracks and this one is full, so nothing was added.` }
  }
  const fullest = Math.max(...next.map((track) => track.clips.length))
  if (fullest > MAX_TRACK_CLIPS) {
    return { refusal: `A track holds ${MAX_TRACK_CLIPS} clips and this would make ${fullest}, so nothing was added.` }
  }
  return { tracks: next, clipIds: clips.map((clip) => clip.id) }
}

/** The clip edge on the track nearest the spot. An empty track keeps the spot, and an empty video starts at 0:00. */
function nearestEdge(tracks: Track[], target: Track | undefined, spotMs: number) {
  if (!target?.clips.length) return tracks.some((track) => track.clips.length) ? spotMs : 0
  const edges = [0, ...target.clips.flatMap((clip) => [clip.startMs, clip.startMs + clip.durationMs])]
  return edges.reduce((best, edge) => (Math.abs(edge - spotMs) < Math.abs(best - spotMs) ? edge : best))
}

function lengthOf(clips: Clip[]) {
  return clips.reduce((sum, clip) => sum + clip.durationMs, 0)
}

function endToEnd(clips: Clip[], fromMs: number): Clip[] {
  let startMs = fromMs
  return clips.map((clip) => {
    const placed = { ...clip, startMs }
    startMs += clip.durationMs
    return placed
  })
}
