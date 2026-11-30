// @vitest-environment jsdom

import { Editor } from "@tiptap/core"
import Image from "@tiptap/extension-image"
import StarterKit from "@tiptap/starter-kit"
import { describe, expect, it } from "vitest"

import { splitAtSlash } from "@/lib/broadcasts/rich-text-split"

/** An editor holding `html`, with where its "/" (and any letters after it) sits. */
function withSlash(html: string) {
  const editor = new Editor({ extensions: [StarterKit, Image], content: html })
  let from = -1
  let to = -1
  editor.state.doc.descendants((node, pos) => {
    const at = node.isText ? (node.text ?? "").indexOf("/") : -1
    if (at === -1) return
    from = pos + at
    to = pos + (node.text ?? "").length
  })
  editor.commands.setTextSelection(to)
  return { editor, match: { from, to, query: "" } }
}

/**
 * Where a Rich text block's words are cut when a block is picked from "/".
 * The halves become two blocks of the email, so a line on the wrong side, or
 * the "/" left behind, is sent to every reader.
 */
describe("splitAtSlash", () => {
  it("keeps everything above when the \"/\" is alone on the last line", () => {
    const { editor, match } = withSlash("<p>one</p><p>/bu</p>")
    expect(splitAtSlash(editor, match)).toEqual({ before: "<p>one</p>", after: "" })
    expect(editor.getHTML()).toBe("<p>one</p>")
  })

  it("keeps the \"/\" line above when it holds other words, without the \"/\"", () => {
    const { editor, match } = withSlash("<p>one</p><p>two /div</p><p>three</p>")
    expect(splitAtSlash(editor, match)).toEqual({ before: "<p>one</p><p>two </p>", after: "<p>three</p>" })
  })

  it("hands back nothing either side for a block that held only the \"/\"", () => {
    const { editor, match } = withSlash("<p>/</p>")
    expect(splitAtSlash(editor, match)).toEqual({ before: "", after: "" })
  })

  it("counts a picture below as something to keep", () => {
    const { editor, match } = withSlash('<p>/</p><img src="https://example.com/a.png" alt="A">')
    const parts = splitAtSlash(editor, match)
    expect(parts.before).toBe("")
    expect(parts.after).toContain('src="https://example.com/a.png"')
  })
})
