import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { SCENE_MESSAGES, SCENES_FAILED_MESSAGE } from "@/lib/video/scene-splits"
import { editorPost } from "@/server/video/editor-guards"
import { actorForMedia } from "@/server/video/project-guests"
import { findSceneChanges } from "@/server/video/scene-splits"

/**
 * Split at scene changes, in a video clip's right-click menu
 * (`workspace/docs/scene-splits.md`). Sent the clip as it is on screen, since
 * the editor may not have saved it yet. A guest sent from Project is answered
 * for their project's files, as a clip's Steady switch is.
 */
const findFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(
    z.object({
      mediaId: z.string().min(1).max(36),
      fromMs: z.number().nonnegative().finite(),
      // Any length passes here, so one over two hours hears the server's own sentence for it.
      lengthMs: z.number().positive().finite(),
    })
  )
  .handler(async ({ data, context }) => {
    const { userId } = await actorForMedia(context.caller, data.mediaId)
    return { footageMs: await findSceneChanges({ userId, ...data }) }
  })

/** Where the clip's footage cuts, in ms from its trim start. */
export function findClipScenes(mediaId: string, fromMs: number, lengthMs: number) {
  return findFn({ data: { mediaId, fromMs, lengthMs } })
}

export function getSceneErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return SCENE_MESSAGES.includes(message) ? message : SCENES_FAILED_MESSAGE
}
