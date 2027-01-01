import { storedPageBody } from "@/lib/notes/page-body"

/** One line of writing per line of text. */
const asDocument = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: text.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      ...(line ? { content: [{ type: "text", text: line }] } : {}),
    })),
  })

function isDocument(text: string) {
  try {
    return (JSON.parse(text) as { type?: unknown } | null)?.type === "doc"
  } catch {
    return false
  }
}

/**
 * A trader's notes as the editor opens them and as they are saved. They were
 * plain text until 1 Jan 2027, and the editor reads anything that is not its
 * own document as an empty page. So plain text is turned into one here: older
 * notes, and notes sent by a browser tab that was open before then.
 */
export function traderNotesPage(notes: string): string {
  if (!notes.trim()) return ""
  return isDocument(notes) ? storedPageBody(notes) : asDocument(notes)
}
