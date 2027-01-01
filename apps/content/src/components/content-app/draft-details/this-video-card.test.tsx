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

function draw(node: React.ReactNode, guest = false, where: "editor" | "content" = "editor") {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root?.render(
      <DraftPlaceProvider value={{ where, card: "panel", guest, showVideo: () => undefined }}>{node}</DraftPlaceProvider>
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
  thumbnails: [],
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

// Tyler's picture, 21 Dec 2026: "revamp video card".
describe("the Video card's parts", () => {
  const ready = { id: "e1", title: "Yonge Street walk", status: "ready", duration_ms: 30_000, ai_parts: [], ai_hand_edited: false }
  const exported = { ...details, exports: { ...details.exports, ready } } as unknown as VideoDraftDetails
  const spend = { total_cents: 12, limit_cents: null, project_total_cents: 40, by_tool: [{ label: "Voiceover", cents: 12 }] }
  const parts = () => [...document.querySelectorAll("section[aria-label]")].map((each) => each.getAttribute("aria-label"))
  const text = () => document.body.textContent ?? ""

  it("plays the export on Content, says where it stands, and has Edit and Download", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={spend} />, false, "content")
    // The export's own length, not the video's minute.
    expect(document.querySelector("button[aria-label=Play]")?.textContent).toBe("0:30")
    expect(text()).toContain("Exported, not posted")
    // When it changed, its format and its length are in Details under it (Polish/22 Part 25).
    expect(text()).not.toContain("Edited just now")
    expect([...document.querySelectorAll("button")].some((each) => each.textContent === "Edit")).toBe(true)
    expect(document.querySelector("a[download]")?.textContent).toBe("Download")
    expect(parts()).toEqual(["Music and voices", "AI"])
  })

  // Polish/18 Part 1: a draft opened only by a double click or its ⋮.
  it("gives a draft Edit on Content, with no player and no Download, and no button in the editor", () => {
    const hasEdit = () => [...document.querySelectorAll("button")].some((each) => each.textContent === "Edit")
    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={null} />, false, "content")
    expect(hasEdit()).toBe(true)
    expect(document.querySelector("video")).toBeNull()
    expect(document.querySelector("a[download]")).toBeNull()
    act(() => root?.unmount())
    host?.remove()

    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={null} />)
    expect(hasEdit()).toBe(false)
  })

  it("has no player, buttons or standing in the editor, which has them itself, and still says when it changed", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={spend} />)
    expect(document.querySelector("video")).toBeNull()
    expect(document.querySelector("a[download]")).toBeNull()
    expect(text()).not.toContain("Exported, not posted")
    expect(text()).toContain("Edited just now")
  })

  it("keeps a finished video's posts and drafts in a part of their own, and says its copy's words", () => {
    draw(
      <ThisVideoCard details={exported} live={null} sounds={[]} spend={spend} status={{ words: "Posted to YouTube", more: <p>YouTube as Sam</p> }} />,
      false,
      "content"
    )
    expect(text()).toContain("Posted to YouTube")
    expect(text()).not.toContain("not posted")
    expect(parts()).toEqual(["Status", "Music and voices", "AI"])
  })

  it("says there is none with no music, and lists each sound otherwise", () => {
    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={null} />)
    expect(document.querySelector("section[aria-label='Music and voices']")?.textContent).toBe("Music and voicesNone in this video")
    act(() => root?.unmount())
    host?.remove()
    draw(<ThisVideoCard details={details} live={null} sounds={[{ clipId: "s1", name: "Rain", startMs: 5_000 }]} spend={null} />)
    expect(document.querySelector("section[aria-label='Music and voices']")?.textContent).toBe("Music and voices1 in this videoRain0:05")
  })

  it("has what AI made and what was spent under AI, by tool too", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={spend} />)
    const ai = document.querySelector("section[aria-label=AI]")?.textContent ?? ""
    expect(ai).toContain("Nothing here was made by AI.")
    expect(ai).toContain("Video spend$0.12")
    expect(ai).toContain("Project spend$0.40")
    expect(ai).toContain("LimitNone")
    expect(ai).toContain("Voiceover$0.12")
  })

  it("shows a guest what AI made and no spend, and no AI part before the first export", () => {
    draw(<ThisVideoCard details={exported} live={null} sounds={[]} spend={null} />, true, "content")
    expect(parts()).toEqual(["Music and voices", "AI"])
    expect(text()).not.toContain("spend")
    // A guest is never told where it went out.
    expect(text()).not.toContain("not posted")
    act(() => root?.unmount())
    host?.remove()
    draw(<ThisVideoCard details={details} live={null} sounds={[]} spend={null} />, true)
    expect(parts()).toEqual(["Facts", "Music and voices"])
  })
})
