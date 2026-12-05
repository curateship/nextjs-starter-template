// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { DraftCard, type ContentDraft } from "@/components/content-app/content-layout"
import { useDraftActions } from "@/components/content-app/draft-actions"
import { TooltipProvider } from "@/components/ui/tooltip"

const calls = vi.hoisted(() => ({
  duplicateVideo: vi.fn(async () => ({ id: "copy" })),
  deleteVideos: vi.fn(async () => ({ deleted_ids: ["v1"], failed_ids: [] })),
  deleteCarousels: vi.fn(async () => undefined),
  removeThumbnails: vi.fn(async () => ({ ok: true })),
}))

vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/api/video/project-videos", () => ({
  duplicateProjectVideo: calls.duplicateVideo,
  deleteProjectVideos: calls.deleteVideos,
  loadVideoDeleteSummary: async (ids: string[]) => ({ videos: ids.length, exports: 0 }),
}))
vi.mock("@/lib/api/video/carousels", () => ({
  deleteCarousels: calls.deleteCarousels,
  duplicateCarousel: vi.fn(),
  getCarouselErrorMessage: String,
  loadCarouselDeleteSummary: async (ids: string[]) => ({ carousels: ids.length, exports: 0 }),
  makeVideoFromCarousel: vi.fn(),
  markCarouselTemplate: vi.fn(),
  renameCarousel: vi.fn(),
}))
vi.mock("@/lib/api/video/thumbnails", () => ({ removeThumbnails: calls.removeThumbnails, getThumbnailErrorMessage: String }))
vi.mock("@/lib/api/video/projects", () => ({ getProjectErrorMessage: String }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
})

const at = "2026-12-05T10:00:00.000Z"
const DRAFTS: ContentDraft[] = [
  { kind: "video", id: "v1", name: "Union Station", durationMs: 1_212_000, updatedAt: at, thumbnailUrl: null, fromRun: null, aspect: "9:16" },
  { kind: "carousel", id: "c1", name: "Five hooks", slides: 5, updatedAt: at, thumbnailUrl: null, isTemplate: false, cover: null, format: "portrait" as never },
  { kind: "thumbnail", id: "t1", name: "Wide thumbnail", updatedAt: at, thumbnailUrl: null, shape: "wide", forVideo: null, design: { layers: [] } as never },
]

/** The Content tab's draft cards and their right-click menus, as `archive-items-panel.tsx` draws them. */
function Drafts() {
  const [selecting, setSelecting] = React.useState(false)
  const actions = useDraftActions({ massSelect: { on: selecting, onToggle: () => setSelecting(!selecting) }, onChanged: () => undefined })
  return (
    <>
      {DRAFTS.map((draft) => (
        <DraftCard
          key={draft.id}
          draft={draft}
          onOpen={() => undefined}
          tick={selecting ? { ticked: false, onToggle: () => undefined } : null}
          onRightClick={(x, y) => actions.openMenu(draft, x, y)}
        />
      ))}
      <button type="button" onClick={() => actions.askToDelete(DRAFTS)}>
        Delete all three
      </button>
      {actions.elements}
    </>
  )
}

async function mount() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <Drafts />
      </TooltipProvider>
    )
  )
}

const card = (name: string) => [...document.querySelectorAll("button")].find((button) => button.textContent?.includes(name))!.parentElement!
async function rightClick(element: Element) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 }))
  })
}
const menu = () => [...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim())

describe("a draft's right-click on a project's Content (Misc 4)", () => {
  it("opens Mass select, Duplicate and Delete on a video, and Mass select and Delete on a thumbnail", async () => {
    await mount()
    await rightClick(card("Union Station"))
    expect(menu()).toEqual(["Mass select", "Duplicate", "Delete"])
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Duplicate")) as HTMLElement).click())
    expect(calls.duplicateVideo).toHaveBeenCalledWith("v1")

    await rightClick(card("Wide thumbnail"))
    expect(menu()).toEqual(["Mass select", "Delete"])
    // A carousel keeps its own.
    await rightClick(card("Five hooks"))
    expect(menu()).toEqual(["Mass select", "Rename", "Duplicate", "Make a video", "Offer as template", "Delete"])
  })

  it("ticks every kind once Mass select is pressed", async () => {
    await mount()
    await rightClick(card("Wide thumbnail"))
    await act(async () => ([...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.includes("Mass select")) as HTMLElement).click())
    expect(document.querySelectorAll('[role="checkbox"]')).toHaveLength(3)
  })

  it("asks once and deletes a video, a carousel and a thumbnail together", async () => {
    await mount()
    await act(async () => ([...document.querySelectorAll("button")].find((button) => button.textContent === "Delete all three") as HTMLElement).click())
    expect(document.body.textContent).toContain("Delete 3 drafts?")
    expect(document.body.textContent).toContain("This deletes 1 video, 1 carousel and 1 thumbnail and their history.")
    const confirm = [...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')].find((button) => button.textContent === "Delete") as HTMLElement
    await act(async () => confirm.click())
    expect(calls.deleteVideos).toHaveBeenCalledWith(["v1"])
    expect(calls.deleteCarousels).toHaveBeenCalledWith(["c1"])
    expect(calls.removeThumbnails).toHaveBeenCalledWith(["t1"])
  })
})
