import * as React from "react"

import type { HeldWords } from "@/components/shared/three-panel/page-panel"
import { saveTripsPage } from "@/lib/api/travel/trips-dashboard"
import type { StoredPage } from "@/lib/notes/page-body"
import { showErrorToast } from "@/lib/toast/error-toast"
import { getTravelErrorMessage } from "@/lib/travel/errors"
import { dropHeldNotes, heldNote, retryNote, saveNoteWords, takeOverNote } from "@/lib/travel/held-notes"

/**
 * Holds the Trips dashboard's left page when its save is refused (Travel
 * polish 8, part 14). Everybody has one page of their own, so it goes by the
 * person.
 */
export function useHeldPage(userId: string, onPageChange: (change: Partial<StoredPage>) => void): HeldWords {
  const note = `${userId} trips-page`
  const save = async (body: string) => {
    try {
      await saveTripsPage(body)
      onPageChange({ body })
      return true
    } catch (error) {
      showErrorToast(getTravelErrorMessage(error))
      return false
    }
  }
  // A held save can go long after it was typed, so it is made from the page as it is by then.
  const saveRef = React.useRef(save)
  React.useEffect(() => {
    saveRef.current = save
  })
  React.useEffect(() => {
    takeOverNote(note, (words) => saveRef.current(words))
    return () => retryNote(note)
  }, [note])
  return {
    body: heldNote(note),
    save: (body) => saveNoteWords(note, body, (words) => saveRef.current(words)),
    onSaved: () => dropHeldNotes([userId]),
    onLeave: () => retryNote(note),
  }
}
