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
