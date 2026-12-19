import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { ANGLES_COMPLETE_MESSAGE } from "@/lib/video/actor-angles"
import { isProjectSpendLimitMessage } from "@/lib/video/project-spend"
import { describeAuthError } from "@/lib/api/error-message"
import {
  ACTOR_IMAGE_MODEL_IDS,
  ACTOR_IMAGE_MODELS,
  DEFAULT_IMAGE_MODEL,
  MAIN_PICTURE_REMOVE_MESSAGE,
  MAX_SHEET_LABEL_LENGTH,
  SHEET_DUPLICATE_MESSAGE,
  SHEET_FULL_MESSAGE,
  SHEET_PICTURE_NOT_FOUND_MESSAGE,
} from "@/lib/video/asset-factories"
import { adminGet, adminPost } from "@/server/guards"
import type {
  ActorItem,
  ActorPayload,
  ActorSheetPicture,
} from "@/server/video/asset-factories/actors"

export { ACTOR_IMAGE_MODELS as IMAGE_MODELS, DEFAULT_IMAGE_MODEL }
export type { ActorItem, ActorPayload, ActorSheetPicture }

const payloadSchema = z.object({
  name: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(5000),
  model: z.enum(ACTOR_IMAGE_MODEL_IDS),
  status: z.enum(["active", "inactive"]),
  tags: z.string().max(1000),
  referenceMediaId: z.string().min(1).max(36).nullable().optional(),
  referenceMediaUrl: z.string().url().max(2048).nullable().optional(),
  lookProjectId: z.string().min(1).max(36).nullable().optional(),
  spendVideoId: z.string().min(1).max(36).nullable().optional(),
  voiceId: z.string().trim().min(1).max(100).nullable().optional(),
})
const idSchema = z.object({ actorId: z.string().min(1).max(36) })
const updateSchema = idSchema.extend(payloadSchema.shape)
const idsSchema = z.object({
  actorIds: z.array(z.string().min(1).max(36)).min(1).max(100),
})
const labelSchema = z.string().max(MAX_SHEET_LABEL_LENGTH).nullable()
const pictureIdSchema = z.object({ pictureId: z.string().min(1).max(36) })

export function getActorErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message.startsWith("Google ") || message.startsWith("OpenAI ")) return message
  if (isProjectSpendLimitMessage(message)) return message
  if (
    [
      "Actor not found",
      "Project not found",
      "Actor name is required",
      "Prompt is required",
      "Reference media must be an image",
      "Add a Google Gemini key in Settings first",
      "Add an OpenAI key in Settings first",
      "Wait for this actor's video generation to finish",
      "Media not found",
      MAIN_PICTURE_REMOVE_MESSAGE,
      SHEET_PICTURE_NOT_FOUND_MESSAGE,
      SHEET_DUPLICATE_MESSAGE,
      SHEET_FULL_MESSAGE,
      ANGLES_COMPLETE_MESSAGE,
    ].includes(message)
  ) return message
  if (message.includes("AI_LIMIT_REACHED")) return "Your monthly AI allowance is used up."
  return describeAuthError(message) ?? "Something went wrong with the actor. Check your connection and try again."
}

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(({ context }) => import("@/server/video/asset-factories/actors").then((m) => m.listActors(context.user.id)))

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(payloadSchema)
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.createActor(context.user.id, data)))

const updateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(updateSchema.extend({ regenerate: z.boolean() }))
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.updateActor(context.user.id, data.actorId, data, data.regenerate)))

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsSchema)
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.deleteActors(context.user.id, data.actorIds)))

export function listActors() { return listFn() }
export function createActor(payload: ActorPayload) { return createFn({ data: payload }) }
export function updateActor(actorId: string, payload: ActorPayload, regenerate = false) {
  return updateFn({ data: { actorId, ...payload, regenerate } })
}
export function deleteActors(actorIds: string[]) { return deleteFn({ data: { actorIds } }) }

const addPictureFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idSchema.extend({ mediaUrl: z.string().url().max(2048), label: labelSchema }))
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.addSheetPicture(context.user.id, data.actorId, data)))

const labelPictureFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(pictureIdSchema.extend({ label: labelSchema }))
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.labelSheetPicture(context.user.id, data.pictureId, data.label)))

const mainPictureFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(pictureIdSchema)
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.makeMainSheetPicture(context.user.id, data.pictureId)))

// An actor's missing angles (actors.md, "Missing angles"): its left and right side, priced on the button.
const anglesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ actorId: z.string().min(1).max(36), spendVideoId: z.string().min(1).max(36).nullable() }))
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.makeMissingAngles(context.user.id, data.actorId, data.spendVideoId)))

const removePictureFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(pictureIdSchema)
  .handler(({ data, context }) => import("@/server/video/asset-factories/actors").then((m) => m.removeSheetPicture(context.user.id, data.pictureId)))

/** Each returns the actor with its sheet as it now stands. */
export function addSheetPicture(actorId: string, mediaUrl: string, label: string | null = null) {
  return addPictureFn({ data: { actorId, mediaUrl, label } })
}
export function labelSheetPicture(pictureId: string, label: string | null) {
  return labelPictureFn({ data: { pictureId, label } })
}
export function makeMainSheetPicture(pictureId: string) { return mainPictureFn({ data: { pictureId } }) }
export function removeSheetPicture(pictureId: string) { return removePictureFn({ data: { pictureId } }) }
export function makeMissingAngles(actorId: string, spendVideoId: string | null = null) {
  return anglesFn({ data: { actorId, spendVideoId } })
}
