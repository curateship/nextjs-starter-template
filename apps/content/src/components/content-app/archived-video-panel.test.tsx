// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// Reached through the panel's cards, and both look for files beside the server.
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
vi.mock("@/lib/api/content-app/draft-details", () => ({ loadVideoDraftDetails: () => new Promise(() => {}), getDraftDetailsErrorMessage: () => "failed" }))

import { ArchivedVideoPanel } from "@/components/content-app/archived-video-panel"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const undo = vi.fn()
const draw = (archivedFiles: object) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <ArchivedVideoPanel
          projectId="p1"
          draft={{ kind: "video", id: "v1", name: "Walk", status: "archived", archivedFiles } as never}
          actions={{ actionsFor: () => [{ tick: "archive", label: "Undo Archived", icon: () => null, act: undo }] } as never}
        />
      </TooltipProvider>
    )
  )
const dot = () => document.querySelector<HTMLElement>('[data-slot="record-status"]')!

it("says when its files go behind its dot, and has Undo Archived in the footer", async () => {
  await draw({ goAt: new Date(Date.now() + 3_600_000).toISOString(), unfinished: false })
  expect(dot().getAttribute("aria-label")).toBe("Status: Archived, needs a look")
  await act(async () => dot().click())
  expect(document.body.textContent).toContain("Undo Archived works until then.")
  const button = [...container.querySelectorAll("button")].find((each) => each.textContent?.trim() === "Undo Archived")!
  await act(async () => button.click())
  expect(undo).toHaveBeenCalled()
})

it("has nothing to look at once its files are gone", async () => {
  await draw({ goAt: null, unfinished: false })
  expect(dot().getAttribute("aria-label")).toBe("Status: Archived")
})
