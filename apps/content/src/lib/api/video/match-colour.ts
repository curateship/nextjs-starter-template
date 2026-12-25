import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  MAX_CLIP_BRIGHTNESS,
  MAX_CLIP_CONTRAST,
  MAX_CLIP_SATURATION,
  MAX_CLIP_WARMTH,
  MIN_CLIP_BRIGHTNESS,
  MIN_CLIP_CONTRAST,
  MIN_CLIP_SATURATION,
  MIN_CLIP_WARMTH,
} from "@/lib/video/clip-colour"
import { FILM_LOOK_IDS } from "@/lib/video/film-looks"
import { MATCH_BUSY_MESSAGE, MATCH_FAILED_MESSAGE, MAX_MATCH_FILES, MAX_MATCH_STRETCHES } from "@/lib/video/match-colour"
import { editorPost } from "@/server/video/editor-guards"
import { MatchFileError, matchColours } from "@/server/video/match-colour"
import { actorForMedia } from "@/server/video/project-guests"

/**
 * Match others to this (`workspace/docs/match-colour.md`). Sent the stretches
 * as they are on screen, since the editor may not have saved them yet. A guest
 * sent from Project is answered for their project's files, as Split at scene
 * changes is.
 */

const ms = z.number().nonnegative().finite()
const file = z.object({
  mediaId: z.string().min(1).max(36),
  stretches: z.array(z.object({ fromMs: ms, toMs: ms }).refine((one) => one.toMs > one.fromMs)).min(1).max(MAX_MATCH_STRETCHES),
})

export type MatchColourInput = z.infer<typeof matchInput>
const matchInput = z.object({
  good: file.extend({
    colour: z.object({
      brightness: z.number().min(MIN_CLIP_BRIGHTNESS).max(MAX_CLIP_BRIGHTNESS),
      contrast: z.number().min(MIN_CLIP_CONTRAST).max(MAX_CLIP_CONTRAST),
      saturation: z.number().min(MIN_CLIP_SATURATION).max(MAX_CLIP_SATURATION),
      warmth: z.number().min(MIN_CLIP_WARMTH).max(MAX_CLIP_WARMTH),
    }),
    look: z.enum(FILM_LOOK_IDS).nullable(),
  }),
  files: z.array(file).min(1).max(MAX_MATCH_FILES),
})

const matchFn = createServerFn({ method: "POST" })
  .middleware([editorPost])
  .inputValidator(matchInput)
  .handler(async ({ data, context }) => {
    // One owner for the whole match: every file is then read as that person's, or not at all.
    const { userId } = await actorForMedia(context.caller, data.good.mediaId)
    for (const { mediaId } of data.files) {
      if ((await actorForMedia(context.caller, mediaId)).userId !== userId) throw new Error(MATCH_FAILED_MESSAGE)
    }
    try {
      return { colours: await matchColours({ userId, ...data }), said: null }
    } catch (error) {
      // A file that stops the match is named, so its sentence goes back whole.
      if (error instanceof MatchFileError || (error instanceof Error && error.message === MATCH_BUSY_MESSAGE)) {
        return { colours: null, said: error.message }
      }
      throw error
    }
  })

/** The four numbers for each file, or the sentence that says why there are none. */
export function matchFileColours(input: MatchColourInput) {
  return matchFn({ data: input })
}
