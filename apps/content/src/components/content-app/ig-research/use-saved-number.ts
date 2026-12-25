import * as React from "react"

import type { SaveStatus } from "@/components/shell/sticky-header/sticky-header"
import { useSaveAfterTyping } from "@/components/video-editor/use-save-after-typing"
import { getIgResearchErrorMessage } from "@/lib/api/content-app/ig-research"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"

const SAVE_DELAY_MS = 700

/**
 * One of the Instagram card's numbers, which saves itself: 0.7 seconds after
 * the typing stops, on Enter, or on leaving the page before either. A refused
 * one goes back to the last number the server kept.
 */
export function useSavedNumber({
  save,
  show,
  onSaved,
  setSaveStatus,
}: {
  /** Hands back the number the server kept. */
  save: (next: number) => Promise<number>
  show: (next: number) => void
  onSaved?: () => Promise<void>
  setSaveStatus: (status: SaveStatus) => void
}) {
  const { later, cancel } = useSaveAfterTyping(SAVE_DELAY_MS)
  const kept = React.useRef<number | null>(null)

  /** The number the server says it holds. */
  const landed = React.useCallback((number: number) => {
    kept.current = number
  }, [])

  async function commit(next: number) {
    cancel()
    if (next === kept.current) return
    setSaveStatus("saving")
    dismissErrorToast()
    try {
      kept.current = await save(next)
      setSaveStatus("saved")
      await onSaved?.()
    } catch (failure) {
      setSaveStatus("idle")
      if (kept.current !== null) show(kept.current)
      showErrorToast(getIgResearchErrorMessage(failure))
    }
  }

  function change(next: number) {
    show(next)
    later(() => void commit(next))
  }

  return { landed, change, commit }
}
