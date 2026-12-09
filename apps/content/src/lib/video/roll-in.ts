/**
 * How fast a video rolling in, hidden, ahead of a cut or a blend plays
 * (editor-preview-playback.md). Chrome takes up to 0.3 seconds to start a
 * video with its sound, so it starts behind; it plays a little faster while
 * it is behind where the playhead says it should be, up to twice its speed,
 * and a little slower when ahead, because a jump to catch up stalls it again.
 */

// How much faster per second it is behind, and how far off it may be before it is steered at all.
const CATCH_UP_PER_S = 2
const IN_STEP_S = 0.02

export function rollInRate(speed: number, behindS: number) {
  if (behindS > IN_STEP_S) return speed * Math.min(2, 1 + behindS * CATCH_UP_PER_S)
  if (behindS < -IN_STEP_S) return speed * 0.9
  return speed
}
