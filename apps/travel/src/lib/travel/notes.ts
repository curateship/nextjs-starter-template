import { withFixedBlock } from "@/lib/notes/fixed-block"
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
 * Only a trip's description may hold the Notes and Places blocks
 * (`tripNotes`), which list the trip's own notes and places; anywhere else they go.
 */
export function storedNotes(text: string, { tripNotes = false }: { tripNotes?: boolean } = {}): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return ""
  }
  const cleaned = cleanNoteBody(parsed)
  const body = tripNotes ? cleaned : dropBlocks(dropBlocks(cleaned, "noteNotes"), "notePlaces")
  return noteIsEmpty(body) ? "" : JSON.stringify(body)
}

/**
 * A trip's description with its one Places block (Travel features 11, part
 * 12): at the top unless it was moved, and with a line to write on.
 */
export function withPlacesBlock(note: NoteNode): NoteNode {
  const page = withFixedBlock(note as Parameters<typeof withFixedBlock>[0], "notePlaces") as NoteNode
  return page.content!.length > 1 ? page : { ...page, content: [...page.content!, { type: "paragraph" }] }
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
 * `copiedNotes`, and its Budget blocks and its links to other saved places go too.
 */
export function savedPlaceNotes(stored: string): string {
  return stored ? storedNotes(JSON.stringify(dropBlocks(dropBlocks(swapNoteCards(readNotes(stored), new Map()), "noteBudget"), "notePlace"))) : stored
}

/** A note's first line of words, as its name in the notes list and the bin, or "Empty note". */
export function noteFirstLine(stored: string) {
  const first = (readNotes(stored).content ?? []).find((block) => noteText(block).trim())
  return first ? noteText(first).trim() : "Empty note"
}

/**
 * The first line of a place's notes, which its row shows (Travel features 11,
 * part 18): the first one with words that isn't a heading, or null with none.
 */
export function placeNoteLine(stored: string): string | null {
  const lineOf = (node: NoteNode): string | null => {
    if (node.type === "heading") return null
    const inline = (node.content ?? []).some((child) => child.type === "text")
    if (!inline) return (node.content ?? []).reduce<string | null>((found, child) => found ?? lineOf(child), null)
    const words = (node.content ?? []).map((child) => (child.type === "hardBreak" ? "\n" : noteText(child))).join("")
    return words.split("\n").map((line) => line.trim()).find(Boolean)?.slice(0, 200) ?? null
  }
  return stored ? lineOf(readNotes(stored)) : null
}
