import { emptyWrittenPageBody } from "@/lib/pages/written-page-body"
import { cleanNoteBody, dropBlocks, noteIsEmpty, noteText, swapNoteCards, type NoteNode } from "@/lib/travel/note-blocks"

/**
 * An activity's notes are the shell's editor document, kept as JSON text, the
 * way Project keeps a task's notes (Tyler, 2 Nov 2026: "the tiptap editor like
 * in project task"). The document holds what a shell written page may, plus
 * Travel's "/" blocks (`note-blocks.ts`), so the page draws it as nodes and
 * never as stored markup.
 */
export function readNotes(stored: string): NoteNode {
  if (!stored.startsWith("{")) return emptyWrittenPageBody()
  try {
    return cleanNoteBody(JSON.parse(stored))
  } catch {
    return emptyWrittenPageBody()
  }
}

/**
 * What is saved: "" when nothing is written, otherwise the cleaned document.
 * Only a trip's description may hold the Notes block (`tripNotes`), since it
 * lists the trip's notes; anywhere else it goes.
 */
export function storedNotes(text: string, { tripNotes = false }: { tripNotes?: boolean } = {}): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return ""
  }
  const cleaned = cleanNoteBody(parsed)
  const body = tripNotes ? cleaned : dropBlocks(cleaned, "noteNotes")
  return noteIsEmpty(body) ? "" : JSON.stringify(body)
}

/**
 * A stored note copied onto another card. Its Place and Map blocks point at
 * the cards' copies in `ids` (Copy trip). A card with no copy goes from them,
 * so a note copied to a saved place or another trip never points back at the
 * old trip's cards.
 */
export function copiedNotes(
  stored: string,
  ids: ReadonlyMap<string, string> = new Map(),
  options?: Parameters<typeof storedNotes>[1]
): string {
  return stored ? storedNotes(JSON.stringify(swapNoteCards(readNotes(stored), ids)), options) : stored
}

/**
 * A stored note copied onto a saved place, which belongs to no trip: as
 * `copiedNotes`, and its Budget blocks go too.
 */
export function savedPlaceNotes(stored: string): string {
  return stored ? storedNotes(JSON.stringify(dropBlocks(swapNoteCards(readNotes(stored), new Map()), "noteBudget"))) : stored
}

/** A note's first line of words, as its name in the notes list and the bin, or "Empty note". */
export function noteFirstLine(stored: string) {
  const first = (readNotes(stored).content ?? []).find((block) => noteText(block).trim())
  return first ? noteText(first).trim() : "Empty note"
}
