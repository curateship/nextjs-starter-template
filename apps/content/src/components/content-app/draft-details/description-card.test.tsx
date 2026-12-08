// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => null,
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { DescriptionCard, FoldedText } from "@/components/content-app/draft-details/video-draft-cards"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

function draw(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root?.render(
      <DraftPlaceProvider value={{ where: "content", card: "panel", guest: false, showVideo: () => undefined }}>{node}</DraftPlaceProvider>
    )
  )
}

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

const showAll = () => [...document.querySelectorAll("button")].filter((button) => button.textContent === "Show all")
const warning = () => [...document.querySelectorAll("p")].find((line) => line.textContent?.includes("of 5,000 characters"))

describe("the Description card", () => {
  // Polish/10 Part 8: past YouTube's 5,000 the card says so, in red, as Tools does.
  it("warns past 5,000 characters and says nothing at 5,000", () => {
    draw(<DescriptionCard videoId="v1" saved={"a".repeat(5_001)} />)
    expect(warning()?.textContent).toBe("5,001 of 5,000 characters. YouTube will refuse it until it is shorter.")
    expect(warning()?.className).toContain("text-destructive")
    act(() => root?.unmount())
    host?.remove()

    draw(<DescriptionCard videoId="v1" saved={"a".repeat(5_000)} />)
    expect(warning()).toBeUndefined()
  })

  // Polish/10 Part 15: its Show all is drawn as the panel's other Show all.
  it("draws Show all as Came from's Show all", () => {
    const long = Array.from({ length: 12 }, (_, line) => `Line ${line}`).join("\n")
    draw(
      <>
        <DescriptionCard videoId="v1" saved={long} />
        <FoldedText text={long} />
      </>
    )
    const [description, folded] = showAll()
    expect(description.className).toContain("text-muted-foreground")
    expect(description.className).toContain("hover:underline")
    expect(description.className).toBe(folded.className)
  })
})
