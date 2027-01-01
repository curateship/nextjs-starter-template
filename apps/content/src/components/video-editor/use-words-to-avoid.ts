import * as React from "react"

import { loadWordsToAvoid } from "@/lib/api/video/words-to-avoid"
import { wordFinder, type WordsToAvoid } from "@/lib/video/words-to-avoid"

/**
 * The words to avoid (`workspace/docs/words-to-avoid.md`), read once per page
 * and held, so every place that marks them and the setting in the ⋮ agree, and a
 * change there shows at once. Nothing is marked until the read lands, or when
 * it fails, as the marks only tell.
 */

const NONE: WordsToAvoid = { words: [], anyYear: false }

let held: WordsToAvoid | null = null
let reading: Promise<void> | null = null
const listeners = new Set<() => void>()

export function heldWordsToAvoid() {
  return held
}

export function holdWordsToAvoid(list: WordsToAvoid) {
  held = list
  listeners.forEach((listener) => listener())
}

function readOnce() {
  if (held) return
  reading ??= loadWordsToAvoid()
    .then((list) => {
      if (!held) holdWordsToAvoid(list)
    })
    .catch(() => {})
    .finally(() => {
      reading = null
    })
}

export function useWordsToAvoid(): WordsToAvoid {
  const list = React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => held ?? NONE,
    () => NONE
  )
  React.useEffect(readOnce, [])
  return list
}

/** The words to avoid in one piece of text. */
export function useWordsFound(text: string): string[] {
  const list = useWordsToAvoid()
  const find = React.useMemo(() => wordFinder(list), [list])
  return React.useMemo(() => find(text), [find, text])
}
