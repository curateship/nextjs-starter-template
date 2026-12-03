import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { createErrorMessage } from "@/lib/api/error-message"
import type { CarouselDraftDetails, VideoDraftDetails } from "@/lib/content-app/draft-details"
import { CAROUSEL_NOT_FOUND_MESSAGE } from "@/lib/video/carousel-schema"
import { PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/projects"
import { VIDEO_NOT_FOUND_MESSAGE } from "@/lib/video/project-videos"
import { isAdmin } from "@/server/auth/security"
import { readCarouselDraftDetails, readVideoDraftDetails } from "@/server/content-app/draft-details"
import { adminGet } from "@/server/guards"
import { editorGet } from "@/server/video/editor-guards"
import { actorForVideo } from "@/server/video/project-guests"

/**
 * A draft's right panel, on a project's Content tab and in its editor
 * (`workspace/docs/draft-panel.md`). A guest sent from Project reads a video
 * in their project from the editor; a carousel's panel is the owner's.
 */

const id = z.string().min(1).max(36)

export const getDraftDetailsErrorMessage = createErrorMessage(
  {
    [VIDEO_NOT_FOUND_MESSAGE]: "That video is not there any more. Reload the page.",
    [CAROUSEL_NOT_FOUND_MESSAGE]: "That carousel is not there any more. Reload the page.",
    [PROJECT_NOT_FOUND_MESSAGE]: "That video is not there any more. Reload the page.",
  },
  "This draft's details could not be read. Try again."
)

const videoDetailsFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ videoId: id, withSaved: z.boolean() }))
  .handler(async ({ data, context }): Promise<VideoDraftDetails> => {
    const { userId, guest } = await actorForVideo(context.caller, data.videoId)
    const { user } = context.caller
    return readVideoDraftDetails(
      { userId, guest: guest !== null, admin: Boolean(user && isAdmin(user)) && context.caller.guests.length === 0 },
      data.videoId,
      // A guest only ever reads from the editor, which has the timeline open.
      { withSaved: data.withSaved && guest === null }
    )
  })

const carouselDetailsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ carouselId: id }))
  .handler(async ({ data, context }): Promise<CarouselDraftDetails> =>
    readCarouselDraftDetails({ userId: context.user.id, guest: false, admin: true }, data.carouselId)
  )

/** A video draft's panel. `withSaved` is for the Content tab, which has no editor open. */
export function loadVideoDraftDetails(videoId: string, withSaved: boolean) {
  return videoDetailsFn({ data: { videoId, withSaved } })
}

export function loadCarouselDraftDetails(carouselId: string) {
  return carouselDetailsFn({ data: { carouselId } })
}
