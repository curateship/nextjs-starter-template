import type { NoteNode } from "@/lib/travel/note-blocks"
import { readNotes } from "@/lib/travel/notes"

/**
 * A repeat's checklist starts unticked every day, and each day keeps its own
 * ticks (Travel features 9, part 124). A line is known by a mark of its own and
 * never by its place in the list, so changing the list later leaves the ticks
 * of older days alone. Pure: the editor's half is `note-line-marks.ts`.
 */

const isLine = (node: NoteNode) => node.type === "taskItem"
const markOf = (node: NoteNode) => (typeof node.attrs?.mark === "string" ? node.attrs.mark : null)

function eachLine(node: NoteNode, change: (line: NoteNode) => NoteNode): NoteNode {
  const own = isLine(node) ? change(node) : node
  return own.content ? { ...own, content: own.content.map((child) => eachLine(child, change)) } : own
}

function linesOf(node: NoteNode): NoteNode[] {
  return [...(isLine(node) ? [node] : []), ...(node.content ?? []).flatMap(linesOf)]
}

/**
 * The note with a mark on every line of its checklists. A line that has one keeps it. One from before marks, such as a
 * card's, is numbered by its place, so every reader gives it the same mark until the note is saved with them.
 */
export function markLines(note: NoteNode): NoteNode {
  const taken = new Set(linesOf(note).flatMap((line) => markOf(line) ?? []))
  const seen = new Set<string>()
  let count = 0
  const next = () => {
    do count += 1
    while (taken.has(`line-${count}`))
    return `line-${count}`
  }
  return eachLine(note, (line) => {
    const own = markOf(line)
    const mark = own !== null && !seen.has(own) ? own : next()
    seen.add(mark)
    return { ...line, attrs: { ...line.attrs, mark } }
  })
}

/** The marks of its ticked lines. */
export const ticksOf = (note: NoteNode) => linesOf(note).flatMap((line) => (line.attrs?.checked === true ? (markOf(line) ?? []) : []))

/** The note with just these lines ticked. */
export function withTicks(note: NoteNode, ticks: readonly string[]): NoteNode {
  const ticked = new Set(ticks)
  return eachLine(note, (line) => ({ ...line, attrs: { ...line.attrs, checked: ticked.has(markOf(line) ?? "") } }))
}

/** A card's stored note as a repeat keeps it: the words with nothing ticked, and that day's ticks, or null with none. */
export function splitTicks(stored: string): { notes: string; ticks: string[] | null } {
  const note = markLines(readNotes(stored))
  const ticks = ticksOf(note)
  return { notes: stored && JSON.stringify(withTicks(note, [])), ticks: ticks.length ? ticks : null }
}

/** A repeat's note and one day's own, as the note of a card made from that day. */
export function dayNotes(stored: string, ticks: readonly string[] | null, own: string): string {
  const note = withTicks(markLines(readNotes(stored)), ticks ?? [])
  const content = [...(note.content ?? []), ...(own ? (readNotes(own).content ?? []) : [])]
  return content.length ? JSON.stringify({ type: "doc", content }) : ""
}
