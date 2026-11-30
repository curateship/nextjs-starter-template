import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { describeAuthError } from "../error-message"
import { CAROUSEL_FOOTER_MAX, carouselLookSchema } from "@/lib/video/carousel-look"
import { CAROUSEL_PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/carousel-projects"
import { adminGet, adminPost } from "@/server/guards"
import {
  getOwnedCarouselProjectItem,
  saveCarouselProjectSettings,
  type CarouselProjectItem,
} from "@/server/video/carousel-projects"

/**
 * What a project's carousel side holds for all its carousels: the look a new
 * carousel starts with and the caption footer
 * (`workspace/docs/carousel-project-carousels.md`). The carousels in it are in
 * `carousels.ts`. Every one carries the owner's id from the session, never
 * from the request.
 */

export type { CarouselProjectItem }

export function getCarouselProjectErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message === CAROUSEL_PROJECT_NOT_FOUND_MESSAGE) return message
  return describeAuthError(message) ?? "The project's carousel look could not be read or saved. Try again."
}

const projectIdSchema = z.object({ projectId: z.string().min(1).max(36) })

const readFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(projectIdSchema)
  .handler(({ data, context }) => getOwnedCarouselProjectItem(context.user.id, data.projectId))

const settingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(projectIdSchema.extend({ look: carouselLookSchema, captionFooter: z.string().max(CAROUSEL_FOOTER_MAX) }))
  .handler(({ data, context }) => saveCarouselProjectSettings(context.user.id, data.projectId, data))

/** The project's carousel look and caption footer, for the ⋮'s Carousels tab. */
export function loadCarouselLook(projectId: string) {
  return readFn({ data: { projectId } })
}

/** Saves the project's carousel look and caption footer together. */
export function saveCarouselLook(projectId: string, settings: { look: z.infer<typeof carouselLookSchema>; captionFooter: string }) {
  return settingsFn({ data: { projectId, ...settings } })
}
