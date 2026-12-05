import * as React from "react"

import { findClip, type EditorAction, type EditorClip, type useEditorRuntime } from "@/components/video-editor/editor-store"
import { findClipScenes, getSceneErrorMessage } from "@/lib/api/video/scene-splits"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { NO_SCENES_MESSAGE, sceneSplitPoints, SCENES_CLIP_CHANGED_MESSAGE } from "@/lib/video/scene-splits"

/**
 * Split at scene changes in the editor (`workspace/docs/scene-splits.md`;
 * Features task Part 8). The press reads where the clip's footage cuts, the
 * clip shows "Finding scene changes" on the timeline while it does, and the
 * clip is then cut at each one as a single Undo step. Nothing is saved
 * until the editor saves, as with any split.
 */

/** The clips being read, by id, for the line on each. */
const reading = new Set<string>()
const listeners = new Set<() => void>()

function changed() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Whether this clip's scene changes are being found. */
export function useFindingScenes(clipId: string) {
  return React.useSyncExternalStore(
    subscribe,
    () => reading.has(clipId),
    () => false
  )
}

/** Only a video clip with a library file, playing once. */
export function canSplitAtScenes(clip: EditorClip) {
  return clip.kind === "video" && !!clip.mediaId && !clip.loop
}

/** The numbers that decide where the cuts land; any change to them makes the found cuts wrong. */
function placeOf(clip: EditorClip) {
  return [clip.mediaId, clip.startMs, clip.durationMs, clip.trimStartMs, clip.speed ?? 1].join("|")
}

export async function splitAtScenes(
  clip: EditorClip,
  runtime: { dispatch: (action: EditorAction) => void; store: ReturnType<typeof useEditorRuntime>["store"] }
) {
  if (!canSplitAtScenes(clip) || reading.has(clip.id)) return
  const before = placeOf(clip)
  reading.add(clip.id)
  changed()
  dismissErrorToast()
  try {
    const { footageMs } = await findClipScenes(clip.mediaId!, clip.trimStartMs, clip.durationMs * (clip.speed ?? 1))
    const now = findClip(runtime.store.getSnapshot().state.tracks, clip.id)?.clip
    if (!now || placeOf(now) !== before) throw new Error(SCENES_CLIP_CHANGED_MESSAGE)
    const points = sceneSplitPoints(now, footageMs)
    if (!points.length) throw new Error(NO_SCENES_MESSAGE)
    runtime.dispatch({ type: "SPLIT_CLIP_AT_MANY", clipId: clip.id, atMs: points })
  } catch (error) {
    showErrorToast(getSceneErrorMessage(error))
  } finally {
    reading.delete(clip.id)
    changed()
  }
}
