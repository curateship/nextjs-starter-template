import * as React from "react"

import { loadProjectPictures } from "@/lib/api/social/projects"
import { NO_PICTURE, type RecordPicture } from "@/lib/content-app/record-picture"

/**
 * Every project's picture, read once per page and shared by the places that
 * name a project from another part of Content: the pickers, the Overview's
 * rows and the Editors and Research tables
 * (`workspace/docs/project-and-flow-pictures.md`). Their own lists come
 * from many tables, and the picture lives only on the project, so they look
 * it up here by the project's id instead of each reading it again.
 */

let pictures: ReadonlyMap<string, RecordPicture> | null = null
let reading: Promise<void> | null = null
const listeners = new Set<() => void>()

function tell() {
  for (const listener of listeners) listener()
}

function read() {
  reading ??= loadProjectPictures()
    .then((rows) => {
      pictures = new Map(rows.map((row) => [row.id, row.picture]))
      tell()
    })
    // A failed read leaves the letter tiles in place; the next page asks again.
    .catch(() => undefined)
    .finally(() => {
      reading = null
    })
  return reading
}

/** Reads every picture again, after one is changed, so every name shows the new one. */
export function refreshProjectPictures() {
  if (pictures === null && listeners.size === 0) return Promise.resolve()
  // A read already on its way may have left before the change, so a new one goes.
  reading = null
  return read()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (pictures === null) void read()
  return () => {
    listeners.delete(listener)
  }
}

const snapshot = () => pictures
const serverSnapshot = () => null

/**
 * The project's picture by its id, or none (the letter tile) until every
 * picture is read and for a project made since. Callers leave the tile out
 * for No project themselves.
 */
export function useProjectPicture(projectId: string): RecordPicture {
  const all = React.useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  return all?.get(projectId) ?? NO_PICTURE
}
