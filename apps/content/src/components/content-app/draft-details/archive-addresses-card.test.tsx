// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { DraftPlaceProvider } from "@/components/content-app/draft-details/draft-card"
import { TooltipProvider } from "@/components/ui/tooltip"
import { YOUTUBE_ADDRESS_MESSAGE } from "@/lib/video/archived-videos"

/** The YouTube and cloud drive card (archived-videos.md): each box saves itself, and keeps what was typed when it can't. */
const calls = vi.hoisted(() => ({ save: vi.fn(), toast: vi.fn() }))
vi.mock("@/lib/api/video/archived-videos", () => ({
  saveArchivedAddresses: calls.save,
  getArchivedErrorMessage: () => "That did not go through. Try again.",
}))
vi.mock("@/components/shell/shell-layout", () => ({ useShellRuntime: () => ({ reportSaveStatus: () => undefined }) }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: calls.toast, dismissErrorToast: vi.fn() }))

const { ArchiveAddressesCard } = await import("@/components/content-app/draft-details/archive-addresses-card")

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
beforeEach(() => {
  calls.save.mockReset()
  calls.toast.mockReset()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})

async function mount() {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root!.render(
      <TooltipProvider>
        <DraftPlaceProvider value={{ where: "content", card: "panel", guest: false, showVideo: () => undefined }}>
          <ArchiveAddressesCard videoId="v1" saved={{ goAt: null, unfinished: false, youtubeUrl: null, cloudDriveUrl: null }} />
        </DraftPlaceProvider>
      </TooltipProvider>
    )
  )
}

const box = (label: string) => {
  const id = [...document.querySelectorAll("label")].find((each) => each.textContent === label)!.htmlFor
  return document.getElementById(id) as HTMLInputElement
}

/** Types into a box and presses Enter. */
async function type(label: string, text: string) {
  const input = box(label)
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
}

describe("the YouTube and cloud drive card", () => {
  it("saves one box on its own and then offers to open it", async () => {
    calls.save.mockResolvedValue({ youtubeUrl: null, cloudDriveUrl: "https://drive.google.com/a" })
    await mount()
    expect(document.querySelector("a")).toBeNull()
    await type("Cloud drive address", "drive.google.com/a")
    expect(calls.save).toHaveBeenCalledExactlyOnceWith("v1", { drive: "drive.google.com/a" })
    const open = document.querySelector("a")!
    expect(open.getAttribute("href")).toBe("https://drive.google.com/a")
    expect(open.rel).toBe("noreferrer")
  })

  it("says what is wrong under the box and sends nothing when it isn't a YouTube address", async () => {
    await mount()
    await type("YouTube address", "https://vimeo.com/1")
    expect(calls.save).not.toHaveBeenCalled()
    expect(box("YouTube address").getAttribute("aria-invalid")).toBe("true")
    expect(document.body.textContent).toContain(YOUTUBE_ADDRESS_MESSAGE)
  })

  it("keeps what was typed when the save fails", async () => {
    calls.save.mockRejectedValue(new Error("offline"))
    await mount()
    await type("YouTube address", "https://youtu.be/abcdefghijk")
    expect(box("YouTube address").value).toBe("https://youtu.be/abcdefghijk")
    expect(box("YouTube address").getAttribute("aria-invalid")).toBe("true")
    expect(calls.toast).toHaveBeenCalledWith("That did not go through. Try again.")
  })
})
