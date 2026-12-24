// @vitest-environment jsdom
import * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

const loadEmojiDrawings = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/video/emoji-drawings", () => ({ EMOJI_DRAWINGS_MAX: 50, loadEmojiDrawings }))

import { EmojiWords } from "./emoji-words"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const pages: ReturnType<typeof createRoot>[] = []

/** Draws the words, and answers their text before the pictures were read. */
async function show(words: React.ReactNode) {
  const page = document.createElement("div")
  const root = createRoot(page)
  pages.push(root)
  let before: string | null = null
  await React.act(async () => {
    root.render(<Early onDrawn={() => void (before ??= page.textContent)}>{words}</Early>)
  })
  return { page, before }
}

function Early({ children, onDrawn }: { children: React.ReactNode; onDrawn: () => void }) {
  React.useLayoutEffect(() => onDrawn(), [onDrawn])
  return children
}

const pictures = (page: HTMLElement) => [...page.querySelectorAll("img")].map((picture) => `${picture.alt} ${picture.getAttribute("src")}`)

afterEach(async () => {
  await React.act(async () => pages.splice(0).forEach((root) => root.unmount()))
  loadEmojiDrawings.mockReset()
})

describe("words with emoji on the page", () => {
  it("shows the browser's own emoji, then the export's picture, asking once for all the words", async () => {
    loadEmojiDrawings.mockResolvedValue({ "🔥": "data:fire", "☕": "data:coffee" })
    const { page, before } = await show([<EmojiWords key="1" text="Rain 🔥 walk, " />, <EmojiWords key="2" text="☕ and 🔥" />])
    expect(before).toBe("Rain 🔥 walk, ☕ and 🔥")
    expect(loadEmojiDrawings.mock.calls).toEqual([[["🔥", "☕"]]])
    expect(pictures(page)).toEqual(["🔥 data:fire", "☕ data:coffee", "🔥 data:fire"])
    expect(page.textContent).toBe("Rain  walk,  and ")
  })

  it("asks for nothing when there is no emoji", async () => {
    const { page } = await show(<EmojiWords text="Rain walk" />)
    expect(page.innerHTML).toBe("Rain walk")
    expect(loadEmojiDrawings).not.toHaveBeenCalled()
  })

  it("keeps the browser's emoji when the read fails, and asks again for the next words", async () => {
    loadEmojiDrawings.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ "🌧️": "data:rain" })
    expect((await show(<EmojiWords text="🌧️" />)).page.textContent).toBe("🌧️")
    expect(pictures((await show(<EmojiWords text="🌧️" />)).page)).toEqual(["🌧️ data:rain"])
  })

  it("leaves the square empty in a pass behind the letters, and for an emoji with no picture", async () => {
    loadEmojiDrawings.mockResolvedValue({ "🇨🇶": null, "✨": "data:sparkles" })
    const { page } = await show([<EmojiWords key="1" text="✨" hidden />, <EmojiWords key="2" text="🇨🇶" />])
    expect(page.querySelectorAll("span")).toHaveLength(2)
    expect(pictures(page)).toEqual([])
    expect(page.textContent).toBe("")
  })
})
