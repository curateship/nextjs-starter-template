import { describe, expect, it } from "vitest"

import {
  createBroadcastBlock,
  describeAudienceFilter,
  parseAudienceFilter,
  parseStoredBlocks,
  placeBlockInRichText,
  type AppEmailBlockEntry,
  type BroadcastBlock,
} from "@/lib/broadcasts/blocks"

/**
 * Who a newsletter is for, read back off the stored setting.
 *
 * Reading it wrong in the safe direction is fine — a half-written draft can say
 * "everyone" and nothing happens. Reading it wrong in the other direction is
 * the one mistake nobody can take back, so the checks below are mostly about
 * what does *not* quietly become "everyone".
 */
describe("parseAudienceFilter", () => {
  it("reads the three real shapes back unchanged", () => {
    expect(parseAudienceFilter({ kind: "all" })).toEqual({ kind: "all" })
    expect(parseAudienceFilter({ kind: "tags", tags: ["vip"] })).toEqual({
      kind: "tags",
      tags: ["vip"],
    })
    expect(parseAudienceFilter({ kind: "segment", segmentId: "seg-1" })).toEqual(
      { kind: "segment", segmentId: "seg-1" }
    )
  })

  it("falls back to everyone only when the shape itself is unreadable", () => {
    expect(parseAudienceFilter(null)).toEqual({ kind: "all" })
    expect(parseAudienceFilter({ kind: "segment" })).toEqual({ kind: "all" })
    expect(parseAudienceFilter({ kind: "tags", tags: [] })).toEqual({
      kind: "all",
    })
  })

  it("keeps a segment id that no longer exists, rather than dropping it", () => {
    // The whole point. A deleted segment still reads as a segment, so the send
    // path is the one that looks it up and refuses — "we could not find who
    // this was for" never turns into "send it to everybody".
    expect(
      parseAudienceFilter({ kind: "segment", segmentId: "seg-deleted" })
    ).toEqual({ kind: "segment", segmentId: "seg-deleted" })
  })
})

describe("describeAudienceFilter", () => {
  it("names the segment when the caller passed the names in", () => {
    expect(
      describeAudienceFilter(
        { kind: "segment", segmentId: "seg-1" },
        { "seg-1": "Paying customers" }
      )
    ).toBe("Segment: Paying customers")
  })

  it("says a segment is gone rather than pretending it is still there", () => {
    expect(
      describeAudienceFilter({ kind: "segment", segmentId: "seg-1" }, {})
    ).toBe("A segment that has since been deleted")
  })

  it("still says the other two the way it always did", () => {
    expect(describeAudienceFilter({ kind: "all" })).toBe(
      "All subscribed contacts"
    )
    expect(describeAudienceFilter({ kind: "tags", tags: ["vip", "beta"] })).toBe(
      "Tagged: vip, beta"
    )
  })
})

/**
 * A block picked from the list "/" opens in a Rich text block goes where the
 * "/" was typed, so the words either side of it must not move or vanish.
 */
describe("placeBlockInRichText", () => {
  const text = (html: string): BroadcastBlock => {
    const block = createBroadcastBlock("richText") as Extract<BroadcastBlock, { kind: "richText" }>
    return { ...block, content: { ...block.content, htmlContent: html, backgroundColor: "#fafafa", padding: 32 } }
  }
  const words = (block: BroadcastBlock) => (block.kind === "richText" ? block.content.htmlContent : null)

  it("puts the block under the words when the \"/\" was on the last line", () => {
    const source = text("<p>one</p>")
    const footer = createBroadcastBlock("footer")
    const next = placeBlockInRichText([source, footer], source.id, "button", { before: "<p>one</p>", after: "" })
    expect(next.map((block) => block.kind)).toEqual(["richText", "button", "footer"])
    expect(next[0].id).toBe(source.id)
    expect(words(next[0])).toBe("<p>one</p>")
  })

  it("cuts the words in two round the block, and the second half keeps the first half's look", () => {
    const source = text("<p>one</p><p>two</p>")
    const next = placeBlockInRichText([source], source.id, "divider", { before: "<p>one</p>", after: "<p>two</p>" })
    expect(next.map((block) => block.kind)).toEqual(["richText", "divider", "richText"])
    expect(next.map(words)).toEqual(["<p>one</p>", null, "<p>two</p>"])
    expect(next[2].id).not.toBe(source.id)
    expect(next[2].content).toMatchObject({ backgroundColor: "#fafafa", padding: 32 })
  })

  it("lets the picked block take an empty block's place", () => {
    const source = text("")
    const next = placeBlockInRichText([source], source.id, "button", { before: "", after: "" })
    expect(next.map((block) => block.kind)).toEqual(["button"])
  })

  it("leaves an empty block as it is when Rich text is picked on it", () => {
    const source = text("")
    const next = placeBlockInRichText([source], source.id, "richText", { before: "", after: "" })
    expect(next).toHaveLength(1)
    expect(next[0].id).toBe(source.id)
  })

  it("changes nothing for a block that is gone", () => {
    const blocks = [text("<p>one</p>")]
    expect(placeBlockInRichText(blocks, "missing", "button", { before: "", after: "" })).toBe(blocks)
  })

  it("puts one of the app's own blocks there, a fresh copy of what its entry holds", () => {
    const entry: AppEmailBlockEntry = {
      key: "just-opened",
      label: "Just opened",
      icon: () => null,
      group: "From the site",
      appKind: "places",
      content: { status: ["open"] },
    }
    const source = text("<p>one</p>")
    const next = placeBlockInRichText([source], source.id, entry, { before: "<p>one</p>", after: "" })
    expect(next[1]).toMatchObject({ kind: "app", appKind: "places", content: { status: ["open"] } })
    expect(next[1].content).not.toBe(entry.content)
  })
})

describe("an app's own block in storage", () => {
  const block = { id: "a1", kind: "app", appKind: "long-gone", content: { words: "kept" } }

  it("is kept whether or not the app still has its kind", () => {
    expect(parseStoredBlocks([block])).toEqual([block])
  })

  it("is refused without a plain key, or with content that isn't an object or is far too big", () => {
    expect(parseStoredBlocks([{ ...block, appKind: "Not A Key" }])).toEqual([])
    expect(parseStoredBlocks([{ ...block, content: ["a"] }])).toEqual([])
    expect(parseStoredBlocks([{ ...block, content: { words: "x".repeat(200_001) } }])).toEqual([])
  })
})
