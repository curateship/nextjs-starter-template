import * as React from "react"

import { useEditorRuntime, type EditorTrack } from "@/components/video-editor/editor-store"
import { changeDescription } from "@/components/video-editor/subtitles-description"
import { getDescriptionErrorMessage } from "@/lib/api/video/video-description"
import { showErrorToast } from "@/lib/toast/error-toast"
import { previewOf } from "@/lib/video/clip-preview"
import { movePreviewTimestamps } from "@/lib/video/preview-timestamps"

/** Where the preview ends, and the first clip of the video proper, to tell whether the video moved with it. */
function placeOf(tracks: EditorTrack[]) {
  const endMs = previewOf(tracks).endMs
  let anchor: { id: string; startMs: number } | null = null
  for (const track of tracks) {
    if (track.ads) continue
    for (const clip of track.clips) {
      if (clip.kind !== "video" || clip.preview) continue
      if (!anchor || clip.startMs < anchor.startMs) anchor = { id: clip.id, startMs: clip.startMs }
    }
  }
  return { endMs, anchor }
}

function startOf(tracks: EditorTrack[], clipId: string) {
  for (const track of tracks) for (const clip of track.clips) if (clip.id === clipId) return clip.startMs
  return null
}

/**
 * Keeps the video's description Timestamps in step with the Clip preview
 * (`workspace/docs/clip-preview.md`). Whenever the preview's length changes
 * and the video proper moves with it (an add, a ×, and their Undo and Redo),
 * the Timestamps move by the same amount. A preview clip deleted by hand
 * leaves a gap and moves nothing, so the Timestamps stay too.
 *
 * The description is taken to match the video as it opens. Only the owner's
 * editor moves them, since a guest has no Clip preview tool.
 */
export function usePreviewTimestamps(enabled: boolean) {
  const { store, videoId } = useEditorRuntime()
  React.useEffect(() => {
    if (!enabled) return
    let tracks = store.getSnapshot().state.tracks
    let last = placeOf(tracks)
    // How far the video proper sits from 0:00 in the Timestamps as written.
    let applied = last.endMs
    let queue: Promise<void> = Promise.resolve()
    return store.subscribe(() => {
      const next = store.getSnapshot().state.tracks
      if (next === tracks) return
      tracks = next
      const now = placeOf(next)
      const grew = now.endMs - last.endMs
      const moved = last.anchor ? startOf(next, last.anchor.id) : null
      if (grew !== 0 && last.anchor && moved !== null && moved - last.anchor.startMs === grew) {
        const from = applied
        const to = Math.max(0, applied + grew)
        applied = to
        queue = queue
          .then(() => changeDescription(videoId, (words) => movePreviewTimestamps(words, from, to)))
          .catch((error: unknown) =>
            showErrorToast(getDescriptionErrorMessage(error, "The description's Timestamps could not be moved with the preview."))
          )
      }
      last = now
    })
  }, [enabled, store, videoId])
}
