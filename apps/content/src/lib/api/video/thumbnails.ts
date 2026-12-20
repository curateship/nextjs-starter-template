import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { getAiToolErrorMessage } from "@/lib/api/video/ai-tools"
import { CAROUSEL_MEDIA_MISSING_MESSAGE } from "@/lib/video/carousel-schema"
import { VIDEO_ARCHIVED_MESSAGE } from "@/lib/video/archived-videos"
import { PICTURE_EDIT_NOT_FOUND_MESSAGE } from "@/lib/video/picture-edits"
import { FRAME_FAILED_MESSAGE } from "@/lib/video/saved-frames"
import {
  TEMPLATE_NAME_MAX,
  THUMBNAIL_CONFLICT_MESSAGE,
  THUMBNAIL_DRAW_FAILED_MESSAGE,
  THUMBNAIL_NOT_FOUND_MESSAGE,
  THUMBNAIL_STAR_NEEDS_VIDEO_MESSAGE,
  THUMBNAIL_SHAPES,
  THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE,
  THUMBNAIL_TITLE_MAX,
  TEMPLATE_NEEDS_PROJECT_MESSAGE,
  TEXT_STYLE_NAME_MAX,
  TEXT_STYLE_NOT_FOUND_MESSAGE,
  STOCK_GUEST_MESSAGE,
  textStyleSchema,
  thumbnailLayersSchema,
  type TextStyle,
} from "@/lib/video/thumbnails"
import { deleteTextStyle, listTextStyles, saveTextStyle, type TextStyleRow } from "@/server/video/text-styles"
import { keepThumbnailStockPhoto, searchThumbnailStockPhotos } from "@/server/video/thumbnail-stock"
import { trackedFeedForThumbnail, type FeedVideo } from "@/server/video/thumbnail-feed"
import type { PexelsPhoto } from "@/server/video/pexels"
import { isAdmin } from "@/server/auth/security"
import { editorGet, editorPost } from "@/server/video/editor-guards"
import { actorFor, actorForVideo } from "@/server/video/project-guests"
import { getOwnedVideo } from "@/server/video/project-videos"
import {
  actorForThumbnail,
  createThumbnail,
  deleteThumbnail,
  duplicateThumbnail,
  renameThumbnail,
  deleteThumbnailTemplate,
  downloadThumbnail,
  keepFrameForBoard,
  listProjectThumbnails,
  pictureForBoard,
  refreshMainPicture,
  saveThumbnail,
  saveThumbnailTemplate,
  setMainThumbnail,
  setThumbnailTitle,
  setThumbnailVideo,
  updateThumbnailTemplate,
  type ThumbnailRow,
  type ThumbnailTemplateRow,
} from "@/server/video/thumbnails"

export type { FeedVideo, TextStyleRow, ThumbnailRow, ThumbnailTemplateRow }

/**
 * The Thumbnail editor's records (thumbnails.md). A guest sent from Project
 * may use all of it (Tyler, 3 Nov 2026), acting as the project's owner, so
 * every call is checked against the project, video or thumbnail it names.
 */

const KNOWN_MESSAGES = new Set([
  PICTURE_EDIT_NOT_FOUND_MESSAGE,
  THUMBNAIL_NOT_FOUND_MESSAGE,
  THUMBNAIL_CONFLICT_MESSAGE,
  THUMBNAIL_TEMPLATE_NOT_FOUND_MESSAGE,
  CAROUSEL_MEDIA_MISSING_MESSAGE,
  FRAME_FAILED_MESSAGE,
  THUMBNAIL_STAR_NEEDS_VIDEO_MESSAGE,
  TEMPLATE_NEEDS_PROJECT_MESSAGE,
  TEXT_STYLE_NOT_FOUND_MESSAGE,
  STOCK_GUEST_MESSAGE,
  VIDEO_ARCHIVED_MESSAGE,
])

export function getThumbnailErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (KNOWN_MESSAGES.has(message)) return message
  if (message === THUMBNAIL_DRAW_FAILED_MESSAGE) return `${message}. Try again.`
  return getAiToolErrorMessage(error)
}

const videoId = z.string().min(1).max(36)
const thumbnailId = z.string().min(1).max(36)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const shape = z.enum(THUMBNAIL_SHAPES)

const projectId = z.string().min(1).max(36)

const listFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ projectId }))
  .handler(async ({ data, context }) => {
    // A guest reaches every thumbnail of the project they were sent, as they reach every video in it.
    const { userId, guest } = await actorFor(context.caller, data.projectId)
    return listProjectThumbnails(userId, data.projectId, undefined, !guest && !!context.caller.user && isAdmin(context.caller.user))
  })

const createFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      projectId,
      videoId: videoId.nullable(),
      shape,
      templateId: z.string().min(1).max(36).optional(),
      frameAtMs: z.number().nonnegative().finite().optional(),
      pictureOnly: z.boolean().optional(),
      layers: thumbnailLayersSchema.optional(),
      backgroundColor: color.optional(),
      title: z.string().max(THUMBNAIL_TITLE_MAX).nullable().optional(),
      // A version made from another, such as the tall cover from the wide one; checked to be in the same project.
      sourceThumbnailId: thumbnailId.optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorFor(context.caller, data.projectId)
    return createThumbnail({ owner: userId, ...data })
  })

const setVideoFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, videoId: videoId.nullable() }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return setThumbnailVideo(userId, data.thumbnailId, data.videoId)
  })

const saveFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      thumbnailId,
      layers: thumbnailLayersSchema,
      backgroundColor: color,
      version: z.number().int().min(1),
    })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return saveThumbnail({ owner: userId, ...data })
  })

const setMainFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, main: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return setMainThumbnail(userId, data.thumbnailId, data.main)
  })

const refreshMainFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return refreshMainPicture(userId, data.thumbnailId)
  })

const deleteFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    await deleteThumbnail(userId, data.thumbnailId)
    return { ok: true as const }
  })

/** Several thumbnails at once, from the ticked drafts on a project's Content (Misc 4), each checked as one is. */
const deleteManyFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailIds: z.array(thumbnailId).min(1).max(200) }))
  .handler(async ({ data, context }) => {
    for (const id of data.thumbnailIds) {
      const { userId } = await actorForThumbnail(context.caller, id)
      await deleteThumbnail(userId, id)
    }
    return { ok: true as const }
  })

/** A copy of a thumbnail, from a draft's right-click on a project's Content (Polish/07 Part 42). */
const duplicateFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return duplicateThumbnail(userId, data.thumbnailId)
  })

const renameFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, name: z.string().max(200) }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return renameThumbnail(userId, data.thumbnailId, data.name)
  })

const downloadFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return downloadThumbnail(userId, data.thumbnailId)
  })

const setTitleFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({ thumbnailId, title: z.string().max(THUMBNAIL_TITLE_MAX).nullable() })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return setThumbnailTitle(userId, data.thumbnailId, data.title?.trim() || null)
  })

const saveTemplateFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, name: z.string().min(1).max(TEMPLATE_NAME_MAX), onlyThisProject: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return saveThumbnailTemplate(userId, data.thumbnailId, data.name, data.onlyThisProject ?? false)
  })

const updateTemplateFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, templateId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorForThumbnail(context.caller, data.thumbnailId)
    return updateThumbnailTemplate(
      userId,
      data.thumbnailId,
      data.templateId,
      !guest && !!context.caller.user && isAdmin(context.caller.user)
    )
  })

const deleteTemplateFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ projectId, templateId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorFor(context.caller, data.projectId)
    await deleteThumbnailTemplate(
      userId,
      data.projectId,
      data.templateId,
      !guest && !!context.caller.user && isAdmin(context.caller.user)
    )
    return { ok: true as const }
  })

const frameFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ videoId, atMs: z.number().nonnegative().finite() }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForVideo(context.caller, data.videoId)
    const video = await getOwnedVideo(userId, data.videoId)
    return keepFrameForBoard(userId, video, data.atMs).catch((error) => {
      if (error instanceof Error && error.message === VIDEO_ARCHIVED_MESSAGE) throw error
      console.error("Taking a frame for the board failed", error)
      throw new Error(FRAME_FAILED_MESSAGE)
    })
  })

const pictureFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ projectId, url: z.string().min(1).max(2_048) }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorFor(context.caller, data.projectId)
    return pictureForBoard(userId, data.url)
  })

