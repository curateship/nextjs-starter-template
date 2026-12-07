import type { RenderJobSummary } from "@/lib/api/video/exports"
import { formatClock } from "@/lib/video/timeline-utils"

/** "2:14 so far": how long something has been going. */
export function timeSoFar(ms: number) {
  return `${formatClock(Math.max(0, ms))} so far`
}

/** How much of the film a running export had made, and when this page saw it. */
export type ProgressSample = { doneMs: number; at: number }

/**
 * What a waiting or running export's card says (export-progress.md), in the
 * editor's Exports panel, the Export window and the draft's Exports card:
 *
 * - waiting for room on the server's disk: the worker's own words for it
 * - waiting behind others: "Waiting, 2 ahead of it"
 * - next in line: "Waiting to start…"
 * - running, with how long it has run at the side once `now` is known,
 *   counted from when the worker began:
 *   - before its first report: "Getting the clips ready" (Tyler, 7 Dec 2026,
 *     of the old "Making it now": "doesnt make sense")
 *   - mixing the sound of a film made in parts: "Mixing the sound"
 *   - making the picture: "8:13 of 30:57 exported", the bar filling with
 *     it, and at the side the time left once this page has watched it long
 *     enough to tell ("~79 min left")
 *   - evening out the sound: "Evening out the sound"
 *   - storing the file: "Saving the file"
 */
export type ExportProgressView = {
  /** Said first and stronger while the picture is made: "8:13". */
  done: string | null
  words: string
  /** How full the bar is, from 0 to 1. */
  fraction: number
  /** At the right: the time left once known, else how long it has run. */
  side: string | null
  running: boolean
}

export function exportProgressView(
  job: Pick<RenderJobSummary, "status" | "error_message" | "queue_position" | "started_at" | "progress">,
  now: number | null,
  samples: { first: ProgressSample; last: ProgressSample } | null = null
): ExportProgressView {
  if (job.status === "running") {
    const since = job.started_at ? Date.parse(job.started_at) : NaN
    const ran = now !== null && Number.isFinite(since) ? timeSoFar(now - since) : null
    const progress = job.progress
    const step = (words: string, fraction: number) => ({ done: null, words, fraction, side: ran, running: true })
    if (progress?.stage === "mixing") return step("Mixing the sound", 0)
    if (progress?.stage === "sound") return step("Evening out the sound", 1)
    if (progress?.stage === "saving") return step("Saving the file", 1)
    if (progress?.stage === "picture" && progress.of_ms > 0) {
      // ffmpeg's last report can run a frame past the end.
      const done = Math.min(progress.done_ms, progress.of_ms)
      const left = samples ? pictureMsLeft(samples.first, samples.last, progress.of_ms) : null
      return {
        done: formatClock(done),
        words: `of ${formatClock(progress.of_ms)} exported`,
        fraction: done / progress.of_ms,
        side: left === null ? ran : timeLeftText(left),
        running: true,
      }
    }
    return step("Getting the clips ready", 0)
  }
  const waiting = (words: string) => ({ done: null, words, fraction: 0, side: null, running: false })
  if (job.status === "queued" && job.error_message) return waiting(job.error_message)
  if (job.queue_position && job.queue_position > 1) return waiting(`Waiting, ${job.queue_position - 1} ahead of it`)
  return waiting("Waiting to start…")
}

/** Below this much watching, a guess at the time left swings too far to show. */
export const TIME_LEFT_AFTER_MS = 20_000

/**
 * How long the rest of the picture should take, at the speed it went between
 * two moments this page saw it. Null until the page has watched it for
 * `TIME_LEFT_AFTER_MS` and seen it move. Only the picture: evening out the
 * sound and saving the file come after it.
 */
export function pictureMsLeft(first: ProgressSample, last: ProgressSample, ofMs: number) {
  const watched = last.at - first.at
  const made = last.doneMs - first.doneMs
  if (watched < TIME_LEFT_AFTER_MS || made <= 0) return null
  return (Math.max(0, ofMs - last.doneMs) * watched) / made
}

/** "~79 min left", rounded up; "Under a minute left" at the end. */
export function timeLeftText(ms: number) {
  return ms < 60_000 ? "Under a minute left" : `~${Math.ceil(ms / 60_000)} min left`
}
