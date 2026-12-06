import type { RenderJobSummary } from "@/lib/api/video/exports"
import { formatClock } from "@/lib/video/timeline-utils"

/** "2:14 so far": how long something has been going. */
export function timeSoFar(ms: number) {
  return `${formatClock(Math.max(0, ms))} so far`
}

/**
 * The one line that says how a waiting or running export is getting on, the
 * same on the editor's Exports panel and in the Export window:
 *
 * - waiting for room on the server's disk: the worker's own words for it
 * - waiting behind others: "Waiting, 2 ahead of it"
 * - next in line: "Waiting to start…"
 * - rendering: what it is doing, then how long it has run, counted from when
 *   the worker began, once `now` is known (export-progress.md):
 *   - before its first report: "Making it now · 0:04 so far"
 *   - making the picture: "12:40 of 30:57 made · 3:17 so far", how much of
 *     the film is made out of how long it runs (Tyler, 6 Dec 2026: "show how
 *     much of the video was encoded along with how long it ran")
 *   - evening out the sound: "Evening out the sound · 3:17 so far"
 *   - storing the file: "Saving the file · 3:17 so far"
 */
export function exportProgressText(
  job: Pick<RenderJobSummary, "status" | "error_message" | "queue_position" | "started_at" | "progress">,
  now: number | null
) {
  if (job.status === "running") {
    const since = job.started_at ? Date.parse(job.started_at) : NaN
    const ran = now !== null && Number.isFinite(since) ? timeSoFar(now - since) : null
    const doing = runningStepText(job.progress)
    return ran ? `${doing} · ${ran}` : `${doing}…`
  }
  if (job.status === "queued" && job.error_message) return job.error_message
  if (job.queue_position && job.queue_position > 1) {
    return `Waiting, ${job.queue_position - 1} ahead of it`
  }
  return "Waiting to start…"
}

function runningStepText(progress: RenderJobSummary["progress"]) {
  if (progress?.stage === "sound") return "Evening out the sound"
  if (progress?.stage === "saving") return "Saving the file"
  if (progress?.stage === "picture" && progress.of_ms > 0) {
    return `${formatClock(Math.min(progress.done_ms, progress.of_ms))} of ${formatClock(progress.of_ms)} made`
  }
  return "Making it now"
}

/** The button that stops waiting or running exports, by how many it stops. */
export function stopExportsLabel(count: number) {
  return count > 1 ? `Stop all ${count} exports` : "Stop export"
}