export function listThumbnails(projectId: string) {
  return listFn({ data: { projectId } })
}
export function setThumbnailFor(thumbnailId: string, videoId: string | null): Promise<ThumbnailRow> {
  return setVideoFn({ data: { thumbnailId, videoId } })
}
export function newThumbnail(data: Parameters<typeof createFn>[0]["data"]): Promise<ThumbnailRow> {
  return createFn({ data })
}
export function saveThumbnailDesign(data: Parameters<typeof saveFn>[0]["data"]): Promise<ThumbnailRow> {
  return saveFn({ data })
}
export function starThumbnail(id: string, main: boolean): Promise<ThumbnailRow> {
  return setMainFn({ data: { thumbnailId: id, main } })
}
export function redrawMainThumbnail(id: string): Promise<ThumbnailRow> {
  return refreshMainFn({ data: { thumbnailId: id } })
}
export function removeThumbnail(id: string) {
  return deleteFn({ data: { thumbnailId: id } })
}
export function duplicateThumbnailDraft(id: string): Promise<ThumbnailRow> {
  return duplicateFn({ data: { thumbnailId: id } })
}
/** A thumbnail's own name; blank goes back to the name lists make for it. */
export function renameThumbnailDraft(id: string, name: string): Promise<ThumbnailRow> {
  return renameFn({ data: { thumbnailId: id, name } })
}
export function removeThumbnails(ids: string[]) {
  return deleteManyFn({ data: { thumbnailIds: ids } })
}
export function downloadThumbnailJpeg(id: string) {
  return downloadFn({ data: { thumbnailId: id } })
}
export function pickThumbnailTitle(id: string, title: string | null): Promise<ThumbnailRow> {
  return setTitleFn({ data: { thumbnailId: id, title } })
}
export function saveAsTemplate(id: string, name: string, onlyThisProject = false): Promise<ThumbnailTemplateRow> {
  return saveTemplateFn({ data: { thumbnailId: id, name, onlyThisProject } })
}
export function updateTemplate(id: string, templateId: string): Promise<ThumbnailTemplateRow> {
  return updateTemplateFn({ data: { thumbnailId: id, templateId } })
}
export function removeTemplate(projectId: string, templateId: string) {
  return deleteTemplateFn({ data: { projectId, templateId } })
}
export function pictureFromLibrary(projectId: string, url: string) {
  return pictureFn({ data: { projectId, url } })
}
export function frameForBoard(id: string, atMs: number) {
  return frameFn({ data: { videoId: id, atMs } })
}

const styleId = z.string().min(1).max(36)

/** The site's saved word styles (Saved word styles); a guest sees the owner's site's. */
const listStylesFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ projectId }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorFor(context.caller, data.projectId)
    return listTextStyles(userId, undefined, !guest && !!context.caller.user && isAdmin(context.caller.user))
  })

const saveStyleFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ projectId, name: z.string().trim().min(1).max(TEXT_STYLE_NAME_MAX), style: textStyleSchema }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorFor(context.caller, data.projectId)
    return saveTextStyle(userId, data.name, data.style)
  })

const deleteStyleFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ projectId, styleId }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorFor(context.caller, data.projectId)
    await deleteTextStyle(userId, data.styleId, !guest && !!context.caller.user && isAdmin(context.caller.user))
    return { ok: true as const }
  })

export function loadTextStyles(projectId: string): Promise<TextStyleRow[]> {
  return listStylesFn({ data: { projectId } })
}
export function saveWordStyle(projectId: string, name: string, style: TextStyle): Promise<TextStyleRow> {
  return saveStyleFn({ data: { projectId, name, style } })
}
export function removeWordStyle(projectId: string, styleId: string) {
  return deleteStyleFn({ data: { projectId, styleId } })
}

const stockPhotoSchema = z.object({
  pexelsId: z.number().int(),
  fileUrl: z.string().url().max(2_048),
  pageUrl: z.string().max(2_048),
  photographer: z.string().max(200),
  photographerUrl: z.string().max(2_048),
})

const stockSearchFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ thumbnailId, query: z.string().trim().min(1).max(100) }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorForThumbnail(context.caller, data.thumbnailId)
    if (guest) throw new Error(STOCK_GUEST_MESSAGE)
    return searchThumbnailStockPhotos(userId, data.thumbnailId, data.query)
  })

const stockKeepFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ thumbnailId, photo: stockPhotoSchema }))
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorForThumbnail(context.caller, data.thumbnailId)
    if (guest) throw new Error(STOCK_GUEST_MESSAGE)
    return keepThumbnailStockPhoto(userId, data.thumbnailId, data.photo)
  })

export function searchThumbnailPhotos(id: string, query: string) {
  return stockSearchFn({ data: { thumbnailId: id, query } })
}
export function keepThumbnailPhoto(id: string, photo: PexelsPhoto) {
  return stockKeepFn({
    data: {
      thumbnailId: id,
      photo: {
        pexelsId: photo.pexelsId,
        fileUrl: photo.fileUrl,
        pageUrl: photo.pageUrl,
        photographer: photo.photographer,
        photographerUrl: photo.photographerUrl,
      },
    },
  })
}

/** The tracked channels' newest videos for Preview's Home feed (Preview among tracked channels). */
const feedFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ thumbnailId }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForThumbnail(context.caller, data.thumbnailId)
    return trackedFeedForThumbnail(userId, data.thumbnailId)
  })

export function loadTrackedFeed(id: string): Promise<FeedVideo[]> {
  return feedFn({ data: { thumbnailId: id } })
}
