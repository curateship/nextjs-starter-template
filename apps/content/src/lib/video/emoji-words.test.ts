import { describe, expect, it } from "vitest"

import { byLetterCount, wrapCarouselRuns } from "./carousel-text"
import { EMOJI_SIZE_EM, hasEmoji, splitEmoji, widthWithEmoji } from "./emoji-words"

const emojiIn = (text: string) => splitEmoji(text).flatMap((part) => (part.emoji ? [part.text] : []))

describe("finding the emoji in words", () => {
  it("cuts the words where an emoji starts and ends, every character kept", () => {
    expect(splitEmoji("Rain🔥 walk")).toEqual([
      { text: "Rain", emoji: false },
      { text: "🔥", emoji: true },
      { text: " walk", emoji: false },
    ])
  })

  it.each(["👍🏽", "👨‍👩‍👧", "🇨🇦", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "1️⃣", "❤️", "🏳️‍🌈"])("reads %s as one emoji", (emoji) => {
    expect(emojiIn(`a ${emoji} b`)).toEqual([emoji])
  })

  it("reads emoji side by side one by one", () => {
    expect(emojiIn("🔥☕🇨🇦🇯🇵")).toEqual(["🔥", "☕", "🇨🇦", "🇯🇵"])
  })

  it("leaves digits, letters and the signs the faces draw themselves as they are", () => {
    for (const text of ["", "Top 10 #1 * 5", "© 2026 ™ ®", "♥ ❤ ☀ ⚠ ↗", "→ ★ ✓", "❤\u{FE0E}"]) {
      expect(hasEmoji(text), text).toBe(false)
    }
  })

  it("reads a sign no face draws as an emoji even without its colour marker", () => {
    expect(emojiIn("✔ ☎ ✂ ➡")).toEqual(["✔", "☎", "✂", "➡"])
    expect(emojiIn("☕\u{FE0E} now")).toEqual(["☕\u{FE0E}"])
  })
})

describe("room for emoji", () => {
  const tenEach = (letters: string) => letters.length * 10

  it("counts each emoji as one square, however many code points it has", () => {
    expect(widthWithEmoji("ab👨‍👩‍👧c", 100, tenEach)).toBeCloseTo(30 + EMOJI_SIZE_EM * 100)
  })

  it("leaves words without one to the letters' own measure", () => {
    expect(widthWithEmoji("abc", 100, tenEach)).toBe(30)
  })
})

describe("carousel lines with emoji", () => {
  // A letter is 10 wide and an emoji 24.
  const lines = (text: string, width: number) =>
    wrapCarouselRuns(text, [], width, byLetterCount(20, 0.5)).map((runs) => runs.map((run) => run.text).join(""))

  it("adds no space between a word and the emoji touching it", () => {
    expect(lines("rain🔥 at night", 500)).toEqual(["rain🔥 at night"])
  })

  it("breaks a row of emoji between two of them, never inside one", () => {
    expect(lines("👍🏽👍🏽👍🏽", 50)).toEqual(["👍🏽👍🏽", "👍🏽"])
  })

  it("puts an emoji on a line of its own when even one does not fit", () => {
    expect(lines("🇨🇦🇯🇵", 5)).toEqual(["🇨🇦", "🇯🇵"])
  })
})
