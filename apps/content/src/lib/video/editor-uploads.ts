import * as React from "react"

import { useQueuedUploads } from "@/lib/media/upload-queue"

/** The tag the editor's Media panel puts on a file it sends, so the panel shows its own project's uploads and no one else's. */
export function editorUploadTag(projectId: string) {
  return `video-editor:${projectId}`
}

/** The uploads the editor's Media panel sent for this project and still going up. */
export function useEditorUploads(projectId: string) {
  const uploads = useQueuedUploads()
  return React.useMemo(
    () => uploads.filter((upload) => upload.tag === editorUploadTag(projectId)),
    [uploads, projectId]
  )
}

// Kept outside the panel: a file that lands after the editor was closed and
// opened again joins the project in the old panel's code, and the new panel
// still has to hear it so the file shows in place of its row.
const landedCounts = new Map<string, number>()
const landedListeners = new Set<() => void>()

/** Says a file the panel sent has joined its project. */
export function editorUploadLanded(projectId: string) {
  landedCounts.set(projectId, (landedCounts.get(projectId) ?? 0) + 1)
  for (const listener of landedListeners) listener()
}

/** How many files sent for this project have joined it in this tab; it moves each time one lands, to load the panel again. */
export function useEditorUploadsLanded(projectId: string) {
  return React.useSyncExternalStore(
    (listener) => {
      landedListeners.add(listener)
      return () => landedListeners.delete(listener)
    },
    () => landedCounts.get(projectId) ?? 0,
    () => 0
  )
}

/** A file picked with others, waiting for the one before it to land before it goes up. */
export type WaitingUpload = { id: string; name: string; file: File }

// Kept outside the panel, as the landed counts are: the files go up one after another from the panel's
// own loop, which keeps going after the editor closes, so a panel opened again still lists what waits.
const waitingUploads = new Map<string, WaitingUpload[]>()
const waitingListeners = new Set<() => void>()
const NO_WAITING: WaitingUpload[] = []
let nextWaitingId = 1

function setWaiting(projectId: string, next: WaitingUpload[]) {
  if (next.length) waitingUploads.set(projectId, next)
  else waitingUploads.delete(projectId)
  for (const listener of waitingListeners) listener()
}

/**
 * Puts the picked files in line for this project's Media panel (Misc 4, Tyler,
 * 5 Dec 2026: "If I select more than 1 file to upload ... It should list a
 * list of files waiting in queue"). Answers them in the order they go up.
 */
export function lineUpEditorUploads(projectId: string, files: File[]): WaitingUpload[] {
  const added = files.map((file) => ({ id: `waiting-${nextWaitingId++}`, name: file.name, file }))
  setWaiting(projectId, [...(waitingUploads.get(projectId) ?? []), ...added])
  return added
}

/** Takes a file out of line as its turn comes. False when it was taken out of line by hand first. */
export function startEditorUpload(projectId: string, id: string): boolean {
  const line = waitingUploads.get(projectId) ?? []
  if (!line.some((upload) => upload.id === id)) return false
  setWaiting(projectId, line.filter((upload) => upload.id !== id))
  return true
}

/** Takes a waiting file out of line before it starts, so it never goes up. */
export function dropEditorUpload(projectId: string, id: string) {
  setWaiting(projectId, (waitingUploads.get(projectId) ?? []).filter((upload) => upload.id !== id))
}

/** The files waiting their turn for this project, oldest first. */
export function useEditorUploadsWaiting(projectId: string): WaitingUpload[] {
  return React.useSyncExternalStore(
    (listener) => {
      waitingListeners.add(listener)
      return () => waitingListeners.delete(listener)
    },
    () => waitingUploads.get(projectId) ?? NO_WAITING,
    () => NO_WAITING
  )
}
