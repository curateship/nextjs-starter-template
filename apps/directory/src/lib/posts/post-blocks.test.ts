import { describe, expect, it } from "vitest"

import { cleanPostBody } from "@/lib/posts/post-body"
import { cleanPostDocument, postDocumentLinks, postDocumentPictures, postDocumentText } from "@/lib/posts/post-blocks"
import { postFirstSentence } from "@/lib/posts/first-sentence"

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] })
const doc = (...content: unknown[]) => ({ type: "doc", content })
const image = (src: string) => ({ type: "postImage", attrs: { src, alt: "", caption: "Cap", credit: "Ann", creditUrl: "javascript:alert(1)" } })

const everyBlock = [
  image("https://img.example.com/a.jpg"),
  { type: "postGallery", attrs: { images: [{ src: "https://img.example.com/b.jpg" }, { src: "https://img.example.com/c.jpg" }] } },
  { type: "postVideo", attrs: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", caption: "" } },
  {
    type: "postQuestion",
    content: [
      { type: "postQuestionTitle", content: [{ type: "text", text: "Is it open?" }] },
      { type: "postQuestionAnswer", content: [p("Yes.")] },
    ],
  },
  { type: "postBox", content: [p("Good to know")] },
  { type: "postButton", attrs: { label: "Book", href: "/directory/a" } },
  { type: "table", content: [{ type: "tableRow", content: [{ type: "tableHeader", content: [p("Name")] }, { type: "tableCell", content: [p("Price")] }] }, { type: "tableRow", content: [{ type: "tableCell", content: [p("A")] }] }] },
  { type: "postSignUp" },
]

describe("a post's blocks", () => {
  it("come back the same when cleaned twice", () => {
    const once = cleanPostDocument(doc(...everyBlock))
    expect(once.content?.map((block) => block.type)).toEqual(everyBlock.map((block) => block.type))
    expect(cleanPostDocument(once)).toEqual(once)
  })

  it("are all dropped from an event, and so are a card's size and number", () => {
    const card = { type: "listingCard", attrs: { listingId: "abc", size: "small", numbered: true } }
    expect(cleanPostBody(doc(p("Words"), ...everyBlock, card)).content).toEqual([
      p("Words"),
      { type: "listingCard", attrs: { listingId: "abc" } },
    ])
    expect(cleanPostDocument(doc(card)).content).toEqual([card])
  })

  it("drop what is not safe or not a picture, a video or a link", () => {
    expect(
      cleanPostDocument(
        doc(
          image("javascript:alert(1)"),
          { type: "postVideo", attrs: { url: "https://evil.example.com/x" } },
          { type: "postButton", attrs: { label: "Go", href: "javascript:alert(1)" } },
          { type: "script", content: [] },
          { type: "postSignUp" },
          { type: "postSignUp" }
        )
      ).content
    ).toEqual([{ type: "postSignUp" }])
    const [picture] = postDocumentPictures(cleanPostDocument(doc(image("https://img.example.com/a.jpg"))))
    expect(picture).toMatchObject({ credit: "Ann", creditUrl: "" })
  })

  it("give their words and links", () => {
    const clean = cleanPostDocument(doc(...everyBlock))
    const text = postDocumentText(clean)
    for (const words of ["Is it open?", "Yes.", "Good to know", "Book", "Price"]) expect(text).toContain(words)
    expect(postDocumentLinks(clean)).toEqual(["/directory/a"])
    expect(postFirstSentence(cleanPostDocument(doc(p("One place. Then two."))))).toBe("One place.")
  })
})
