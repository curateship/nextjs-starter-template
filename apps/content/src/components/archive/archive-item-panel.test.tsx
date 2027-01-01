// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

const loadArchiveItem = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => vi.fn(),
  useRouter: () => null,
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
vi.mock("@/lib/api/archive/items", () => ({
  loadArchiveItem,
  getArchiveErrorMessage: () => "failed",
}))

import { ArchiveItemPanel } from "@/components/archive/archive-item-panel"
import { copyStatus } from "@/components/archive/archive-item-parts"
import { TooltipProvider } from "@/components/ui/tooltip"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let root: Root | null = null
let host: HTMLDivElement | null = null

const upload = {
  id: "i1",
  projectId: "p1",
  kind: "video",
  status: "ready",
  source: "upload",
  title: "Queen Street",
  description: "",
  caption: "",
  captions: {},
  aspect: "16:9",
  width: 1920,
  height: 1080,
  durationMs: 90_000,
  fileSize: 5_000_000,
  language: null,
  hasSubtitles: false,
  slideFiles: [],
  fileUrl: "https://media.test/queen.mp4",
  coverUrl: "",
  shapes: [],
  posts: [],
  posted: 0,
  drafts: [],
  draftChoices: [],
  deletedAt: null,
  createdAt: "2026-12-17T12:00:00Z",
  canDownload: true,
}

const post = { network: "youtube", handle: "Sam", postedAt: "2026-12-18T12:00:00Z", status: "posted", views: 120, url: null, days: [] }

const PIN = { tick: "pin", label: "Pin", icon: () => null, act: () => undefined }

async function draw(item: object, { canManage = true } = {}) {
  loadArchiveItem.mockResolvedValue(item)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <ArchiveItemPanel
          card={item as never}
          canManage={canManage}
          work={{ busy: false } as never}
          actions={{ actionsFor: () => [PIN], move: vi.fn(), rename: vi.fn() } as never}
          skip={() => undefined}
        />
      </TooltipProvider>
    )
  )
}

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

const text = () => host?.textContent ?? ""

const buttons = () => [...document.querySelectorAll("button")].map((each) => each.textContent)

describe("an upload's panel (archive.md)", () => {
  it("plays a video in its Video card, says where it stands, and keeps the facts in Details", async () => {
    await draw(upload)
    expect(document.querySelector("button[aria-label=Play]")?.textContent).toBe("1:30")
    expect(text()).toContain("Uploaded, not posted")
    expect(text()).toContain("Added")
    expect(text()).toContain("Dec 17, 2026")
    expect(text()).toContain("1920 × 1080")
    expect(document.querySelector('[data-slot="record-status"]')?.getAttribute("aria-label")).toContain("Status: Uploaded")
    // It has no editor here.
    expect(buttons()).not.toContain("Open in the editor")
    // Nothing to say of posts or drafts, so no empty part with a line over it.
    expect(document.querySelector("section[aria-label=Status]")).toBeNull()
  })

  it("lists its posts and the networks to tick, and has no Download where the file may not be had", async () => {
    await draw({ ...upload, posts: [post], draftChoices: ["tiktok"], canDownload: false })
    expect(text()).toContain("Posted to YouTube")
    expect(text()).not.toContain("not posted")
    const status = document.querySelector("section[aria-label=Status]")
    expect(status?.textContent).toContain("120 views")
    expect(status?.querySelector("[role=checkbox]")).toBeTruthy()
    expect(buttons()).not.toContain("Download")
    expect(buttons()).toContain("Pin")
  })

  it("gives a guest Download and nothing that changes it", async () => {
    await draw(upload, { canManage: false })
    expect(buttons()).toContain("Download")
    expect(buttons()).not.toContain("Pin")
    expect(text()).not.toContain("Move to")
  })
})

describe("the status a finished draft's own cards are given", () => {
  it("is its words, with its posts and drafts only when it has any", () => {
    expect(copyStatus({ ...upload, source: "editor" } as never, true, () => undefined)).toEqual({ words: "Exported, not posted", more: null })
  })
})
