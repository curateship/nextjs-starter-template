// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const calls = vi.hoisted(() => ({
  binThings: vi.fn(async () => ({ binned: 1 })),
  deleteProjectVideos: vi.fn(async () => ({ failed_ids: [] })),
  loadVideoDeleteSummary: vi.fn(async () => ({ videos: 1, exports: 0 })),
}))
vi.mock("@/lib/api/archive/items", () => ({ binThings: calls.binThings, getArchiveErrorMessage: () => "bin failed" }))
vi.mock("@/lib/api/video/project-videos", () => ({
  deleteProjectVideos: calls.deleteProjectVideos,
  duplicateProjectVideo: vi.fn(),
  loadVideoDeleteSummary: calls.loadVideoDeleteSummary,
  moveProjectVideos: vi.fn(),
  renameProjectVideo: vi.fn(),
}))
vi.mock("@/lib/api/video/carousels", () => ({
  deleteCarousels: vi.fn(),
  duplicateCarousel: vi.fn(),
  getCarouselErrorMessage: () => "failed",
  loadCarouselDeleteSummary: vi.fn(),
  renameCarousel: vi.fn(),
}))
vi.mock("@/lib/api/video/projects", () => ({ getProjectErrorMessage: () => "failed" }))
const toast = vi.hoisted(() => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ ...toast, useErrorToast: () => {} }))
vi.mock("@/components/content-app/draft-details/use-trim-to-used", () => ({ useTrimToUsed: () => ({ started: () => false, busy: false, ask: vi.fn(), dialog: null }) }))
vi.mock("@/components/content-app/use-archive-video", () => ({ useArchiveVideo: () => ({ ask: vi.fn(), busy: false, dialog: null }) }))
vi.mock("@/components/content-app/use-share-link", () => ({ useShareLink: () => ({ dialog: null }) }))
vi.mock("@/components/content-app/share-link-rows", () => ({ ShareLinkRows: () => null }))
vi.mock("@/components/video-editor/words-to-avoid-note", () => ({ WordsToAvoidNote: () => null }))
vi.mock("@/components/content-app/draft-details/move-to-row", () => ({ MoveToRow: () => null }))
// The ⋮ itself is the design's own; here it is always open.
vi.mock("@/components/shared/notes/tabbed-menu", () => ({
  TabbedMenu: ({ tabs }: { tabs: { value: string; content: React.ReactNode }[] }) => <div>{tabs.map((tab) => <div key={tab.value}>{tab.content}</div>)}</div>,
}))

import { DraftMenu } from "@/components/content-app/draft-details/draft-menu"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let host: HTMLDivElement
let root: Root
const order: string[] = []
const onDeleted = vi.fn(() => void order.push("deleted"))

beforeEach(() => {
  vi.clearAllMocks()
  order.length = 0
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
})

const draw = (toBin: boolean) =>
  act(async () =>
    root.render(
      <DraftMenu
        kind="video"
        id="v1"
        name="Harbour walk"
        onRenamed={() => {}}
        onDuplicated={() => {}}
        onDeleted={onDeleted}
        saveFirst={async () => void order.push("saved")}
        toBin={toBin}
      />
    )
  )
const row = (words: string) => [...document.querySelectorAll("button")].find((button) => button.textContent?.trim() === words)

it("sends a finished video to the Bin without asking, after its last edit is saved", async () => {
  await draw(true)
  expect(row("Delete")).toBeUndefined()
  await act(async () => row("Move to the Bin")!.click())
  expect(calls.binThings).toHaveBeenCalledWith([{ kind: "video", id: "v1" }])
  expect(calls.deleteProjectVideos).not.toHaveBeenCalled()
  expect(order).toEqual(["saved", "deleted"])
})

it("stays put and says why when the Bin refuses it", async () => {
  calls.binThings.mockRejectedValueOnce(new Error("no"))
  await draw(true)
  await act(async () => row("Move to the Bin")!.click())
  expect(toast.showErrorToast).toHaveBeenCalledWith("bin failed")
  expect(onDeleted).not.toHaveBeenCalled()
})

it("still asks before it deletes a draft for good", async () => {
  await draw(false)
  await act(async () => row("Delete")!.click())
  expect(calls.binThings).not.toHaveBeenCalled()
  expect(calls.deleteProjectVideos).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Delete Harbour walk?")
  await act(async () => row("Delete video")!.click())
  expect(calls.deleteProjectVideos).toHaveBeenCalledWith(["v1"])
  expect(onDeleted).toHaveBeenCalled()
})
