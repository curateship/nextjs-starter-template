import * as React from "react"

import { useReportedSaveStatus } from "@/components/settings/use-reported-save-status"
import { CharacterCount, isNearlyFull } from "@/components/shared/character-count"
import { FieldLabel } from "@/components/ui/field-label"
import { Textarea } from "@/components/ui/textarea"
import { saveMatchNote } from "@/lib/api/dating/chats"
import type { MatchDetail } from "@/lib/api/dating/dashboard"
import { datingErrorMessage } from "@/lib/dating/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

const NOTE_MAX = 1_000

/**
 * The note to the AI about this chat only (part 19 of
 * "features/01-chats-and-replies"), opened by Note in the reply box. It saves
 * by itself 700ms after the last key, and at once when the field is left or
 * another lead is opened. The page's header says Saving and Saved, as it does
 * for every page that saves itself.
 */
export function ChatNote({ match }: { match: MatchDetail }) {
  const noteId = React.useId()
  const [note, setNote] = React.useState(match.memberNote)
  const report = useReportedSaveStatus()
  const saved = React.useRef(match.memberNote)
  const typed = React.useRef(match.memberNote)
  const matchId = match.id

  const saveNow = React.useCallback(() => {
    const words = typed.current
    const before = saved.current
    if (words === before) return
    saved.current = words
    report("saving")
    saveMatchNote(matchId, words).then(
      () => report("saved"),
      (error: unknown) => {
        // Not saved: the next key or leaving the field tries again.
        saved.current = before
        report("idle")
        showErrorToast(datingErrorMessage(error))
      }
    )
  }, [matchId, report])

  React.useEffect(() => {
    typed.current = note
    if (note === saved.current) return
    const timer = setTimeout(saveNow, 700)
    return () => clearTimeout(timer)
  }, [note, saveNow])

  React.useEffect(() => () => saveNow(), [saveNow])

  return (
    <div className="grid gap-1.5">
      <span className="flex items-center justify-between gap-2 px-1">
        <FieldLabel htmlFor={noteId} hint="The AI follows it in this chat only, and never over your rules. It saves by itself.">
          Note to the AI about this chat
        </FieldLabel>
        {isNearlyFull(note, NOTE_MAX) ? <CharacterCount value={note} max={NOTE_MAX} /> : null}
      </span>
      <Textarea id={noteId} value={note} rows={1} maxLength={NOTE_MAX} placeholder="Slow down a bit. She's moving in March." onChange={(event) => setNote(event.target.value)} onBlur={saveNow} />
    </div>
  )
}
