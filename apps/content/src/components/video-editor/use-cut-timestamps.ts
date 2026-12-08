import * as React from "react"

import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { changeDescription } from "@/components/video-editor/subtitles-description"
import { getDescriptionErrorMessage } from "@/lib/api/video/video-description"
import { showErrorToast } from "@/lib/toast/error-toast"
import { previewOf } from "@/lib/video/clip-preview"
import { followTimestamps } from "@/lib/video/timestamps-follow"

/**
 * Keeps the description's Timestamps on their moments of the footage
 * (`workspace/docs/timestamps.md`): after every finished edit, Undo and Redo
 * included, each typed time moves to where its moment now plays. A drag still
 * under way (no Undo step yet) waits for the edit that ends it. An edit that
 * changes the Clip preview's length is left to the Clip preview, which moves
 * the Timestamps itself (use-preview-timestamps.ts).
 *
 * The description is taken to match the video as it opens. Only the owner's
 * editor moves them.
 */
export function useCutTimestamps(enabled: boolean) {
  const { store, videoId } = useEditorRuntime()
  React.useEffect(() => {
    if (!enabled) return
    let snapshot = store.getSnapshot().state
    let queue: Promise<void> = Promise.resolve()
    return store.subscribe(() => {
      const next = store.getSnapshot().state
      // Only a finished edit pushes an Undo step or takes one.
      if (next.past === snapshot.past && next.future === snapshot.future) return
      const before = snapshot.tracks
      const after = next.tracks
      snapshot = next
      if (before === after || previewOf(before).endMs !== previewOf(after).endMs) return
      queue = queue
        .then(() => changeDescription(videoId, (words) => followTimestamps(words, before, after)))
        .catch((error: unknown) =>
          showErrorToast(getDescriptionErrorMessage(error, "The description's Timestamps could not be moved with the cut."))
        )
    })
  }, [enabled, store, videoId])
}
