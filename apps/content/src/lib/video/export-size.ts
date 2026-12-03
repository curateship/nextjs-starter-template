/**
 * About how big an export's file will be, before it is made
 * (`workspace/docs/export-size-estimate.md`).
 *
 * Tyler, 3 Dec 2026: "this should show the estimated file size". The
 * renderer asks for a picture quality and lets the file grow to whatever
 * that takes, so the size depends on what is in the picture. It is guessed
 * two ways:
 *
 * - **From this video's last export** in the same shape and quality, scaled
 *   to the length being exported. That is the same footage through the same
 *   settings, so it is the closest guess.
 * - **From each clip's smooth copy.** The smooth copy is made from every
 *   video with one fixed setting, so its size a second says how busy that
 *   footage is. An export is a measured multiple of it.
 */

import type { RenderQuality } from "./render"
import type { AspectRatio, ProjectTimeline } from "./timeline-schema"

/**
 * An export's size a second over the smooth copy's, at each quality: the
 * middle of seven real videos measured on 3 Dec 2026, each put through the
 * smooth copy's and the export's own ffmpeg settings. Screen recordings and
 * a live stream sat close to these. An AI clip filmed at 720 came out over
 * twice as big, and 4K camera footage filmed at 240 frames a second about
 * half, so a guess can be off by about twice either way
 * (export-size-estimate.md has the table).
 */
const EXPORT_OVER_SMOOTH_COPY: Record<RenderQuality, number> = {
  high: 1.5,
  medium: 0.6,
  low: 0.35,
}

/**
 * Bytes a second where no video shows: pictures, words and shapes on a
 * plain background, with the sound. At Best, captions alone measured 21 KB
 * a second and a moving still with a caption 90 KB (frame-rate.md), so this
 * sits between them. The other qualities shrink it the way video shrinks.
 */
const STILL_BYTES_PER_SECOND = 50_000

/** One file's smooth copy, as the size guess needs it. */
export type FootageSize = {
  /** The smooth copy's bytes a second, or null while it is being made. */
  bytesPerSecond: number | null
}

/** An earlier export of this video, as the Export popover holds it. */
export type PastExport = {
  status: string
  quality: RenderQuality
  aspect: string
  file_size: number | null
  duration_ms: number | null
}

/**
 * The guessed bytes for every shape ticked, together, or null when a clip's
 * smooth copy is not made yet and the guess would leave it out.
 */
export function estimateExportBytes({
  tracks,
  startMs,
  endMs,
  quality,
  aspects,
  footage,
  pastExports,
}: {
  tracks: ProjectTimeline["tracks"]
  startMs: number
  endMs: number
  quality: RenderQuality
  aspects: AspectRatio[]
  footage: ReadonlyMap<string, FootageSize>
  pastExports: PastExport[]
}): number | null {
  const seconds = Math.max(0, endMs - startMs) / 1000
  let fromClips: number | null | undefined
  let total = 0
  for (const aspect of aspects) {
    const past = pastExports.find(
      (job) =>
        job.status === "ready" &&
        job.quality === quality &&
        job.aspect === aspect &&
        job.file_size &&
        job.duration_ms
    )
    if (past?.file_size && past.duration_ms) {
      total += (past.file_size / (past.duration_ms / 1000)) * seconds
      continue
    }
    if (fromClips === undefined) {
      fromClips = guessFromClips(tracks, startMs, endMs, quality, footage)
    }
    if (fromClips === null) return null
    total += fromClips
  }
  return total
}

/**
 * The part's bytes from its clips: at each moment, the busiest video showing
 * (a clip on top covers the one under it, so the two are not added), and the
 * still rate where none shows.
 */
function guessFromClips(
  tracks: ProjectTimeline["tracks"],
  startMs: number,
  endMs: number,
  quality: RenderQuality,
  footage: ReadonlyMap<string, FootageSize>
): number | null {
  const ratio = EXPORT_OVER_SMOOTH_COPY[quality]
  const stillRate =
    (STILL_BYTES_PER_SECOND * ratio) / EXPORT_OVER_SMOOTH_COPY.high

  const spans: { from: number; to: number; rate: number }[] = []
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== "video" || !clip.mediaId) continue
      const from = Math.max(startMs, clip.startMs)
      const to = Math.min(endMs, clip.startMs + clip.durationMs)
      if (to <= from) continue
      const rate = footage.get(clip.mediaId)?.bytesPerSecond
      if (rate === undefined || rate === null) return null
      spans.push({ from, to, rate: rate * ratio })
    }
  }

  const edges = [
    ...new Set([startMs, endMs, ...spans.flatMap((span) => [span.from, span.to])]),
  ].sort((a, b) => a - b)
  let bytes = 0
  for (let index = 0; index + 1 < edges.length; index += 1) {
    const from = edges[index]
    const to = edges[index + 1]
    const showing = spans.filter((span) => span.from <= from && span.to >= to)
    const rate = showing.length
      ? Math.max(...showing.map((span) => span.rate))
      : stillRate
    bytes += (rate * (to - from)) / 1000
  }
  return bytes
}

/**
 * "about 85 MB": whole megabytes, and two figures past 100, since it is a
 * guess. Counted in 1024s, the same as `formatFileSize`, so the guess and the
 * finished file's size are in the same units.
 */
export function exportSizeWords(bytes: number) {
  const mb = bytes / 1024 ** 2
  if (mb < 1) return "under 1 MB"
  if (mb >= 1024) return `about ${(mb / 1024).toFixed(1)} GB`
  const step = mb >= 100 ? 10 : 1
  return `about ${Math.round(mb / step) * step} MB`
}
