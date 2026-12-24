import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { editorGet } from "@/server/video/editor-guards"

/** How many emoji one read asks for. */
export const EMOJI_DRAWINGS_MAX = 50

const loadDrawingsFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .inputValidator(z.object({ emoji: z.array(z.string().min(1).max(40)).min(1).max(EMOJI_DRAWINGS_MAX) }))
  .handler(async ({ data }): Promise<Record<string, string | null>> => {
    // Loaded here, never at the top: it reads files, which must not reach the browser's bundle.
    const { emojiDrawing } = await import("@/server/video/emoji-drawings")
    return Object.fromEntries(data.emoji.map((emoji) => [emoji, emojiDrawing(emoji)]))
  })

/** The picture the export draws for each of these emoji, null for one it has none of. */
export function loadEmojiDrawings(emoji: string[]) {
  return loadDrawingsFn({ data: { emoji } })
}
