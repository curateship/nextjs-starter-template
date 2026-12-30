import { describe, expect, it } from "vitest"

import { linkNames } from "@/lib/directory-people/name-links"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"

const words = (...text: (string | WrittenPageNode)[]): WrittenPageNode => ({
  type: "doc",
  content: [{ type: "paragraph", content: text.map((each) => (typeof each === "string" ? { type: "text", text: each } : each)) }],
})
/** The linked words and where each goes. */
const linksOf = (node: WrittenPageNode): string[] => [
  ...(node.marks ?? []).flatMap((mark) => (mark.type === "link" ? [`${node.text} > ${mark.attrs!.href}`] : [])),
  ...(node.content ?? []).flatMap(linksOf),
]
const textOf = (node: WrittenPageNode): string => (node.text ?? "") + (node.content ?? []).map(textOf).join("")

const anna = { path: "/people/anna-lee", names: ["Anna Lee", "Annie", "Annie Lee"] }

describe("names in a write-up", () => {
  it("links the first mention of a whole name and changes no words", () => {
    const body = words("Dr. Anna Lee opened it. Anna Lee still cooks, and Annie Lee too.")
    const linked = linkNames(body, [anna])
    expect(linksOf(linked)).toEqual(["Anna Lee > /people/anna-lee"])
    expect(textOf(linked)).toBe(textOf(body))
  })

  it("takes another name of two words, and never one word alone", () => {
    expect(linksOf(linkNames(words("Ask for Annie."), [anna]))).toEqual([])
    expect(linksOf(linkNames(words("Ask for Annie Lee."), [anna]))).toEqual(["Annie Lee > /people/anna-lee"])
  })

  it("needs the same capitals and the whole word", () => {
    expect(linksOf(linkNames(words("anna lee, Anna Leeds, Joanna Lee"), [anna]))).toEqual([])
  })

  it("leaves words that are already a link alone, and links the next mention", () => {
    const own: WrittenPageNode = { type: "text", text: "Anna Lee", marks: [{ type: "link", attrs: { href: "https://example.com" } }] }
    expect(linksOf(linkNames(words(own, " and Anna Lee"), [anna]))).toEqual(["Anna Lee > https://example.com", "Anna Lee > /people/anna-lee"])
  })

  it("prefers the longer name, and links two people in one sentence", () => {
    const smith = { path: "/people/anna-lee-smith", names: ["Anna Lee Smith"] }
    expect(linksOf(linkNames(words("Anna Lee Smith met Anna Lee."), [anna, smith]))).toEqual([
      "Anna Lee Smith > /people/anna-lee-smith",
      "Anna Lee > /people/anna-lee",
    ])
  })

  it("copes with signs that mean something in a pattern", () => {
    expect(linksOf(linkNames(words("Try J.R. (Bud) O'Neil here"), [{ path: "/people/jr", names: ["J.R. (Bud) O'Neil"] }]))).toEqual([
      "J.R. (Bud) O'Neil > /people/jr",
    ])
  })
})
