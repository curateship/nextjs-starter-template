import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "../error-message"
import {
  COLLECTION_NAME_REQUIRED_MESSAGE,
  COLLECTION_NAME_TAKEN_MESSAGE,
  COLLECTION_NOT_FOUND_MESSAGE,
} from "@/lib/video/media-collections"
import { CAROUSEL_NOT_FOUND_MESSAGE } from "@/lib/video/carousel-schema"
import { PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/projects"
import { adminGet, adminPost } from "@/server/guards"
import { editorGet, editorPost } from "@/server/video/editor-guards"
import { actorFor, actorForMedia, projectMediaIds, signedInActor } from "@/server/video/project-guests"
import {
  addMediaToOwnedCollection,
  createOwnedCollection,
  deleteOwnedCollection,
  listOwnedCollections,
  removeMediaFromOwnedCollection,
  renameOwnedCollection,
  type MediaCollectionSummary,
} from "@/server/video/media-collections"
import {
  attachMediaToScope,
  attachPastedMediaToProject,
  deleteMediaFromScope,
  findRepeatUploads as findRepeatUploadsQuery,
  listVideoMedia as listVideoMediaQuery,
  retryOwnedMediaPreparation,
  type MediaCollectionCounts,
  type MediaFileType,
  type MediaOrder,
  type MediaScope,
  type VideoMediaItem,
  type VideoMediaListResponse,
} from "@/server/video/media-list"
import { kickVideoMediaWorker } from "@/server/video/media-workers"
import { clipFootage, type ClipFootage } from "@/server/video/footage"

export type { MediaScope } from "@/server/video/media-list"

export type {
  ClipFootage,
  MediaCollectionCounts,
  MediaCollectionSummary,
  MediaFileType,
  MediaOrder,
  VideoMediaItem,
  VideoMediaListResponse,
}

/**
 * The studio's media endpoints: the library list with this app's extras
 * (playback proxies, filmstrips, collections) and the collection operations.
 * Only an admin may call them (`adminGet`/`adminPost`), and each admin sees
 * their own: a collection is one editor's shelf, not a site-wide fixture.
 */

const KNOWN_MESSAGES = new Set([
  COLLECTION_NAME_REQUIRED_MESSAGE,
  COLLECTION_NAME_TAKEN_MESSAGE,
  COLLECTION_NOT_FOUND_MESSAGE,
  PROJECT_NOT_FOUND_MESSAGE,
  CAROUSEL_NOT_FOUND_MESSAGE,
  "Media not found",
])

export function getVideoMediaErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (KNOWN_MESSAGES.has(message)) return message
  return describeAuthError(message) ?? "Something went wrong with your media. Check your connection and try again."
}

const mediaScopeSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("project"),
    id: z.string().min(1).max(36),
    // The video open in the editor, for "This video only".
    videoId: z.string().min(1).max(36).optional(),
  }),
  z.object({ type: z.literal("carousel"), id: z.string().min(1).max(36) }),
])

const listVideoMediaSchema = z
  .object({
    scope: mediaScopeSchema,
    page: z.number().int().optional(),
    pageSize: z.number().int().optional(),
    search: z.string().trim().max(120).default(""),
    fileType: z.enum(["image", "video", "audio"]).optional(),
    // Any of these; the Media panel's Type row can pick more than one.
    fileTypes: z.array(z.enum(["image", "video", "audio"])).max(3).optional(),
    withCounts: z.boolean().optional(),
    // Absent = no filter; null = "Uncollected"; an id = that collection.
    collectionId: z.string().min(1).max(36).nullish(),
    // Only the files of the scope's video (Media panel, "This video only").
    thisVideoOnly: z.boolean().optional(),
    // Newest upload first, or the order they were filmed in (Polish/14 Part 28).
    order: z.enum(["newest", "filmed"]).optional(),
  })

// The files about to go up, by name and size, to find ones already in the project.
const repeatUploadsSchema = z.object({
  projectId: z.string().min(1).max(36),
  files: z
    .array(z.object({ name: z.string().min(1).max(500), size: z.number().int().min(0) }))
    .min(1)
    .max(200),
})

const collectionIdSchema = z.object({
  collectionId: z.string().min(1).max(36),
})

const collectionNameSchema = z.object({
  name: z.string().min(1).max(200),
})

const renameSchema = collectionIdSchema.extend({
  name: z.string().min(1).max(200),
})

const membershipSchema = collectionIdSchema.extend({
  mediaIds: z.array(z.string().min(1).max(36)).min(1).max(100),
})

const attachMediaSchema = z.object({
  scope: mediaScopeSchema,
  mediaId: z.string().min(1).max(36),
})

const deleteMediaSchema = attachMediaSchema

// A timeline holds at most 50 lanes of 500 clips, but a paste is what one
// person selected, so a few hundred files is already far more than real use.
const pastedMediaSchema = z.object({
  projectId: z.string().min(1).max(36),
  mediaIds: z.array(z.string().min(1).max(36)).max(500),
})

// A guest sent from Project lists their own project's media and retries its
// preparation (`workspace/docs/video-project-guests.md`). The library, collections,
// adding from the library and deleting stay the signed-in person's.
const listVideoMediaFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(listVideoMediaSchema)
  .handler(async ({ data, context }) => {
    const { userId } =
      data.scope.type === "project"
        ? await actorFor(context.caller, data.scope.id)
        : signedInActor(context.caller)
    return listVideoMediaQuery({
      userId,
      page: data.page ?? 1,
      pageSize: data.pageSize ?? 24,
      search: data.search,
      fileType: data.fileType,
      fileTypes: data.fileTypes,
      collectionId: data.collectionId,
      thisVideoOnly: data.thisVideoOnly,
      scope: data.scope,
      withCounts: data.withCounts,
      order: data.order,
    })
  })

