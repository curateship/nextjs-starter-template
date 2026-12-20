import { createServerFn } from "@tanstack/react-start"

import { wordsToAvoidSchema, type WordsToAvoid } from "@/lib/video/words-to-avoid"
import { adminPost } from "@/server/guards"
import { editorGet } from "@/server/video/editor-guards"
import { getWordsToAvoid, saveWordsToAvoid } from "@/server/video/words-to-avoid"

/**
 * The words to avoid (`workspace/docs/words-to-avoid.md`). A guest in the
 * editor reads them, so the same marks show; only an admin changes the list.
 */

const loadFn = createServerFn({ method: "GET" })
  .middleware([editorGet])
  .handler(async () => getWordsToAvoid())

export function loadWordsToAvoid(): Promise<WordsToAvoid> {
  return loadFn()
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(wordsToAvoidSchema)
  .handler(async ({ data }) => saveWordsToAvoid(data))

export function saveWordsToAvoidList(list: WordsToAvoid) {
  return saveFn({ data: list })
}
