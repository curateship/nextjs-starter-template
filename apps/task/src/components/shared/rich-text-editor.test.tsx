// @vitest-environment jsdom

import { Editor } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { afterEach, describe, expect, it } from "vitest"

import { LinkedImage } from "@/components/shared/rich-text-editor"
import { sanitizeBlocks } from "@/server/email/broadcasts"

/**
 * A picture in an email can carry a link (Tyler, 14 Dec 2026: "the image block
 * in the email editor should be linkable").
 */
describe("a linked picture in the email editor", () => {
  let editor: Editor | null = null
  afterEach(() => {
    editor?.destroy()
    editor = null
  })

  function open(content: string) {
    editor = new Editor({
      extensions: [StarterKit.configure({ link: { openOnClick: false } }), LinkedImage],
      content,
    })
    return editor
  }

  it("writes the link round the picture", () => {
    const current = open('<img src="https://cdn.test/a.png" alt="Sale"><p>Hi</p>')
    current.commands.setNodeSelection(0)
    current.commands.updateAttributes("image", { href: "https://shop.test/sale" })
    expect(current.getHTML()).toBe(
      '<a href="https://shop.test/sale"><img src="https://cdn.test/a.png" alt="Sale"></a><p>Hi</p>'
    )
  })

  it("reads a saved link back onto its picture, and keeps it on the next save", () => {
    const saved = '<a href="https://shop.test/sale"><img src="https://cdn.test/a.png" alt="Sale"></a><p>Hello</p>'
    const current = open(saved)
    let href: unknown = null
    current.state.doc.descendants((node) => {
      if (node.type.name === "image") href = node.attrs.href
    })
    expect(href).toBe("https://shop.test/sale")
    expect(current.getHTML()).toBe(saved)
  })

  it("takes the link off and keeps the picture", () => {
    const current = open('<a href="https://shop.test/sale"><img src="https://cdn.test/a.png" alt="Sale"></a><p>Hi</p>')
    current.commands.setNodeSelection(0)
    current.commands.updateAttributes("image", { href: null })
    expect(current.getHTML()).toBe('<img src="https://cdn.test/a.png" alt="Sale"><p>Hi</p>')
  })

  it("is kept by the server's cleaner, which drops an unsafe address", () => {
    const clean = (htmlContent: string) =>
      (sanitizeBlocks([{ id: "b1", kind: "richText", content: { htmlContent } } as never])[0] as {
        content: { htmlContent: string }
      }).content.htmlContent
    expect(clean('<a href="https://shop.test/sale"><img src="https://cdn.test/a.png" alt="Sale"></a>')).toBe(
      '<a href="https://shop.test/sale"><img src="https://cdn.test/a.png" alt="Sale" /></a>'
    )
    expect(clean('<a href="javascript:alert(1)"><img src="https://cdn.test/a.png"></a>')).not.toContain("javascript")
  })
})
