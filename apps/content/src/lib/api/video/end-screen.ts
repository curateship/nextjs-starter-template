import { createServerFn } from "@tanstack/react-start"

import { endScreenBackdropSchema, type EndScreenBackdrop } from "@/lib/video/end-screen-backdrop"
import { adminGet, adminPost } from "@/server/guards"
import { getEndScreenWords, saveEndScreenWords } from "@/server/video/end-screen-words"

/**
 * The words the next video's end screen backdrop starts with
 * (`workspace/docs/youtube/end-screen.md`). The backdrop itself lives on the
 * timeline and goes out with the editor's saves.
 */

const loadWordsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async () => getEndScreenWords())

export function loadEndScreenWords(): Promise<EndScreenBackdrop> {
  return loadWordsFn()
}

const saveWordsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(endScreenBackdropSchema)
  .handler(async ({ data }) => saveEndScreenWords(data))

export function saveEndScreenWordsSetting(words: EndScreenBackdrop) {
  return saveWordsFn({ data: words })
}
