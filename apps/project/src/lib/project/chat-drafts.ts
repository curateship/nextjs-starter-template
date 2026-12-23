import * as React from "react"

import type { LinkChoice } from "@/lib/api/project/chat"

/**
 * The words in a chat's box, and the tasks and notes picked from its # list.
 * Tags are read from the words. `sending` lives here too, so a chat opened
 * again while its message is on the way can't send it twice.
 */
export type ChatDraft = { text: string; links: LinkChoice[]; sending: boolean }

const EMPTY: ChatDraft = { text: "", links: [], sending: false }

/**
 * Messages not sent yet, one per chat and person, so opening another task or
 * closing the chat loses nothing. Only in this browser tab: a reload starts
 * empty, and nothing is kept on the server.
 */
const drafts = new Map<string, ChatDraft>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** A chat's draft and the way to change it, which works after the chat has closed: a message may be sent by then. */
export function useChatDraft(key: string) {
  const draft = React.useSyncExternalStore(
    subscribe,
    () => drafts.get(key) ?? EMPTY,
    () => EMPTY
  )
  const change = React.useCallback(
    (next: (was: ChatDraft) => ChatDraft) => {
      const value = next(drafts.get(key) ?? EMPTY)
      if (value.text || value.links.length || value.sending) drafts.set(key, value)
      else drafts.delete(key)
      for (const listener of listeners) listener()
    },
    [key]
  )
  return [draft, change] as const
}
