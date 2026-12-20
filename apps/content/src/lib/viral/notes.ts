import {
  cleanWrittenPageBody,
  emptyWrittenPageBody,
  writtenPageBodyIsEmpty,
  type WrittenPageNode,
} from "@/lib/pages/written-page-body"
import { viralSays, VIRAL_PROJECT_NOTES_MAX } from "@/lib/viral/viral"

/**
 * Notes are the shell's editor document, kept as JSON text, the way Project
 * keeps a task's notes (Tyler, 2 Nov 2026: "the tiptap editor like in project
 * task"): an activity's, your own idea's, an analysis's and every vault
 * idea's (Tyler, 13 Dec 2026: "The note block should be the tiptap editor").
 * The document holds only what the shell's written-page rules allow, so the
 * page draws it as nodes and never as stored markup. Notes kept as plain text
 * before then were turned into documents by
 * `drizzle/0309_viral_notes_as_documents.sql`.
 */
export function readNotes(stored: string): WrittenPageNode {
  if (!stored.startsWith("{")) return emptyWrittenPageBody()
  try {
    return cleanWrittenPageBody(JSON.parse(stored))
  } catch {
    return emptyWrittenPageBody()
  }
}

/**
 * What is saved: "" when nothing is written, otherwise the cleaned document.
 * Anything that is not a document is refused rather than kept as "": only a
 * page from before the editor sends plain text, and keeping "" would wipe the
 * notes it was typed over.
 */
export function storedNotes(text: string): string {
  if (!text.trim()) return ""
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw viralSays("This page is out of date, so the notes were not saved. Copy them, reload the page and paste them back in.")
  }
  const body = cleanWrittenPageBody(parsed)
  return writtenPageBodyIsEmpty(body) ? "" : JSON.stringify(body)
}

/** Notes as a record keeps them: `storedNotes`, refused when they are too long. */
export function keptNotes(text: string): string {
  const notes = storedNotes(text)
  if (notes.length > VIRAL_PROJECT_NOTES_MAX) throw viralSays("The notes are too long to keep. Shorten them a little.")
  return notes
}
