import { describe, expect, it } from "vitest"

import { traderNotesPage } from "@/lib/copy-trade/trader-notes"

const words = (page: string) =>
  (JSON.parse(page) as { content: { content?: { text: string }[] }[] }).content.map((line) => line.content?.[0].text ?? "")

describe("a trader's notes", () => {
  it("keeps every line of notes written as plain text, whatever they look like", () => {
    expect(words(traderNotesPage("Good on SOL\n\nBad on weekends"))).toEqual(["Good on SOL", "", "Bad on weekends"])
    expect(words(traderNotesPage("{not a page}"))).toEqual(["{not a page}"])
    expect(words(traderNotesPage("42"))).toEqual(["42"])
  })

  it("opens the editor's own document as it is, and nothing as nothing", () => {
    const page = JSON.stringify({ type: "doc", content: [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Plan" }] }] })
    expect(JSON.parse(traderNotesPage(page))).toMatchObject({ content: [{ type: "heading" }] })
    expect(traderNotesPage(" ")).toBe("")
    expect(traderNotesPage(JSON.stringify({ type: "doc", content: [{ type: "paragraph" }] }))).toBe("")
  })
})
