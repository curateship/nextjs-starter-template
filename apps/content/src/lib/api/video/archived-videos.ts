import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { ARCHIVE_ADDRESS_MAX, ARCHIVE_REFUSALS, ARCHIVE_VIDEOS_MAX, type VideoArchivePlan } from "@/lib/video/archived-videos"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import { adminGet, adminPost } from "@/server/guards"
import { archivePlans, archiveSizes, saveArchiveAddresses, startArchive, undoArchive } from "@/server/video/archived-videos"

/**
 * Archived videos (`workspace/docs/archived-videos.md`): the Archived row on a
 * finished video's ⋮ and right-click and on ticked videos, its Undo, and the
 * YouTube and cloud drive card. The owner's alone, as it deletes files for good: a guest sent
 * from Project never sees an Archived video, and every call is of the asker's
 * own videos.
 */
const id = z.string().min(1).max(36)
const ids = z.array(id).min(1).max(ARCHIVE_VIDEOS_MAX)

const planFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ videoIds: ids }))
  .handler(async ({ data, context }) => archivePlans(context.user.id, data.videoIds))

const sizesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ videoIds: ids }))
  .handler(async ({ data, context }) => archiveSizes(context.user.id, data.videoIds))

const startFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ videoIds: ids, timeZone: z.string().min(1).max(64) }))
  .handler(async ({ data, context }) => {
    await startArchive(context.user.id, data.videoIds, data.timeZone)
    return { ok: true as const }
  })

const undoFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ videoId: id }))
  .handler(async ({ data, context }) => {
    await undoArchive(context.user.id, data.videoId)
    return { ok: true as const }
  })

const addressesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ videoId: id, youtube: z.string().max(ARCHIVE_ADDRESS_MAX).optional(), drive: z.string().max(ARCHIVE_ADDRESS_MAX).optional() }))
  .handler(async ({ data: { videoId, ...typed }, context }) => saveArchiveAddresses(context.user.id, videoId, typed))

/** What archiving these videos in one press would delete and keep, video by video. */
export function loadArchivePlans(videoIds: string[]): Promise<VideoArchivePlan[]> {
  return planFn({ data: { videoIds } })
}

/** About how much archiving each video would free, for Biggest first. */
export function loadArchiveSizes(videoIds: string[]): Promise<Record<string, number>> {
  return sizesFn({ data: { videoIds } })
}

/** The press in the window: Archived at once, their files gone in a day. */
export function archiveVideos(videoIds: string[]) {
  return startFn({ data: { videoIds, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" } })
}

/** Undo, until the day is up. */
export function undoArchivedVideo(videoId: string) {
  return undoFn({ data: { videoId } })
}

/** Saves one box of the YouTube and cloud drive card, "" to empty it. */
export function saveArchivedAddresses(videoId: string, typed: { youtube?: string; drive?: string }) {
  return addressesFn({ data: { videoId, ...typed } })
}

export function getArchivedErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message === VIDEO_NOT_FOUND_MESSAGE) return "That video is not there any more. Reload the page."
  return ARCHIVE_REFUSALS.includes(message) ? message : "That did not go through. Try again."
}
