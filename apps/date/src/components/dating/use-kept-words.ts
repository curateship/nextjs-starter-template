import * as React from "react"

/**
 * Words typed in a field but not saved yet, by name (part 5 of task
 * "features/13"). Every field with the same name shows the same words, so half
 * an answer is on both tabs that ask for it, and there again after another lead
 * was open. A browser that blocks its storage loses them only on a reload.
 */

const typed = new Map<string, string>()
const watching = new Set<() => void>()

function watch(changed: () => void) {
  watching.add(changed)
  return () => void watching.delete(changed)
}

function read(name: string): string | null {
  const words = typed.get(name)
  if (words !== undefined) return words
  try {
    return window.sessionStorage.getItem(name)
  } catch {
    return null
  }
}

function keep(name: string, words: string | null) {
  try {
    if (words === null) window.sessionStorage.removeItem(name)
    else window.sessionStorage.setItem(name, words)
  } catch {
    // Storage is blocked or full.
  }
  if (words === null) typed.delete(name)
  else typed.set(name, words)
  watching.forEach((changed) => changed())
}

/** The words, `saved` until something is typed, and what changes them: null once they are saved. */
export function useKeptWords(name: string, saved: string): [string, (words: string | null) => void] {
  const words = React.useSyncExternalStore(
    watch,
    () => read(name),
    () => null
  )
  const change = React.useCallback((next: string | null) => keep(name, next), [name])
  return [words ?? saved, change]
}
