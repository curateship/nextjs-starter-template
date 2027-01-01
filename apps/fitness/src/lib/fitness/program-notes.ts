import { cleanNoteBody, noteText, type NoteNode } from "@/lib/notes/note-blocks"
import { readPageBody } from "@/lib/notes/page-body"

/** A note reads and saves like any page in the design; it holds no app blocks of its own. */
const readProgramNote = (stored: string): NoteNode => readPageBody(stored)

/** A note's first written line, for its row in the list: "Shoulder feels better". */
export function programNoteTitle(stored: string): string {
  const note = readProgramNote(stored)
  for (const block of note.content ?? []) {
    const line = noteText(cleanNoteBody({ type: "doc", content: [block] })).trim()
    if (line) return line.slice(0, 120)
  }
  return "New note"
}
