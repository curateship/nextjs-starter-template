import * as React from "react"

import { DocumentEditor } from "@/components/shared/rich-text-editor"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { readNotes } from "@/lib/viral/notes"
import { cn } from "@/lib/utils"

/** An empty note opens on one blank line: the hint is drawn on the first line, so with none it never showed. */
const BLANK: WrittenPageNode = { type: "doc", content: [{ type: "paragraph" }] }

/** A pause in typing this long saves (UI standard, "Settings"). */
const TYPING_SAVE_MS = 700

/**
 * Writing that saves itself, in the shell's editor with its toolbar over
 * selected words, as a task's notes are in Project. Used for a project's
 * notes. It saves 700ms after the last letter, when the editor is left, and
 * when it closes. `focus` puts the blinking cursor at the end as soon as it
 * shows.
 */
export function SavingDocument({
  value,
  onSave,
  placeholder = "Write something",
  focus = false,
  className,
}: {
  /** The saved document as JSON text, or "". Read once, when it first shows. */
  value: string
  onSave: (json: string) => Promise<unknown>
  placeholder?: string
  focus?: boolean
  /** Changes to the writing area's height and spacing. */
  className?: string
}) {
  const [start] = React.useState(() => {
    const notes = readNotes(value)
    return notes.content?.length ? notes : BLANK
  })
  // What was last saved, so the editor reporting the same words again (as it does when it is
  // locked and unlocked) sends nothing.
  const saved = React.useRef(JSON.stringify(start))
  const draft = React.useRef<WrittenPageNode | null>(null)
  const timer = React.useRef(0)
  const box = React.useRef<HTMLDivElement>(null)
  const saveRef = React.useRef(onSave)
  React.useEffect(() => {
    saveRef.current = onSave
  })

  const flush = React.useCallback(() => {
    window.clearTimeout(timer.current)
    const next = draft.current
    if (!next) return
    draft.current = null
    const json = JSON.stringify(next)
    if (json === saved.current) return
    saved.current = json
    void saveRef.current(json)
  }, [])

  // Closing, or opening another, saves what was typed.
  React.useEffect(() => flush, [flush])

  // The editor draws a beat after mounting, so the cursor waits for it.
  React.useEffect(() => {
    if (!focus) return
    let tries = 0
    const timer = window.setInterval(() => {
      const editable = box.current?.querySelector<HTMLElement>(".tiptap")
      tries += 1
      if (editable || tries > 40) window.clearInterval(timer)
      if (!editable) return
      // The editor's own focus, at the end: a plain DOM focus on an empty note
      // left the editor with everything selected, and its text toolbar popped
      // up on open (Tyler, 3 Nov 2026).
      // An empty note gets a text cursor in its first line: focusing it any
      // other way kept the editor's starting select-all, which showed the toolbar.
      const editor = (
        editable as HTMLElement & {
          editor?: {
            isEmpty: boolean
            commands: { focus: (at: "end") => void }
            chain: () => { focus: () => { setTextSelection: (at: number) => { run: () => void } } }
          }
        }
      ).editor
      if (editor?.isEmpty) editor.chain().focus().setTextSelection(1).run()
      else if (editor) editor.commands.focus("end")
      else editable.focus()
    }, 50)
    return () => window.clearInterval(timer)
  }, [focus])

  return (
    <div
      ref={box}
      data-notes-editor=""
      className={cn(
        // A plain writing area, no box: the panel around it is the page.
        "[&>div:first-of-type]:rounded-none [&>div:first-of-type]:border-0 [&>div:first-of-type]:bg-transparent",
        "[&_.page-rte_.tiptap]:!min-h-[calc(3.3em+1.25rem)] [&_.page-rte_.tiptap]:!px-1 [&_.page-rte_.tiptap]:!pt-1 [&_.page-rte_.tiptap]:!pb-4",
        "[&_.page-rte_.tiptap]:!text-[0.9375rem] [&_.page-rte_.tiptap]:!leading-[1.65]",
        className
      )}
      onBlur={(event) => {
        const next = event.relatedTarget
        // The link box sits outside the writing area, so moving into it isn't leaving.
        if (next instanceof Element && (event.currentTarget.contains(next) || next.closest("[data-slot=popover-content]"))) {
          return
        }
        flush()
      }}
    >
      <DocumentEditor
        value={start}
        placeholder={placeholder}
        onChange={(body) => {
          draft.current = body
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(flush, TYPING_SAVE_MS)
        }}
      />
    </div>
  )
}
