import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { AI_KEY_MISSING_MESSAGES } from "@/lib/video/ai-providers"
import { PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/projects"
import { isProjectSpendLimitMessage } from "@/lib/video/project-spend"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import { TEMPLATE_SECTION_NAME_MAX, TEMPLATE_SECTION_TEXT_MAX, TEMPLATE_SECTIONS_MAX } from "@/lib/social/youtube/options"
import { NOTHING_SAID_MESSAGE, VIDEO_DESCRIPTION_STORE_MAX } from "@/lib/video/video-description"
import { adminGet, adminPost } from "@/server/guards"
import { listYoutubeTemplates, type YoutubeTemplateRow } from "@/server/social/youtube/templates"
import { editorGet, editorPost } from "@/server/video/editor-guards"
import { actorForVideo } from "@/server/video/project-guests"
import { readVideoDescription, saveVideoDescription, writeDescriptionSections } from "@/server/video/video-description"

/**
 * A video's YouTube description from the Description tab of the editor's
 * Subtitles panel (`workspace/docs/youtube-description.md`). Reading and saving work for a guest sent
 * from Project, as the rest of the editor does; the templates and Write with
 * AI are the owner's, since a guest uses no AI.
 */

const id = z.string().min(1).max(36)

const readFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ videoId: id }))
  .handler(async ({ data, context }): Promise<string> => {
    const { userId } = await actorForVideo(context.caller, data.videoId)
    return readVideoDescription(userId, data.videoId)
  })

/** The description's words as last saved; empty until written. */
export function loadDescription(videoId: string) {
  return readFn({ data: { videoId } })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(z.object({ videoId: id, description: z.string().max(VIDEO_DESCRIPTION_STORE_MAX + 100) }))
  .handler(async ({ data, context }) => {
    const { userId } = await actorForVideo(context.caller, data.videoId)
    await saveVideoDescription(userId, data.videoId, data.description)
  })

/** Keeps the description's words, as typed. */
export function saveDescription(videoId: string, description: string) {
  return saveFn({ data: { videoId, description } })
}

const templatesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ projectId: id }))
  .handler(async ({ data, context }): Promise<YoutubeTemplateRow[]> => listYoutubeTemplates(context.user.id, data.projectId))

/** The project's description templates, the same ones Promo's New post lists. */
export function loadDescriptionTemplates(projectId: string) {
  return templatesFn({ data: { projectId } })
}

const writeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      videoId: id,
      sections: z
        .array(z.object({ name: z.string().max(TEMPLATE_SECTION_NAME_MAX + 20), note: z.string().max(TEMPLATE_SECTION_TEXT_MAX + 100) }))
        .min(1)
        .max(TEMPLATE_SECTIONS_MAX),
    })
  )
  .handler(async ({ data, context }) => writeDescriptionSections(context.user.id, data))

/** The writer's words for each "AI writes it" section, from what is said in the video. */
export function writeDescriptionParts(videoId: string, sections: Array<{ name: string; note: string }>) {
  return writeFn({ data: { videoId, sections } })
}

/** What to tell a person whose description could not be saved or written. */
export function getDescriptionErrorMessage(error: unknown, fallback = "The description could not be saved. Try again.") {
  const message = error instanceof Error ? error.message : ""
  if ([NOTHING_SAID_MESSAGE, VIDEO_NOT_FOUND_MESSAGE, PROJECT_NOT_FOUND_MESSAGE].includes(message)) return message
  if (isProjectSpendLimitMessage(message)) return message
  if (AI_KEY_MISSING_MESSAGES.has(message)) return message
  return fallback
}
