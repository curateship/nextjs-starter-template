import * as React from "react"
import type { Editor } from "@tiptap/core"
import { TextSelection } from "@tiptap/pm/state"

import { NoteCardPicker } from "@/components/travel/note-card-picker"
import { NotePhotoWords } from "@/components/travel/note-photo-words"
import { useDayTicks, type DayTicks } from "@/components/travel/use-day-ticks"
import { useNoteBlocks } from "@/components/travel/use-note-blocks"
import { NoteBlocksMenu } from "@/components/shared/notes/note-blocks-menu"
import { DocumentEditor } from "@/components/shared/rich-text-editor"
import { heldNote, retryNote, saveNoteWords, takeOverNote } from "@/lib/travel/held-notes"
import { markLines, ticksOf, withTicks } from "@/lib/travel/line-marks"
import { cleanNoteBody, type NoteNode } from "@/lib/travel/note-blocks"
import { readNotes, storedNotes, withPlacesBlock } from "@/lib/travel/notes"
import { cn } from "@/lib/utils"

/** What an empty note opens with. With no line at all the editor shows no placeholder until something is done in it. */
const EMPTY_LINE: NoteNode = { type: "doc", content: [{ type: "paragraph" }] }

/**
 * The basic blocks' look inside the editor, copied from Project's
 * `note-editor.tsx` (6 Nov 2026): a Checklist's tick boxes, the Divider's
 * line, and what a folded section hides.
 */
const BLOCK_STYLES = `
  .page-rte .tiptap ul[data-type="taskList"] { list-style: none; padding-left: 0; }
  .page-rte .tiptap ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 0.5em; }
  .page-rte .tiptap ul[data-type="taskList"] li > label { flex: none; display: flex; align-items: center; height: 1.65em; user-select: none; }
  .page-rte .tiptap ul[data-type="taskList"] li > label input { width: 1em; height: 1em; margin: 0; accent-color: var(--primary); cursor: pointer; }
  .page-rte .tiptap ul[data-type="taskList"] li > div { flex: 1; min-width: 0; }
  .page-rte .tiptap ul[data-type="taskList"] li > div > p { margin-bottom: 0.2em; }
  .page-rte .tiptap ul[data-type="taskList"] li[data-checked="true"] > div { color: var(--muted-foreground); text-decoration: line-through; }
  .page-rte .tiptap hr { border: 0; border-top: 1px solid var(--border); margin: 1em 0; }
  .page-rte .tiptap hr.ProseMirror-selectednode { border-top-color: var(--ring); }
  .page-rte .tiptap .note-folded-away { display: none; }
  /* Standard block cards (Budget and Notes): 15px beside written text, none between two of them. */
  .page-rte .tiptap [data-note-block] { margin-top: 15px; margin-bottom: 15px; }
  .page-rte .tiptap > .react-renderer:first-child [data-note-block] { margin-top: 0; }
  .page-rte .tiptap > .react-renderer:has(+ .react-renderer) [data-note-block] { margin-bottom: 0; }
  .page-rte .tiptap > .react-renderer + .react-renderer [data-note-block] { margin-top: 0; }
  /* The blocks that aren't cards, such as a photo or a place, keep 8px on both sides, so two in a row don't touch. */
  .page-rte .tiptap > .react-renderer [data-note-block]:not([data-page-block]) { margin-top: 8px; margin-bottom: 8px; }
`

/** A pause in typing this long saves (UI standard, "Settings"). */
const TYPING_SAVE_MS = 700

/** The blocks a note now has after everything it was last saved with, or none when anything else changed too. */
function addedAfter(was: string, now: NoteNode) {
  const before = readNotes(was).content ?? []
  const after = now.content ?? []
  return after.length > before.length && JSON.stringify(after.slice(0, before.length)) === JSON.stringify(before) ? after.slice(before.length) : []
}

/**
 * Writing that saves itself, in the shell's editor with its toolbar over
 * selected words, as a task's notes are in Project. Used for an activity's
 * notes, a trip's description and a trip's notes. It saves 700ms after the
 * last letter, when the editor is left, and when it closes. Typing "/" opens
 * the shell's list of blocks with Travel's own in it (`note-block-nodes.ts`).
 *
 * The shell's `SavingDocument` does less, so Travel keeps this one
 * (`workspace/docs/notes-and-blocks.md` has the list): a save that was refused
 * is held and sent again (`held-notes.ts`), words changed elsewhere are drawn
 * here, `focus` puts the blinking cursor at the end as soon as it shows, and
 * with `ticks` a checklist's ticks are one day's own, left out of the words
 * and saved apart from them.
 */
