// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, search }: { children: React.ReactNode; search?: { run?: string } }) => <a data-run={search?.run}>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => null,
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { DraftStandingLines, ThisVideoCard } from "@/components/content-app/draft-details/video-draft-cards"
import type { VideoDraftDetails } from "@/lib/content-app/draft-details"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

function draw(node: React.ReactNode, guest = false) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root?.render(
      <DraftPlaceProvider value={{ where: "editor", card: "panel", guest, showVideo: () => undefined }}>{node}</DraftPlaceProvider>
    )
  )
}

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

const details = {
  id: "v1",
  projectId: "p1",
  name: "Yonge Street walk",
  aspect: "16:9",
  durationMs: 60_000,
  clipCount: 3,
  lanes: 2,
  updatedAt: new Date().toISOString(),
  lastEditedBy: null,
  template: null,
  footage4k: false,
  originalsDeleted: false,
  saved: null,
  exports: { jobs: [], sharedIds: [] },
  wentOut: [],
  fromRun: { runId: "run-1", flowName: "Transcript to video" },
} as unknown as VideoDraftDetails

const flowRow = () => [...document.querySelectorAll("*")].find((each) => each.children.length === 0 && each.textContent === "Flow")

describe("the flow that made a video", () => {
  // Tyler, 20 Dec 2026: "put this in the video card", of "Made by the flow … Open the run" over the cards.
  it("is a Flow row of the Video card, its name opening the run", () => {
    draw(
      <>
        <DraftStandingLines exports={details.exports} wentOut={[]} standing={false} />
        <ThisVideoCard details={details} live={null} sounds={[]} spend={null} />
      </>
    )
    expect(flowRow()).toBeDefined()
    const link = document.querySelector("a[data-run]")
    expect(link?.textContent).toBe("Transcript to video")
    expect(link?.getAttribute("data-run")).toBe("run-1")
    expect(document.body.textContent).not.toContain("Made by the flow")
    expect(document.body.textContent).not.toContain("Open the run")
  })

  it("gives a guest the name only, and a video no flow made has no Flow row", () => {
    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={null} />, true)
    expect(document.body.textContent).toContain("Transcript to video")
    expect(document.querySelector("a[data-run]")).toBeNull()
    act(() => root?.unmount())
    host?.remove()

    draw(<ThisVideoCard details={{ ...details, fromRun: null }} live={null} sounds={[]} spend={null} />)
    expect(flowRow()).toBeUndefined()
  })
})

// Tyler, 20 Dec 2026: "Move the status card into the video card", and "Remove the what ai made card and move under
// here in the video card", of AI spent.
describe("Status and What AI made in the Video card", () => {
  const ready = { id: "e1", title: "Yonge Street walk", status: "ready", ai_parts: [], ai_hand_edited: false }
  const exported = { ...details, exports: { ...details.exports, ready } } as unknown as VideoDraftDetails
  const spend = { total_cents: 12, limit_cents: null, project_total_cents: 40, by_tool: [] }
  const headings = () => [...document.querySelectorAll("section[aria-label]")].map((each) => each.getAttribute("aria-label"))

  it("sits after the facts, with What AI made under AI spent, in the editor too", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={spend} status={<p>Exported, not posted.</p>} />)
    expect(headings()).toEqual(["Status", "Music and voices", "AI spent", "What AI made"])
    expect(document.querySelector("section[aria-label=Status]")?.textContent).toContain("Exported, not posted.")
  })

  it("leaves both out for a video with no status given and no finished export", () => {
    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={spend} />)
    expect(headings()).toEqual(["Music and voices", "AI spent"])
  })

  it("keeps What AI made for a guest, who has no AI spent", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={null} />, true)
    expect(headings()).toEqual(["Music and voices", "What AI made"])
  })
})
