import { getHTMLFromFragment, type Editor } from "@tiptap/core"
import type { Fragment } from "@tiptap/pm/model"

/** The words of a Rich text block either side of a block picked from "/". */
export type RichTextParts = { before: string; after: string }

/** True when the lines hold no words and no picture. */
function blank(lines: Fragment) {
  if (lines.textBetween(0, lines.size, " ").trim()) return false
  let picture = false
  lines.descendants((node) => {
    if (node.type.name === "image") picture = true
    return !picture
  })
  return !picture
}

/**
 * Takes the "/" out and cuts the words in two at its line: what is above
 * stays in this block, and what is below is handed back for a block of its
 * own. The "/" line stays above when it holds other words, and goes when the
 * "/" was all it held.
 */
export function splitAtSlash(editor: Editor, match: { from: number; to: number }): RichTextParts {
  editor.chain().deleteRange({ from: match.from, to: match.to }).run()
  const { doc, selection, schema } = editor.state
  const index = selection.$from.index(0)
  let start = 0
  for (let child = 0; child < index; child += 1) start += doc.child(child).nodeSize
  const line = doc.child(index)
  const end = start + line.nodeSize
  const above = doc.content.cut(0, line.textContent.trim() ? end : start)
  const below = doc.content.cut(end)
  const before = blank(above) ? "" : getHTMLFromFragment(above, schema)
  const after = blank(below) ? "" : getHTMLFromFragment(below, schema)
  // The words below now belong to another block. Not reported as an edit:
  // the owner is told both halves at once, below.
  editor.commands.setContent(before, { emitUpdate: false })
  return { before, after }
}
