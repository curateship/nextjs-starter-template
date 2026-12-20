import * as React from "react"

import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useMusicBeats } from "@/components/video-editor/sound-tool-store"
import { useClipPreviewRecipe } from "@/components/video-editor/use-clip-preview-recipe"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import {
  addToPreview,
  beatLength,
  footageLeftMs,
  NOTHING_PICKED_MESSAGE,
  previewOf,
  previewSound,
  replaceInPreview,
} from "@/lib/video/clip-preview"
import type { ClipPreviewRecipe } from "@/lib/video/clip-preview-recipe"

/** A stand-in id for laying a preview only to see whether it would be refused. */
export const TRIAL_ID = () => "trial"

/**
 * The editor's Clip preview actions, shared by the tool's buttons and the P
 * key: Add to preview from the playhead and Replace. Each refusal is a
 * sentence in the error toast and changes nothing.
 */
export function useClipPreviewActions() {
  const { store, dispatch, clock } = useEditorRuntime()
  const recipe = useClipPreviewRecipe()
  const tracks = useEditorSelector((state) => state.tracks)
  // The music's beats are only wanted while the recipe puts music under the preview.
  const soundIds = React.useMemo(
    () =>
      recipe.sound === "music"
        ? tracks.flatMap((track) => track.clips.filter((clip) => clip.kind === "audio" && clip.mediaId && !clip.cover).map((clip) => clip.mediaId!))
        : [],
    [recipe.sound, tracks]
  )
  const beats = useMusicBeats(soundIds)

  const add = React.useCallback(
    (seconds: number, using: ClipPreviewRecipe = recipe) => {
      if (store.refuseIfLocked()) return
      const now = store.getSnapshot().state.tracks
      const atMs = clock.getTime()
      const durationMs =
        previewSound(now, using) === "music"
          ? beatLength(now, { seconds, leftMs: footageLeftMs(now, atMs), beats })
          : seconds * 1000
      const trial = addToPreview(now, { atMs, durationMs }, using, TRIAL_ID)
      if ("refusal" in trial) {
        showErrorToast(trial.refusal)
        return
      }
      dismissErrorToast()
      dispatch({ type: "CLIP_PREVIEW_ADD", atMs, durationMs, recipe: using })
      // The footage at the playhead moved later by the clip's length; the playhead goes with it.
      clock.seek(atMs + durationMs)
    },
    [beats, clock, dispatch, recipe, store]
  )

  /** Swaps the footage of the preview clip `clipId` for the footage at the playhead. */
  const replace = React.useCallback((clipId: string | null) => {
    if (store.refuseIfLocked()) return
    const now = store.getSnapshot().state.tracks
    const preview = previewOf(now)
    const picked = [...preview.pieces, ...preview.stray].find((part) => part.clip.id === clipId)
    if (!picked) {
      showErrorToast(NOTHING_PICKED_MESSAGE)
      return
    }
    const atMs = clock.getTime()
    const trial = replaceInPreview(now, picked.clip.id, atMs, recipe, TRIAL_ID)
    if ("refusal" in trial) {
      showErrorToast(trial.refusal)
      return
    }
    dismissErrorToast()
    dispatch({ type: "CLIP_PREVIEW_REPLACE", clipId: picked.clip.id, atMs, recipe })
  }, [clock, dispatch, recipe, store])

  return { recipe, add, replace }
}
