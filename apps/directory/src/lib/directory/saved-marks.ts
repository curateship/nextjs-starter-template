import * as React from "react"

import { loadSavedHere } from "@/lib/api/directory/saves"
import { SAVED_IDS_PER_READ } from "@/lib/directory/saved-marks-limit"

/**
 * Which of the listings, properties, people and City tracker places on the page this visitor has saved
 * (task polish/21, Part 16).
 *
 * A public page is kept ready-made for everybody, so nobody's saves are ever
 * part of it: every bookmark is drawn empty, and the browser asks afterwards.
 * Bookmarks that appear together ask in one go, and ones added later, by
 * paging or a map's pin, ask when they appear. After an answer that nobody is
 * signed in, nothing more is asked until every bookmark has left the screen,
 * as they do on the way to signing in.
 */
const saved = new Set<string>()
const watching = new Set<() => void>()
/** Ids to ask about in the next question. */
const waiting = new Set<string>()
/** Ids ticked or unticked since they were last asked about, so a slower answer never undoes the tick. */
const changed = new Set<string>()
let signedOut = false

function mark(id: string, isSaved: boolean) {
  if (saved.has(id) === isSaved) return
  if (isSaved) saved.add(id)
  else saved.delete(id)
  for (const tell of watching) tell()
}

function askAboutWaiting() {
  const ids = [...waiting]
  waiting.clear()
  for (let from = 0; from < ids.length; from += SAVED_IDS_PER_READ) {
    const asked = ids.slice(from, from + SAVED_IDS_PER_READ)
    for (const id of asked) changed.delete(id)
    loadSavedHere(asked)
      .then((found) => {
        signedOut = found === null
        for (const id of asked) if (!changed.has(id)) mark(id, found?.includes(id) ?? false)
      })
      // A bookmark is an extra. One that could not be read stays as it was.
      .catch(() => undefined)
  }
}

function ask(id: string) {
  if (signedOut) return
  if (!waiting.size) setTimeout(askAboutWaiting)
  waiting.add(id)
}

function watch(tell: () => void) {
  watching.add(tell)
  return () => {
    watching.delete(tell)
    if (!watching.size) signedOut = false
  }
}

/** What a save menu has just learned about one thing. Every bookmark for it on the page follows. */
export function setSavedMark(id: string, isSaved: boolean) {
  signedOut = false
  changed.add(id)
  mark(id, isSaved)
}

/** Whether this visitor has saved it. False until the page has asked. */
export function useSavedMark(id: string) {
  React.useEffect(() => ask(id), [id])
  return React.useSyncExternalStore(
    watch,
    () => saved.has(id),
    () => false
  )
}
