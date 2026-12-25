import * as React from "react"

import { findClip, type EditorAction, type EditorClip, type useEditorRuntime } from "@/components/video-editor/editor-store"
import { matchFileColours } from "@/lib/api/video/match-colour"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { clipColour, UNTOUCHED_COLOUR, type ClipColour } from "@/lib/video/clip-colour"
import { storedPlaybackValue } from "@/lib/video/clip-playback"
import { clipLook } from "@/lib/video/film-looks"
import {
  MATCH_CHANGED_MESSAGE,
  MATCH_FAILED_MESSAGE,
  matchPlan,
  MAX_MATCH_FILES,
  sameColour,
  TOO_MANY_FILES_MESSAGE,
} from "@/lib/video/match-colour"

/**
 * Match others to this in the editor (`workspace/docs/match-colour.md`). The
 * server measures the files, and every clip then changes as one Undo step.
 * Every clip's menu reads whether a match is running, so a second click, from
 * any clip, waits for the first.
 */

let matching = false
const listeners = new Set<() => void>()

function setMatching(next: boolean) {
  matching = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useMatchingColour() {
  return React.useSyncExternalStore(
    subscribe,
    () => matching,
    () => false
  )
}

/** True once the clips have changed, so the menu knows to close. */
export async function matchOthersTo(
  goodId: string,
  { dispatch, store }: { dispatch: (action: EditorAction) => void; store: ReturnType<typeof useEditorRuntime>["store"] }
): Promise<boolean> {
  if (matching || store.refuseIfLocked()) return false
  const { tracks, selectedClipIds } = store.getSnapshot().state
  const plan = matchPlan(tracks, goodId, selectedClipIds)
  if (!plan) return false
  dismissErrorToast()
  if (plan.files.length > MAX_MATCH_FILES) {
    showErrorToast(TOO_MANY_FILES_MESSAGE)
    return false
  }
  const colour = clipColour(plan.good)
  const look = clipLook(plan.good)
  setMatching(true)
  try {
    const { colours, said } = plan.files.length
      ? await matchFileColours({ good: { ...plan.goodFile, colour, look }, files: plan.files })
      : { colours: {} as Record<string, ClipColour>, said: null }
    if (!colours) {
      showErrorToast(said ?? MATCH_FAILED_MESSAGE)
      return false
    }
    const now = store.getSnapshot().state.tracks
    const good = findClip(now, goodId)?.clip
    const clips = plan.clips.filter((clip) => findClip(now, clip.id)?.clip.mediaId === clip.mediaId)
    // The good clip changed its own look meanwhile, or every other clip went: what was worked out fits nothing on screen.
    if (!good || !sameColour(good, colour) || clipLook(good) !== look || !clips.length) {
      showErrorToast(MATCH_CHANGED_MESSAGE)
      return false
    }
    dispatch({
      type: "SET_CLIP_COLOURS",
      colours: clips.map((clip) => ({ clipId: clip.id, patch: storedColour(colours[clip.mediaId!] ?? colour, look) })),
    })
    return true
  } catch {
    showErrorToast(MATCH_FAILED_MESSAGE)
    return false
  } finally {
    setMatching(false)
  }
}

/** As the sliders store them: a number at its middle is left out. */
function storedColour(colour: ClipColour, look: EditorClip["look"] | null): Partial<EditorClip> {
  return {
    look: look ?? undefined,
    brightness: storedPlaybackValue(colour.brightness, UNTOUCHED_COLOUR.brightness),
    contrast: storedPlaybackValue(colour.contrast, UNTOUCHED_COLOUR.contrast),
    saturation: storedPlaybackValue(colour.saturation, UNTOUCHED_COLOUR.saturation),
    warmth: storedPlaybackValue(colour.warmth, UNTOUCHED_COLOUR.warmth),
  }
}
