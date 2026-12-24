import { describe, expect, it } from "vitest"

import { EMOJI_CHOICES } from "@/lib/video/emoji-list"
import { BUILT_IN_STICKERS } from "@/lib/video/stickers"
import { loadResvg } from "@/server/video/text-measure"

import { emojiDrawing } from "./emoji-drawings"

function drawingOf(emoji: string) {
  const address = emojiDrawing(emoji)
  return address ? Buffer.from(address.split(",")[1], "base64").toString() : null
}

describe("the picture for an emoji", () => {
  it.each(["🔥", "👍🏽", "👨‍👩‍👧", "1️⃣", "❤️", "✔", "🇨🇦", "🇯🇵", "🇦🇨", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"])("draws %s", (emoji) => {
    const { Resvg } = loadResvg()
    const picture = new Resvg(drawingOf(emoji)!).render()
    const seen = picture.pixels.filter((_, at) => at % 4 === 3 && picture.pixels[at] > 200).length
    expect(seen).toBeGreaterThan(1_000)
  })

  it("gives a skin tone its own picture", () => {
    expect(drawingOf("👍🏽")).not.toBe(drawingOf("👍"))
  })

  it("gives the colour and plain text markers no say in the picture", () => {
    expect(emojiDrawing("❤️")).toBe(emojiDrawing("❤"))
    expect(emojiDrawing("☕\u{FE0E}")).toBe(emojiDrawing("☕"))
  })

  it("has one for every emoji the app offers", () => {
    const offered = [...EMOJI_CHOICES.map((each) => each.emoji), ...BUILT_IN_STICKERS.flatMap((each) => (each.kind === "emoji" ? [each.emoji] : []))]
    expect(offered.filter((emoji) => !emojiDrawing(emoji))).toEqual([])
  })

  it("answers null for a flag the set leaves out, and for words", () => {
    expect(emojiDrawing("🇨🇶")).toBeNull()
    expect(emojiDrawing("constructor")).toBeNull()
  })
})
