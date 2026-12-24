import * as React from "react"

import { useEditorRuntime, type EditorClip } from "@/components/video-editor/editor-store"
import { ONE_STEP_WITHIN_MS } from "@/lib/video/one-step"

/**
 * One clip's changes, with a run of typing or a colour being dragged kept as
 * one Undo step (editor-keys.md, "What one Undo takes back").
 *
 * `patch` alone is always a step of its own: a switch, a font, an entrance.
 * With `run` it joins the step before it when that step is the same box on
 * the same clip, less than ONE_STEP_WITHIN_MS ago. Any other edit, Undo or
 * Redo in between changes the store's history, and that starts a new step.
 */
export function useClipPatch(clipId: string) {
  const { dispatch, store } = useEditorRuntime()
  const last = React.useRef<{ run: string; clipId: string; at: number; past: unknown } | null>(null)

  const patch = React.useCallback(
    (next: Partial<EditorClip>, run?: string) => {
      const before = last.current
      const now = Date.now()
      const joins =
        run !== undefined &&
        before !== null &&
        before.run === run &&
        before.clipId === clipId &&
        now - before.at < ONE_STEP_WITHIN_MS &&
        before.past === store.getSnapshot().state.past
      dispatch({ type: "UPDATE_CLIP", clipId, patch: next, transient: joins })
      last.current = run === undefined ? null : { run, clipId, at: now, past: store.getSnapshot().state.past }
    },
    [clipId, dispatch, store]
  )
  /** A slider's drag: a step at its first value, and nothing more until it is let go. */
  const patchDrag = React.useCallback(
    (next: Partial<EditorClip>, firstOfDrag: boolean) =>
      dispatch({ type: "UPDATE_CLIP", clipId, patch: next, transient: !firstOfDrag }),
    [clipId, dispatch]
  )
  return { patch, patchDrag }
}
