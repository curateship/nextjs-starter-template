/**
 * Where a long export's picture is cut into parts (export-in-parts.md).
 *
 * ffmpeg opens every input of a command at once, and each video input keeps
 * a decoder with its own pile of full-size pictures. One 4K camera clip took
 * about 1GB at the live server's thread count, so the 20 clips of a 31-minute
 * walk needed about 20GB and the export was killed at the worker's 10GB
 * (6 Dec 2026). Drawn in parts that each open only the videos on screen in
 * their stretch, memory stays at a few decoders whatever the film's length.
 */

/** The most video clips one part opens, when the film allows it. */
export const VIDEOS_PER_PART = 3

/** Frames drawn before a part's first and dropped; none before the film's first. */
export const PART_PREROLL_FRAMES = 1

/** The frame a part is drawn from. */
export function partDrawnFromFrame(fromFrame: number) {
  return Math.max(0, fromFrame - PART_PREROLL_FRAMES)
}

/** One video clip's time on screen, from where it starts being drawn. */
export type VideoSpan = { fromMs: number; toMs: number }

/**
 * One part of the picture: frames `fromFrame` up to, not including, `toFrame`.
 * A part after the first is drawn from one frame earlier and that frame
 * dropped (`PART_PREROLL_FRAMES`), so a clip ending exactly on its first
 * frame has a picture of its own to hold there, as it does in one pass.
 */
export type PicturePart = { fromFrame: number; toFrame: number }

/** A hair, so a time a rounding error off a frame still counts as on it. */
const EPSILON_MS = 1e-6

/**
 * Whether a clip shows on any of a part's own frames. In one pass a clip
 * shows from the first frame at or after where it starts being drawn up to
 * and including a frame landing exactly on its end, which holds its last
 * picture. The planner and the drawing both ask this, so a part opens
 * exactly the clips it counted.
 */
export function showsInPart(span: VideoSpan, part: PicturePart, fps: number) {
  const msAt = (frame: number) => (frame * 1000) / fps
  return (
    span.fromMs <= msAt(part.toFrame - 1) + EPSILON_MS &&
    span.toMs >= msAt(part.fromFrame) - EPSILON_MS
  )
}

/** How many frames an export of this length makes: every frame that starts before the end. */
export function exportFrameCount(durationMs: number, fps: number) {
  return Math.ceil((durationMs * fps) / 1000 - 1e-6)
}

/**
 * The parts, in order, covering every frame once. Each part runs as far as it
 * can while at most `perPart` videos are on screen in it, and ends where a
 * video starts or stops, so no cut lands in the middle of a stretch that
 * needs more. A moment with more videos at once than `perPart` gets a part
 * of its own holding all of them, as small as the clip edges allow.
 */
export function planPictureParts(
  spans: VideoSpan[],
  totalFrames: number,
  fps: number,
  perPart = VIDEOS_PER_PART
): PicturePart[] {
  if (totalFrames <= 0) return []
  const onScreen = (fromFrame: number, toFrame: number) =>
    spans.filter((span) => showsInPart(span, { fromFrame, toFrame }, fps)).length

  // Where what is on screen changes: a clip's first frame, and the frame
  // after its last.
  const frameOf = (ms: number) => (ms * fps) / 1000
  const cuts = Array.from(
    new Set(
      spans
        .flatMap((span) => [
          Math.ceil(frameOf(span.fromMs - EPSILON_MS)),
          Math.floor(frameOf(span.toMs + EPSILON_MS)) + 1,
        ])
        .filter((frame) => frame > 0 && frame < totalFrames)
    )
  ).sort((a, b) => a - b)

  const parts: PicturePart[] = []
  let from = 0
  while (from < totalFrames) {
    if (onScreen(from, totalFrames) <= perPart) {
      parts.push({ fromFrame: from, toFrame: totalFrames })
      break
    }
    // More of the film only ever adds videos, so the last cut that still
    // fits is the furthest one.
    const later = cuts.filter((frame) => frame > from)
    let to: number | null = null
    for (const frame of later) {
      if (onScreen(from, frame) > perPart) break
      to = frame
    }
    to ??= later[0] ?? totalFrames
    parts.push({ fromFrame: from, toFrame: to })
    from = to
  }
  return parts
}
