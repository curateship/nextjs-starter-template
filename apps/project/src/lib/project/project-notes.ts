import type { NoteNode } from "@/lib/project/note-blocks"
import { linkIdOf, notesForEditor, readTaskNotes, taskNotesText } from "@/lib/project/notes"

/** What a note with no words yet is called in the list, the Bin and a # link. */
const EMPTY_NOTE_TITLE = "Empty note"

/** As long as a note's name is read. */
export const NOTE_NAME_MAX = 200

/**
 * A project note's name: its first line of words. A # link's words are left
 * out, because they are a title as it was written, which not every reader of
 * the note's name may see. Blocks such as a picture have no words, so a note
 * that starts with one is named by its first line under it.
 */
export function noteTitle(stored: string): string {
  const first = taskNotesText(stored)
    .split("\n")
    .find((line) => line.trim())
  return first ? first.trim().slice(0, NOTE_NAME_MAX) : EMPTY_NOTE_TITLE
}

/** Words that count toward a note's name: a # link's don't. */
const isNameText = (node: NoteNode) =>
  node.type === "text" && !node.marks?.some((mark) => mark.type === "link" && mark.attrs && linkIdOf(mark.attrs.href))

/** A block's inline nodes with its first line of words changed to `name`, or null when it has none. */
function renameLine(content: NoteNode[], name: string): NoteNode[] | null {
  let start = 0
  while (start < content.length) {
    const next = content.findIndex((node, index) => index >= start && node.type === "hardBreak")
    const end = next < 0 ? content.length : next
    const line = content.slice(start, end)
    if (line.some((node) => isNameText(node) && node.text?.trim())) {
      const first = line.findIndex((node) => isNameText(node) && node.text?.trim())
      const renamed = line.flatMap((node, index) => (index === first ? { ...node, text: name } : isNameText(node) ? [] : node))
      return [...content.slice(0, start), ...renamed, ...content.slice(end)]
    }
    start = end + 1
  }
  return null
}

/**
 * The note with its name changed: the line `noteTitle` reads, and nothing else
 * in it. A # link on that line stays. A note with no words gets the name as a
 * first line.
 */
export function renamedNote(stored: string, name: string): NoteNode {
  const body = notesForEditor(readTaskNotes(stored))
  let done = false
  const rename = (node: NoteNode): NoteNode => {
    if (done || !node.content) return node
    const line = renameLine(node.content, name)
    if (line) {
      done = true
      return { ...node, content: line }
    }
    return { ...node, content: node.content.map(rename) }
  }
  const renamed = rename(body)
  if (done) return renamed
  const line: NoteNode = { type: "paragraph", content: [{ type: "text", text: name }] }
  const [first, ...rest] = body.content ?? []
  const blank = first?.type === "paragraph" && !first.content?.length
  return { ...body, content: [line, ...(blank ? rest : body.content ?? [])] }
}

/**
 * Which row was dragged between two orders of the same ids, and the one it now
 * stands before; null when nothing moved.
 */
export function movedRow(before: readonly string[], after: readonly string[]): { id: string; beforeId: string | null } | null {
  const at = after.findIndex((id, index) => id !== before[index])
  if (at < 0) return null
  // Dragged up, it is the row now standing here. Dragged down, it is the row that stood here.
  const up = before.filter((id) => id !== after[at]).every((id, index) => id === after.filter((other) => other !== after[at])[index])
  const id = up ? after[at] : before[at]
  return { id, beforeId: after[after.indexOf(id) + 1] ?? null }
}