// A guest's uploads go into the same project, so they are checked the same way.
const repeatUploadsFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(repeatUploadsSchema)
  .handler(async ({ data, context }) => {
    const { userId } = await actorFor(context.caller, data.projectId)
    return findRepeatUploadsQuery(userId, data.projectId, data.files)
  })

const attachMediaFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(attachMediaSchema)
  .handler(async ({ data, context }) => {
    await attachMediaToScope(context.user.id, data.scope, data.mediaId)
  })

// A guest's copy comes from this same project, so nothing is added to it: a
// file it doesn't already hold is reported missing, as a deleted one is.
const attachPastedMediaFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(pastedMediaSchema)
  .handler(async ({ data, context }) => {
    const { userId, guest } = await actorFor(context.caller, data.projectId)
    if (guest) {
      const held = await projectMediaIds(data.projectId)
      return { missingMediaIds: [...new Set(data.mediaIds)].filter((mediaId) => !held.has(mediaId)) }
    }
    return attachPastedMediaToProject(userId, data.projectId, data.mediaIds)
  })

const deleteMediaFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(deleteMediaSchema)
  .handler(async ({ data, context }) => {
    await deleteMediaFromScope(context.user.id, data.scope, data.mediaId)
  })

const retryPreparationFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ mediaId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForMedia(context.caller, data.mediaId)
    await retryOwnedMediaPreparation(userId, data.mediaId)
    kickVideoMediaWorker()
  })

/** The most files one footage read asks about. */
export const CLIP_FOOTAGE_MAX = 200

// A guest reads the files of the project they were sent, which are the
// owner's, the same as the media list.
const clipFootageFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(
    z.object({
      projectId: z.string().min(1).max(36),
      // A read rides in the address, so the list is kept short enough for
      // one. A video with more different files than this is not real use.
      mediaIds: z.array(z.string().min(1).max(36)).max(CLIP_FOOTAGE_MAX),
    })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorFor(context.caller, data.projectId)
    return clipFootage(userId, data.mediaIds)
  })

const listCollectionsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    return listOwnedCollections(context.user.id)
  })

const createCollectionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(collectionNameSchema)
  .handler(async ({ data, context }) => {
    return createOwnedCollection(context.user.id, data.name)
  })

const renameCollectionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(renameSchema)
  .handler(async ({ data, context }) => {
    await renameOwnedCollection(context.user.id, data.collectionId, data.name)
  })

const deleteCollectionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(collectionIdSchema)
  .handler(async ({ data, context }) => {
    await deleteOwnedCollection(context.user.id, data.collectionId)
  })

const addToCollectionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(membershipSchema)
  .handler(async ({ data, context }) => {
    return addMediaToOwnedCollection(
      context.user.id,
      data.collectionId,
      data.mediaIds
    )
  })

const removeFromCollectionFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(membershipSchema)
  .handler(async ({ data, context }) => {
    return removeMediaFromOwnedCollection(
      context.user.id,
      data.collectionId,
      data.mediaIds
    )
  })

export function listVideoMedia({
  scope,
  page = 1,
  pageSize = 24,
  search,
  fileType,
  fileTypes,
  collectionId,
  thisVideoOnly,
  withCounts,
  order,
}: {
  scope: MediaScope
  page?: number
  pageSize?: number
  search?: string
  fileType?: MediaFileType
  fileTypes?: MediaFileType[]
  collectionId?: string | null
  thisVideoOnly?: boolean
  withCounts?: boolean
  order?: MediaOrder
}) {
  return listVideoMediaFn({
    data: {
      scope,
      page,
      pageSize,
      search,
      fileType,
      fileTypes,
      collectionId,
      thisVideoOnly,
      withCounts,
      order,
    },
  })
}

/** The names of these files that are already in the project with the same size (Polish/14 Part 29). */
export function findRepeatUploads(projectId: string, files: File[]) {
  return repeatUploadsFn({ data: { projectId, files: files.map((file) => ({ name: file.name, size: file.size })) } })
}

export function attachEditorMedia(scope: MediaScope, mediaId: string) {
  return attachMediaFn({ data: { scope, mediaId } })
}

/** Shelve the files pasted clips use; answers with the ones that are gone. */
export function attachPastedMedia(projectId: string, mediaIds: string[]) {
  return attachPastedMediaFn({ data: { projectId, mediaIds } })
}

export function deleteEditorMedia(scope: MediaScope, mediaId: string) {
  return deleteMediaFn({ data: { scope, mediaId } })
}

/** Queue a file's failed smooth copy and filmstrip to be made again. */
export function retryMediaPreparation(mediaId: string) {
  return retryPreparationFn({ data: { mediaId } })
}

/**
 * Each video file's frame rate and smooth-copy size a second, for the
 * video's frame rate and the Export popover's size guess.
 */
export function loadClipFootage(projectId: string, mediaIds: string[]) {
  return clipFootageFn({ data: { projectId, mediaIds } })
}

export function listMediaCollections() {
  return listCollectionsFn()
}

export function createMediaCollection(name: string) {
  return createCollectionFn({ data: { name } })
}

export function renameMediaCollection(collectionId: string, name: string) {
  return renameCollectionFn({ data: { collectionId, name } })
}

export function deleteMediaCollection(collectionId: string) {
  return deleteCollectionFn({ data: { collectionId } })
}

export function addMediaToCollection(collectionId: string, mediaIds: string[]) {
  return addToCollectionFn({ data: { collectionId, mediaIds } })
}

export function removeMediaFromCollection(
  collectionId: string,
  mediaIds: string[]
) {
  return removeFromCollectionFn({ data: { collectionId, mediaIds } })
}
