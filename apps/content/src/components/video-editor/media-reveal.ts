import * as React from "react"

import type { MediaType } from "@/lib/video/media-saved-views"

/**
 * Show in Media (Polish/14 Part 27): the clip menu asks for a file, the editor
 * opens the Media panel, and the panel finds the file, scrolls to it and
 * marks it. A request outside editor state, because the panel may not be on
 * screen when it is asked: it waits here until the panel finishes it.
 */
export type RevealRequest = { mediaId: string; type: MediaType }

let current: RevealRequest | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function revealInMedia(mediaId: string, type: MediaType) {
  current = { mediaId, type }
  emit()
}

/** Found, or given up on: nothing waits any more. */
export function finishReveal(request: RevealRequest) {
  if (current !== request) return
  current = null
  emit()
}

/** The file waiting to be shown, each ask its own object so asking twice shows it twice. */
export function useRevealRequest() {
  return React.useSyncExternalStore(subscribe, () => current, () => null)
}
