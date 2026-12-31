import { describe, expect, it } from "vitest"

import { createBroadcastBlock, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { renderBroadcastEmailHtml } from "@/lib/broadcasts/render"
import { asContent, readBlockContent, readIntroContent, readPlacesContent, type NewsletterBlock } from "@/lib/newsletters/block-types"
import {
  bannedWordsIn,
  emailBytes,
  footerProblem,
  settleName,
  takeWordsOut,
  unknownNames,
  withoutPlace,
  withWhoIsWriting,
} from "@/lib/newsletters/check"
import { newsletterBlockHtml } from "@/lib/newsletters/email-html"

/** What an open draft is checked for (task newsletters/01, Parts 23, 42, 43 and 53). */

const block = (id: string, kind: NewsletterBlock, content: object): BroadcastBlock => ({ id, kind: "app", appKind: kind, content: asContent(readBlockContent(kind, content)) })
const at = (key: string, name: string, words: string, over = {}) => ({ key, id: key, name, href: `https://site.test/${key}`, own: `${name} in short.`, words, why: "New since Dec 23", ...over })

const draft = (): BroadcastBlock[] => [
  block("intro", "intro", {
    hello: "Hello Toronto,",
    paragraphs: ["A vibrant week at Marlowe Farm."],
    lead: "Also:",
    points: [{ key: "listings:1", text: "Vibrant Cafe", href: "https://site.test/listings:1" }],
    names: [{ name: "Marlowe Farm", href: "", ok: false }],
  }),
  block("places", "listings", {
    places: [
      at("listings:1", "Vibrant Cafe", "Vibrant Cafe is a vibrant room."),
      at("listings:2", "Swim", "Swim in short.", { own: "Swim in short." }),
      at("listings:3", "Own", "A vibrant room of its own.", { own: "A vibrant room of its own." }),
    ],
  }),
]
const intro = (blocks: BroadcastBlock[]) => readIntroContent(blocks[0].kind === "app" ? blocks[0].content : {})
const places = (blocks: BroadcastBlock[]) => readPlacesContent("listings", blocks[1].kind === "app" ? blocks[1].content : {}).places

describe("a name that matches nothing on the site", () => {
  const [marked] = unknownNames(draft())

  it("is named with where it is, until somebody says it is fine or links it", () => {
    expect(unknownNames(draft())).toEqual([{ blockId: "intro", key: null, words: "Marlowe Farm" }])
    expect(unknownNames(settleName(draft(), marked, ""))).toEqual([])
    const linked = settleName(draft(), marked, "https://site.test/farm")
    expect(unknownNames(linked)).toEqual([])
    expect(intro(linked).names).toMatchObject([{ name: "Marlowe Farm", href: "https://site.test/farm", ok: true }])
  })

  it("can be taken out of the words", () => {
    expect(intro(takeWordsOut(draft(), marked)).paragraphs[0]).not.toContain("Marlowe")
    expect(unknownNames(takeWordsOut(draft(), marked))).toEqual([])
  })

  it("is no longer named once the words are typed over", () => {
    const typed = [block("intro", "intro", { ...intro(draft()), paragraphs: ["A quiet week."] })]
    expect(unknownNames(typed)).toEqual([])
  })
})

describe("a banned word", () => {
  it("is found in what the AI wrote, never in a real name or the site's own words", () => {
    expect(bannedWordsIn(draft(), ["vibrant"])).toEqual([
      { blockId: "intro", key: null, words: "vibrant" },
      { blockId: "places", key: "listings:1", words: "vibrant" },
    ])
    expect(bannedWordsIn(draft(), [])).toEqual([])
  })

  it("is taken out of that text only, and leaves the name whole", () => {
    const next = takeWordsOut(draft(), { blockId: "places", key: "listings:1", words: "vibrant" })
    expect(places(next).map((place) => place.words)).toEqual(["Vibrant Cafe is a room.", "Swim in short.", "A vibrant room of its own."])
    expect(places(next)[0].typed).toBe(true)
    expect(intro(next).paragraphs[0]).toContain("vibrant")
  })
})

it("a place taken out leaves the highlights that pointed at it too", () => {
  const next = withoutPlace(draft(), "listings:1")
  expect(places(next).map((place) => place.key)).toEqual(["listings:2", "listings:3"])
  expect(intro(next).points).toEqual([])
})

describe("the footer", () => {
  const footer = createBroadcastBlock("footer")

  it("has to say who is writing and how to leave", () => {
    expect(footerProblem(draft())).toContain("Add a Footer block")
    const empty = footer.kind === "footer" ? { ...footer, content: { ...footer.content, companyName: "", companyAddress: "" } } : footer
    expect(footerProblem([empty])).toContain("business name and mailing address")
    const said = withWhoIsWriting([empty], { businessName: "Lakeshore", address: "200 Sample Street" })
    expect(footerProblem(said)).toBe("")
    expect(footerProblem(said.map((each) => (each.kind === "footer" ? { ...each, content: { ...each.content, showUnsubscribe: false } } : each)))).toContain("unsubscribe")
  })
})

it("the email that is sent holds none of the editor's marks or notes, and is counted in bytes", () => {
  const html = renderBroadcastEmailHtml(draft(), {
    preheader: "",
    appName: "Site",
    renderAppBlock: (each, context) => newsletterBlockHtml(each.appKind as NewsletterBlock, each.content, context.appName),
  })
  expect(html).toContain("Marlowe Farm")
  expect(html).not.toMatch(/<mark|New since|data-newsletter/)
  expect(emailBytes(draft(), { preheader: "", appName: "Site" })).toBe(new TextEncoder().encode(html).length)
})
