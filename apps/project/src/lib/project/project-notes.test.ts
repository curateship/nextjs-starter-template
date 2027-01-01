import { describe, expect, it } from "vitest"

import { movedRow, noteTitle, renamedNote } from "@/lib/project/project-notes"

const text = (words: string, marks?: unknown[]) => ({ type: "text", text: words, ...(marks ? { marks } : {}) })
const line = (...content: unknown[]) => ({ type: "paragraph", ...(content.length ? { content } : {}) })
const note = (...content: unknown[]) => JSON.stringify({ type: "doc", content })
const link = text("Pay review", [{ type: "link", attrs: { href: "/projects/p1?note=n2" } }])

describe("renaming a note in the list", () => {
  it("changes the line its name is read from and nothing else", () => {
    const stored = note(line(), line(text("Old "), text("name", [{ type: "bold" }])), line(text("The rest")))
    const renamed = renamedNote(stored, "New name")
    expect(renamed.content).toEqual(JSON.parse(note(line(), line(text("New name")), line(text("The rest")))).content)
    expect(noteTitle(JSON.stringify(renamed))).toBe("New name")
  })

  it("keeps the second line of the same paragraph, and a # link on the first", () => {
    const renamed = renamedNote(note(line(text("See "), link, { type: "hardBreak" }, text("Second"))), "Read")
    expect(renamed.content).toEqual(JSON.parse(note(line(text("Read"), link, { type: "hardBreak" }, text("Second")))).content)
  })

  it("gives a note with no words a first line", () => {
    expect(noteTitle(JSON.stringify(renamedNote("", "Plan")))).toBe("Plan")
  })
})

describe("the row that was dragged", () => {
  it("is found going up, going down and to the end", () => {
    expect(movedRow(["a", "b", "c"], ["c", "a", "b"])).toEqual({ id: "c", beforeId: "a" })
    expect(movedRow(["a", "b", "c"], ["b", "a", "c"])).toEqual({ id: "b", beforeId: "a" })
    expect(movedRow(["a", "b", "c"], ["b", "c", "a"])).toEqual({ id: "a", beforeId: null })
    expect(movedRow(["a", "b"], ["a", "b"])).toBeNull()
  })
})
