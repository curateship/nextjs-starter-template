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
 *   footage is. An export is a measured multiple of it, and the multiple
 *   grows with how busy the footage is (Tyler, 6 Dec 2026, on a 31 minute
 *   4K walk the window called 1.3GB: "seems small").
 */

import type { RenderQuality } from "./render"
import type { AspectRatio, ProjectTimeline } from "./timeline-schema"

/**
 * An export's size a second over the smooth copy's, at each quality, by how
 * busy the footage is: the smooth copy's megabits a second. Calm footage
 * (screen recordings, a course, a live stream, measured 3 Dec 2026) sits at
 * the first point and busy camera footage (the 4K walk, measured 6 Dec 2026)
 * at the second; between them the multiple runs in a straight line, and past
 * either end it stays put. A busy copy has kept less of its detail at the
 * copy's squeeze, so the export, which keeps it, comes out many more times
 * bigger. export-size-estimate.md has the tables.
 */
const CALM_COPY_MBIT = 0.8
const BUSY_COPY_MBIT = 2.25
const EXPORT_OVER_SMOOTH_COPY: Record<RenderQuality, { calm: number; busy: number }> = {
  "4k": { calm: 4.6, busy: 18.5 },
  high: { calm: 1.5, busy: 5.8 },
  medium: { calm: 0.6, busy: 1.45 },
  low: { calm: 0.33, busy: 0.33 },
}

/** The multiple for footage whose smooth copy runs at `bytesPerSecond`. */
export function exportOverSmoothCopy(quality: RenderQuality, bytesPerSecond: number) {
  const { calm, busy } = EXPORT_OVER_SMOOTH_COPY[quality]
  const mbit = (bytesPerSecond * 8) / 1_000_000
  const along = Math.min(1, Math.max(0, (mbit - CALM_COPY_MBIT) / (BUSY_COPY_MBIT - CALM_COPY_MBIT)))
  return calm + (busy - calm) * along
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
  /** Frames a second it was filmed at, which the smooth copy keeps; null or 0 unread. */
  frameRate?: number | null
}

/**
 * The most frames a second an export has (frame-rate.md). Footage filmed
 * faster, such as an aerial at 240, keeps every frame in its smooth copy, so
 * the copy is counted at this many frames' worth: measured on 3 Dec 2026, two
 * 4K aerials at 240 came out at about a seventh of their copy's busy multiple.
 */
const EXPORT_MOST_FRAMES = 60

/** The smooth copy's bytes a second, counted at the frames an export keeps. */
function copyRateAtExportFrames(size: FootageSize) {
  const rate = size.bytesPerSecond
  if (rate === null) return null
  const filmedAt = size.frameRate ?? 0
  return filmedAt > EXPORT_MOST_FRAMES + 1 ? (rate * EXPORT_MOST_FRAMES) / filmedAt : rate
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
  // Still pictures and words are calm: they shrink with the quality the way
  // calm footage does.
  const stillRate =
    (STILL_BYTES_PER_SECOND * EXPORT_OVER_SMOOTH_COPY[quality].calm) /
    EXPORT_OVER_SMOOTH_COPY.high.calm

  const spans: { from: number; to: number; rate: number }[] = []
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (clip.kind !== "video" || !clip.mediaId) continue
      const from = Math.max(startMs, clip.startMs)
      const to = Math.min(endMs, clip.startMs + clip.durationMs)
      if (to <= from) continue
      const size = footage.get(clip.mediaId)
      const rate = size ? copyRateAtExportFrames(size) : null
      if (rate === null) return null
      spans.push({ from, to, rate: rate * exportOverSmoothCopy(quality, rate) })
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
