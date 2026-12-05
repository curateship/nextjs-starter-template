// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { PreparationOverlay } from "@/components/video-editor/media-preparation-overlay"
import { WaitingUploadRow } from "@/components/video-editor/studio-upload-row"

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

async function mount(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root?.render(<TooltipProvider>{node}</TooltipProvider>))
}
const button = (name: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === name || each.getAttribute("aria-label") === name) as HTMLElement

const preparing = {
  file_type: "video",
  proxy_status: "generating",
  proxy_stage: "converting" as const,
  proxy_progress: 28,
  proxy_note: null,
  filmstrip_status: null,
  filmstrip_stage: null,
  filmstrip_progress: null,
}

describe("a video getting ready in the Media panel (Misc 4)", () => {
  it("says its step and percent with a dash, over the video, with a bar", async () => {
    await mount(<PreparationOverlay item={preparing} />)
    const status = document.querySelector('[role="status"]')!
    expect(status.textContent).toContain("Making the smooth copy - 28%")
    expect(status.className).toContain("absolute")
    expect(status.className).toContain("pointer-events-none")
    // Dark with white words in either theme (Tyler, 5 Dec 2026).
    expect(status.className).toContain("bg-black/60")
    expect(status.className).toContain("text-white")
    expect(document.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("28")
  })

  it("draws nothing once the video is ready", async () => {
    await mount(<PreparationOverlay item={{ ...preparing, proxy_status: "ready", filmstrip_status: "ready" }} />)
    expect(document.querySelector('[role="status"]')).toBeNull()
  })
})

describe("files waiting to upload (Misc 4)", () => {
  it("names a waiting file, says Waiting, and cancels it", async () => {
    const onCancel = vi.fn()
    await mount(<WaitingUploadRow name="DJI_0007.MP4" onCancel={onCancel} />)
    expect(document.querySelector('[role="status"]')?.textContent).toContain("DJI_0007.MP4Waiting")
    await act(async () => button("Cancel DJI_0007.MP4").click())
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
