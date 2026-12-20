import { describe, expect, it } from "vitest"

import { keptNotes, storedNotes } from "@/lib/viral/notes"
import { vaultNotesText } from "@/lib/viral/vault"

const doc = JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Film it at dawn" }] }] })

describe("notes", () => {
  it("keep the editor's document, and an empty one as \"\"", () => {
    expect(storedNotes(doc)).toBe(doc)
    expect(storedNotes(JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }))).toBe("")
    expect(storedNotes("")).toBe("")
  })

  it("refuse plain text, as a page from before the editor sends, instead of keeping it as nothing", () => {
    expect(() => storedNotes("Film it at dawn")).toThrow("This page is out of date, so the notes were not saved.")
  })

  it("give every vault idea's notes as plain words, whatever its kind", () => {
    expect(vaultNotesText({ kind: "video", notes: doc })).toBe("Film it at dawn")
    expect(vaultNotesText({ kind: "post", notes: doc })).toBe("Film it at dawn")
    expect(vaultNotesText({ kind: "own", notes: doc })).toBe("Film it at dawn")
  })

  it("refuses notes too long to keep", () => {
    const long = JSON.stringify({ type: "doc", content: Array.from({ length: 11 }, () => ({ type: "paragraph", content: [{ type: "text", text: "a".repeat(20_000) }] })) })
    expect(() => keptNotes(long)).toThrow("too long to keep")
  })
})
