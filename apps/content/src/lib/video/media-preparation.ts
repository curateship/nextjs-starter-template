/**
 * Where a library video stands with the two things the background worker
 * makes for it: the smooth 720p copy the editor plays and scrubs, and the
 * strip of frames drawn along its clip. Pictures and sound get neither, so
 * they are always ready.
 *
 * No row yet counts as preparing: the worker gives a new upload its rows
 * within one fifteen-second tick. A failure wins over work still going, so a
 * file never says it is getting ready while half of it has already given up.
 */

export type MediaPreparation = "ready" | "preparing" | "failed"

export function mediaPreparation(item: {
  file_type: string
  proxy_status: string | null
  filmstrip_status: string | null
}): MediaPreparation {
  if (item.file_type !== "video") return "ready"
  const statuses = [item.proxy_status, item.filmstrip_status]
  if (statuses.includes("error")) return "failed"
  return statuses.every((status) => status === "ready") ? "ready" : "preparing"
}

/** The step a smooth copy or frames job is on while it runs (drizzle/0272). */
export type MediaJobStage = "downloading" | "rough" | "converting" | "saving"

const PROXY_STEPS: Record<MediaJobStage, string> = {
  downloading: "Downloading the original",
  // A video over 1GB gets a quick 360p copy first (big-files.md).
  rough: "Making a quick copy to edit with",
  converting: "Making the smooth copy",
  saving: "Saving the smooth copy",
}

const FILMSTRIP_STEPS: Record<MediaJobStage, string> = {
  downloading: "Downloading for the frames",
  // The frames never have this step; it is the smooth copy's.
  rough: "Making the frames",
  converting: "Making the frames",
  saving: "Saving the frames",
}

/**
 * What a video getting ready is doing now, in words, and how far that step
 * has got (Tyler, 2 Dec 2026: "if it takes a long time then there needs to
 * be a percentage meter so we know its progression"). The smooth copy comes
 * first; the frames are told once it is made or has failed. A job not yet
 * picked up is waiting its turn behind other files. `percent` is null when
 * the step cannot say.
 */
export function preparationStep(item: {
  proxy_status: string | null
  proxy_stage: MediaJobStage | null
  proxy_progress: number | null
  proxy_note: string | null
  filmstrip_status: string | null
  filmstrip_stage: MediaJobStage | null
  filmstrip_progress: number | null
}): { text: string; percent: number | null } {
  if (item.proxy_note) {
    return { text: "Waiting for room on the server's disk", percent: null }
  }
  if (item.proxy_status !== "ready" && item.proxy_status !== "error") {
    return jobStep(item.proxy_status, item.proxy_stage, item.proxy_progress, PROXY_STEPS, "Waiting its turn")
  }
  return jobStep(
    item.filmstrip_status,
    item.filmstrip_stage,
    item.filmstrip_progress,
    FILMSTRIP_STEPS,
    "Waiting to make the frames"
  )
}

function jobStep(
  status: string | null,
  stage: MediaJobStage | null,
  progress: number | null,
  steps: Record<MediaJobStage, string>,
  waiting: string
) {
  if (status !== "generating") return { text: waiting, percent: null }
  // Claimed, with nothing reported yet: the first step is the download.
  const text = steps[stage ?? "downloading"]
  const percent =
    stage && progress !== null ? Math.max(0, Math.min(100, Math.round(progress))) : null
  return { text, percent }
}