export function SavingDocument({
  name,
  value,
  onSave,
  placeholder = "Write something",
  focus = false,
  readOnly: noSignal = false,
  locked = false,
  cards = true,
  tripNotes = false,
  photoWords = "",
  ticks,
  className,
}: {
  /** The ids this writing belongs to, such as "<trip> <activity>", which a refused save is held under. */
  name: string
  /** The saved document as JSON text, or "". Read as it first shows, and again when it was changed elsewhere. */
  value: string
  /** Answers false when the save was refused, having said why. */
  onSave: (json: string) => Promise<unknown>
  placeholder?: string
  focus?: boolean
  /** Shown faded, not written in: with no signal nothing could be saved. */
  readOnly?: boolean
  /**
   * Shown, not written in, at full strength: Lock blocks on the trip's
   * description. The shell's editor fades whatever it can't write in, which
   * read as a shade over the locked panel (Tyler, 7 Nov 2026: "Why is there a
   * shade overlay when the left panel is locked?").
   */
  locked?: boolean
  /** Offer the Place and Map blocks, which point at the open trip's cards. Off for a note that belongs to no trip. */
  cards?: boolean
  /** For the trip's description alone: offers the Notes block, the trip's list of notes, and always has the Places block. */
  tripNotes?: boolean
  /** What the Image block's Unsplash search starts with, such as the trip's destination. */
  photoWords?: string
  ticks?: DayTicks
  className?: string
}) {
  const readOnly = noSignal || locked
  const split = ticks !== undefined
  const wordsOf = React.useCallback((note: NoteNode) => JSON.stringify(split ? withTicks(note, []) : note), [split])
  const box = React.useRef<HTMLDivElement>(null)
  const read = React.useCallback((json: string) => (tripNotes ? withPlacesBlock(readNotes(json)) : readNotes(json)), [tripNotes])
  const draw = React.useCallback((note: (now: NoteNode) => NoteNode) => {
    const editor = box.current?.querySelector<HTMLElement & { editor?: Editor }>(".tiptap")?.editor
    if (editor) editor.commands.setContent(note(cleanNoteBody(editor.getJSON())), { emitUpdate: false })
  }, [])
  const { save: saveTicks, toggle: tickLocked, wanted: ticked } = useDayTicks(ticks, (on) => draw((now) => withTicks(now, on)))
  const [start] = React.useState(() => {
    const note = read(heldNote(name) ?? value)
    return ticks ? withTicks(markLines(note), ticks.on) : note
  })
  // What was last sent, so the editor reporting the same words again (as it does when it is
  // locked and unlocked) sends nothing.
  const sent = React.useRef(wordsOf(start))
  // Typed since, and not sent yet.
  const draft = React.useRef<string | null>(null)
  const blocks = useNoteBlocks({ cards, tripNotes, onLockedTick: split && locked && !noSignal ? tickLocked : undefined })
  const timer = React.useRef(0)
  const saveRef = React.useRef(onSave)
  React.useEffect(() => {
    saveRef.current = onSave
  })

  const flush = React.useCallback(() => {
    window.clearTimeout(timer.current)
    const json = draft.current
    if (json === null) return
    draft.current = null
    sent.current = json
    void saveNoteWords(name, json, (words) => saveRef.current(words))
  }, [name])

  const leave = React.useCallback(() => {
    flush()
    retryNote(name)
  }, [flush, name])

  // Closing, or opening another, saves what was typed.
  React.useEffect(() => {
    takeOverNote(name, (words) => saveRef.current(words))
    return leave
  }, [leave, name])

  // The trip was read again and these words were changed elsewhere, such as on a phone. Drawn here too, or the next
  // letter would write over them (Travel polish 8, part 17). Words typed here and not saved yet stay, and what was
  // only added after them, as AI tips are, joins them (Travel features 11, part 39).
  React.useEffect(() => {
    const now = read(value)
    if (draft.current !== null || heldNote(name) !== undefined) {
      const added = addedAfter(sent.current, now)
      if (draft.current === null || !added.length) return
      sent.current = wordsOf(now)
      draw((typed) => {
        const next = { ...typed, content: [...(typed.content ?? []), ...added] }
        draft.current = wordsOf(next)
        return next
      })
      return
    }
    const next = split ? withTicks(markLines(now), ticked.current) : now
    const stored = (json: string) => storedNotes(json, { tripNotes })
    if (stored(wordsOf(next)) === stored(sent.current)) return
    sent.current = wordsOf(next)
    draw(() => next)
  }, [draw, name, read, split, ticked, tripNotes, value, wordsOf])

  // The editor draws a beat after mounting, so the cursor waits for it.
  React.useEffect(() => {
    if (!focus) return
    let tries = 0
    const timer = window.setInterval(() => {
      const editable = box.current?.querySelector<HTMLElement>(".tiptap")
      tries += 1
      if (editable || tries > 40) window.clearInterval(timer)
      if (!editable) return
      // Already typing somewhere else, such as a card's name that was double-clicked, which its first click opened.
      if (document.activeElement?.matches("input, textarea, [contenteditable=true]")) return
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
        // 15px above the first line of writing, and nothing above a block that
        // opens the page, so it sits straight under the panel's header as on
        // the shell's pages (UI standard, "A side panel's body").
        "[&_.page-rte_.tiptap]:!min-h-[calc(3.3em+1.25rem)] [&_.page-rte_.tiptap]:!px-0 [&_.page-rte_.tiptap]:!pt-3.75 [&_.page-rte_.tiptap]:!pb-4",
        "[&_.page-rte_.tiptap:has(>.react-renderer:first-child)]:!pt-0",
        "[&_.page-rte_.tiptap]:!text-[0.9375rem] [&_.page-rte_.tiptap]:!leading-[1.65]",
        locked && !noSignal && "[&>div:first-of-type]:opacity-100",
        className
      )}
      // A right-click opens the "/" blocks at the pointer, putting the block where the click was. With words
      // selected, the browser's own menu stays, for Copy (the Admin 3 panel design, as in Project's notes).
      onContextMenu={(event) => {
        if (readOnly) return
        const selected = window.getSelection()
        if (selected && !selected.isCollapsed) return
        const area = event.currentTarget.querySelector<HTMLElement & { editor?: Editor }>(".tiptap")
        const editor = area?.editor
        if (!editor || editor.isDestroyed || !editor.isEditable) return
        // A block's own right-click (a card's, a picture's) is left alone.
        const target = event.target
        if (!(target instanceof Element) || !area.contains(target) || target.closest(".react-renderer")) return
        event.preventDefault()
        // The cursor goes where the click was, or to the end when it was past the words.
        const hit = editor.view.posAtCoords({ left: event.clientX, top: event.clientY })
        const doc = editor.state.doc
        const pos = hit ? hit.pos : doc.content.size
        editor.chain().focus().setTextSelection(TextSelection.near(doc.resolve(Math.min(pos, doc.content.size))).from).run()
        blocks.openAt(editor, event.clientX, event.clientY)
      }}
      onBlur={(event) => {
        const next = event.relatedTarget
        // The link box sits outside the writing area, so moving into it isn't leaving.
        if (next instanceof Element && (event.currentTarget.contains(next) || next.closest("[data-slot=popover-content]"))) {
          return
        }
        leave()
      }}
    >
      <style>{BLOCK_STYLES}</style>
      <NotePhotoWords.Provider value={photoWords}>
        <DocumentEditor<NoteNode>
          value={start.content?.length ? start : EMPTY_LINE}
          disabled={readOnly}
          placeholder={placeholder}
          extensions={blocks.extensions}
          clean={cleanNoteBody}
          // A side panel is narrow and clips what it holds, and the toolbar over selected words is wider.
          toolbarOnBody
          onChange={(body) => {
            // Locked with no signal, nothing typed could be saved.
            if (readOnly) return
            if (split) void saveTicks(ticksOf(body))
            const json = wordsOf(body)
            window.clearTimeout(timer.current)
            draft.current = json === sent.current ? null : json
            if (draft.current !== null) timer.current = window.setTimeout(flush, TYPING_SAVE_MS)
          }}
        />
      </NotePhotoWords.Provider>
      <NoteBlocksMenu blocks={blocks} />
      {/* The picker reads the open trip's activities, so a note away from a trip has none. */}
      {cards ? (
        <NoteCardPicker
          open={blocks.picking !== null}
          mode={blocks.picking?.mode ?? "place"}
          onClose={blocks.cancelPicking}
          onPick={blocks.placePicked}
        />
      ) : null}
    </div>
  )
}
