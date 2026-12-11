// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

const navigate = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => null,
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { ExportsCard } from "@/components/content-app/draft-details/draft-export-cards"
import type { DraftArchiveCopy, DraftExports } from "@/lib/content-app/draft-details"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  navigate.mockReset()
})

// One finished export; its row list is left out, so only the card's foot is under test.
const exports = { newest: [], ready: { id: "export-1" }, total: 1, sharedIds: [] } as unknown as DraftExports

const copy = (status: string): DraftArchiveCopy => ({
  id: "item-1",
  projectId: "project-1",
  kind: "video",
  status,
  title: "Young street walk",
  coverUrl: "",
  createdAt: "2026-12-09T10:00:00Z",
  exportedAt: "2026-12-09T10:00:00Z",
  posts: [],
  drafts: [],
})

function draw(wentOut: DraftArchiveCopy[], channels: number) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root?.render(
      <DraftPlaceProvider value={{ where: "content", card: "panel", guest: false, showVideo: () => undefined }}>
        <ExportsCard exports={exports} youtube={{ projectId: "project-1", wentOut, channels }} onChanged={() => undefined} />
      </DraftPlaceProvider>
    )
  )
}

const button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.trim() === name)

describe("Post to YouTube on the Exports card (draft-panel.md, Features/08 Part 6)", () => {
  it("opens the project's YouTube with New post open on the export's Archive item", () => {
    draw([copy("ready")], 1)
    act(() => button("Post to YouTube")!.click())
    expect(navigate).toHaveBeenCalledWith({ to: "/admin/projects/$projectId", params: { projectId: "project-1" }, search: { network: "youtube", newPost: "item-1" } })
  })

  it("says the project has no YouTube channel, and still opens New post to add one", () => {
    draw([copy("ready")], 0)
    expect(host!.textContent).toContain("This project has no YouTube channel yet.")
    // The button is named for what it does, opening New post (Polish/13 Part 27).
    expect(button("Post to YouTube")).toBeTruthy()
  })

  it("waits while the copy is still arriving, and shows nothing with no copy at all", () => {
    draw([copy("copying")], 1)
    expect(button("Getting it into the Archive")?.disabled).toBe(true)
    expect(button("Post to YouTube")).toBeUndefined()
    act(() => root?.unmount())
    host?.remove()
    draw([], 1)
    expect(button("Getting it into the Archive")).toBeUndefined()
    expect(button("Post to YouTube")).toBeUndefined()
  })
})
