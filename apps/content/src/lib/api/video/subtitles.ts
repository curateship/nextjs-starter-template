import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { subtitleCheckSchema, type SubtitleCheck } from "@/lib/video/subtitle-check"
import { adminGet, adminPost } from "@/server/guards"
import { editorGet } from "@/server/video/editor-guards"
import { actorForVideo } from "@/server/video/project-guests"
import { getSubtitleCheck, saveSubtitleCheck } from "@/server/video/subtitle-check"
import { subtitleExportFor, type SubtitleExport } from "@/server/video/subtitle-exports"

/**
 * A video's subtitles from outside the editor (`workspace/docs/subtitles.md`),
 * and the subtitle check's numbers. The lines themselves live in the
 * editor's store and go out with its saves.
 */

const loadCheckFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async () => getSubtitleCheck())

export function loadSubtitleCheck(): Promise<SubtitleCheck> {
  return loadCheckFn()
}

const saveCheckFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(subtitleCheckSchema)
  .handler(async ({ data }) => saveSubtitleCheck(data))

export function saveSubtitleCheckSetting(check: SubtitleCheck) {
  return saveCheckFn({ data: check })
}

const exportFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(
    z.object({
      videoId: z.string().min(1).max(36),
      exportId: z.string().min(1).max(36).nullable(),
    })
  )
  .handler(async ({ data, context }) => {
    // A guest sent from Project reads the owner's video and exports, as the editor does.
    const { userId } = await actorForVideo(context.caller, data.videoId)
    return subtitleExportFor(userId, data.videoId, data.exportId)
  })

/**
 * Which part of the video an export drew, so a subtitle file and timestamps
 * fit it: the newest finished export's, or the one named.
 */
export function loadSubtitleExport(videoId: string, exportId: string | null = null): Promise<SubtitleExport> {
  return exportFn({ data: { videoId, exportId } })
}

export type { SubtitleExport }
