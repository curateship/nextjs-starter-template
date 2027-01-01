import * as React from "react"

import { Textarea } from "@/components/ui/textarea"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/**
 * A short text that is changed where it is read: a day's note on Board, List
 * and Day, and a coach's own note on a workout (Tyler, 1 Jan 2027, picks 44
 * and 90). A click writes it in place; leaving it or Enter saves, and Escape
 * puts it back. With none it draws nothing until `writing` is turned on, such
 * as by "Add a note" in a day's ⋮.
 */
export function NoteInPlace({
  label,
  note,
  maxLength = 300,
  keepsWords = false,
  writing,
  onWriting,
  onSave,
  className,
}: {
  /** "Note on Push", for a screen reader. */
  label: string
  note: string
  maxLength?: number
  /** Emptied, it goes back to its old words: deleting it is a button of its own. */
  keepsWords?: boolean
  writing: boolean
  onWriting: (writing: boolean) => void
  /** Left off where it can only be read. Answers whether it was saved. */
  onSave?: (note: string) => Promise<boolean>
  className?: string
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const shown = draft ?? note
  // Escape takes the box away, and the browser can call that leaving it.
  const dropped = React.useRef(false)
  if (!onSave) return note ? <p className={cn("text-sm wrap-break-word whitespace-pre-line text-muted-foreground", className)}>{note}</p> : null
  if (!writing) {
    if (!shown) return null
    return (
      <button
        type="button"
        aria-label={`${label}: ${shown}. Click to change it.`}
        className={cn(
          "w-full min-w-0 cursor-text rounded-md text-left text-sm wrap-break-word whitespace-pre-line text-muted-foreground hover:text-foreground",
          focusRingInset,
          className
        )}
        onClick={() => onWriting(true)}
      >
        {shown}
      </button>
    )
  }
  async function leave() {
    if (dropped.current) return
    onWriting(false)
    const typed = draft?.trim() ?? note
    if (typed === note || (keepsWords && !typed)) return setDraft(null)
    // Kept on screen until the page has it, and for another go when it was refused.
    if (await onSave!(typed)) setDraft(null)
    else onWriting(true)
  }
  return (
    <Textarea
      autoFocus
      rows={1}
      aria-label={label}
      placeholder="Add a note"
      maxLength={maxLength}
      value={shown}
      onFocus={() => {
        dropped.current = false
      }}
      className={cn("min-h-8 py-1 text-sm", className)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => void leave()}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault()
          event.currentTarget.blur()
        }
        if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          dropped.current = true
          setDraft(null)
          onWriting(false)
        }
      }}
    />
  )
}
