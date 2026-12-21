// @vitest-environment jsdom
import * as React from "react"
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
// The ⋮ has its own reads and is not under test.
vi.mock("@/components/shared/notes/tabbed-menu", () => ({ TabbedMenu: () => null }))

import { ArchiveItemPanel, type CopyStatus } from "@/components/archive/archive-item-panel"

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

async function draw(item: object, cards?: (copy: unknown, status: CopyStatus | undefined) => React.ReactNode) {
  loadArchiveItem.mockResolvedValue(item)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(<ArchiveItemPanel itemId="i1" canManage onChanged={() => undefined} onOpen={() => undefined} cards={cards} />))
}

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

const text = () => host?.textContent ?? ""

describe("an uploaded video's Video card (draft-panel.md)", () => {
  it("plays the file, says where it stands and when it was added, and has Download and no Edit", async () => {
    await draw(upload)
    expect(document.querySelector("button[aria-label=Play]")?.textContent).toBe("1:30")
    expect(text()).toContain("Uploaded, not posted")
    expect(text()).toContain("Added Dec 17, 2026")
    expect(text()).toContain("1920 × 1080")
    expect(document.querySelector("a[download]")?.textContent).toBe("Download")
    expect([...document.querySelectorAll("button")].some((each) => each.textContent === "Edit")).toBe(false)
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
    expect(document.querySelector("a[download]")).toBeNull()
  })
})

describe("the status a finished draft's own cards are given", () => {
  it("is a video's words, with its posts and drafts only when it has any", async () => {
    const cards = vi.fn((_copy: unknown, _status: CopyStatus | undefined) => null)
    await draw({ ...upload, source: "editor" }, cards)
    expect(cards.mock.lastCall?.[1]).toEqual({ words: "Exported, not posted", more: null })
  })

  it("is nothing for a carousel, whose Status card says it", async () => {
    const cards = vi.fn((_copy: unknown, _status: CopyStatus | undefined) => null)
    await draw({ ...upload, kind: "carousel", source: "editor", slideFiles: [{ kind: "image", url: "https://media.test/1.jpg" }] }, cards)
    expect(cards.mock.lastCall?.[1]).toBeUndefined()
    expect(text()).toContain("Exported, not posted.")
  })
})
