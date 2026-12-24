import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "../error-message"
import { getViralErrorMessage } from "./viral"
import { isProjectSpendLimitMessage } from "@/lib/viral/project-spend"
import { VIRAL_SAYS } from "@/lib/viral/viral"
import { adminGet, adminPost } from "@/server/guards"
import { requireViralProjectBudget } from "@/server/viral/project-spend"
import { requireOwnedViralProject } from "@/server/viral/projects"
import {
  listSavedVideoStatuses,
  loadSavedVideo,
  retrySavedVideo,
  saveVideo,
  type SavedVideoDetail,
} from "@/server/viral/saved-videos"
import {
  pasteVideoLink,
  type PastedLink,
} from "@/server/viral/pasted-links"
import { markSavedVideoOpened } from "@/server/viral/storage"
import {
  deleteSavedVideos,
  savedVideoDeleteSummary,
  type SavedVideoDeleteResult,
  type SavedVideoDeleteSummary,
} from "@/server/viral/delete-saved-videos"

/**
 * Saving a video, reading its breakdown, and deleting it.
 *
 * Pressing Download or AI analyse writes a row and returns straight away; the
 * work happens in the background worker. That is why there is a separate read
 * below — the panel asks again every few seconds while the job is moving.
 */

export type {
  PastedLink,
  SavedVideoDeleteResult,
  SavedVideoDeleteSummary,
  SavedVideoDetail,
}

const describeSavedVideoError = createErrorMessage(
  {
    SAVED_VIDEO_NOT_FOUND: "That saved video is gone.",
    SAVED_VIDEO_NOT_FAILED: "That video is not waiting to be tried again.",
    "Project not found": "That project is gone.",
    AI_LIMIT_REACHED:
      "Your AI allowance is used up, so nothing new can be broken down until next month.",
  },
  "Something went wrong with the saved videos. Check your connection and try again."
)

/** A Viral project's own refusals (its spend limit, a gone project) pass through. */
export function getSavedVideoErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message.includes(VIRAL_SAYS) || isProjectSpendLimitMessage(message)) {
    return getViralErrorMessage(error)
  }
  return describeSavedVideoError(error)
}

const videoId = z.string().min(1).max(36)

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      urls: z.array(z.string().min(1).max(2048)).min(1).max(100),
      viralProjectId: videoId.nullable(),
      /** False is Download: the file only, no AI. */
      analyse: z.boolean(),
    })
  )
  .handler(async ({ data, context }): Promise<SavedVideoDetail[]> => {
    // Pressed in a Viral project: it must be the caller's, because its id is
    // written onto the row. AI analyse checks its spend limit first, and the
    // breakdowns' AI cost is counted against it. Download spends no AI, so it
    // is never refused by a spend limit.
    if (data.viralProjectId) {
      const project = await requireOwnedViralProject(
        context.user.id,
        data.viralProjectId
      )
      if (data.analyse) {
        await requireViralProjectBudget(
          context.user.id,
          project.id,
          project.spendLimitCents,
          0
        )
      }
    }
    const saved: SavedVideoDetail[] = []
    for (const url of data.urls) {
      saved.push(
        await saveVideo(context.user.id, url, data.viralProjectId, data.analyse)
      )
    }
    return saved
  })

/**
 * Download (`analyse` false) or AI analyse (`analyse` true) for several
 * videos in one request, handing back the ones already saved. Pressing twice
 * never makes two rows.
 */
export function saveVideos(
  urls: string[],
  viralProjectId: string | null,
  analyse: boolean
) {
  return saveFn({ data: { urls, viralProjectId, analyse } })
}

const pasteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      projectId: videoId,
      url: z.string().trim().min(1).max(2048),
    })
  )
  .handler(
    async ({ data, context }): Promise<PastedLink> =>
      pasteVideoLink(context.user.id, data.projectId, data.url)
  )

/**
 * Add a link: saves one pasted video for breaking down and puts it in the
 * Viral project. A video already saved is that copy, never a second one.
 */
export function pasteViralLink(projectId: string, url: string) {
  return pasteFn({ data: { projectId, url } })
}

const deleteSummaryFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: z.array(videoId).min(1).max(100) }))
  .handler(
    async ({ data, context }): Promise<SavedVideoDeleteSummary> =>
      savedVideoDeleteSummary(context.user.id, data.ids)
  )

/** What deleting these saved videos touches, for the delete window. */
export function loadSavedVideoDeleteSummary(ids: string[]) {
  return deleteSummaryFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(videoId).min(1).max(100) }))
  .handler(
    async ({ data, context }): Promise<SavedVideoDeleteResult> =>
      deleteSavedVideos(context.user.id, data.ids)
  )

/** Deletes saved videos, their breakdowns, covers and unused files. */
export function deleteSavedVideosFn(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const readFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: videoId }))
  .handler(async ({ data, context }): Promise<SavedVideoDetail> => {
    const detail = await loadSavedVideo(context.user.id, data.id)
    // Opening it on the right panel keeps its copy out of Storage clean-up for another 30 days.
    await markSavedVideoOpened(context.user.id, data.id)
    return detail
  })

/** The saved video's state, player address and breakdown. */
export function loadSavedVideoDetail(id: string) {
  return readFn({ data: { id } })
}

const statusesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ ids: z.array(videoId).min(1).max(100) }))
  .handler(async ({ data, context }) =>
    listSavedVideoStatuses(context.user.id, data.ids)
  )

/** Where several saved videos have got to, for the cards that show it. */
export function loadSavedVideoStatuses(ids: string[]) {
  return statusesFn({ data: { ids } })
}

const retryFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: videoId }))
  .handler(
    async ({ data, context }): Promise<SavedVideoDetail> =>
      retrySavedVideo(context.user.id, data.id)
  )

/** Puts a failed video back in the queue. */
export function retryVideo(id: string) {
  return retryFn({ data: { id } })
}

