// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ShareLinkRows } from "@/components/content-app/share-link-rows"
import type { ShareLink } from "@/components/content-app/use-share-link"

const calls = vi.hoisted(() => ({
  load: vi.fn(async (): Promise<{ token: string; expired: boolean } | null> => ({ token: "abc", expired: false })),
  toast: vi.fn(),
  copied: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/video/export-shares", () => ({ loadExportShare: calls.load, getExportShareErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: calls.toast, dismissErrorToast: vi.fn() }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Object.defineProperty(navigator, "clipboard", { value: { writeText: calls.copied }, configurable: true })

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  vi.clearAllMocks()
})

const onManage = vi.fn()
function draw(link: Partial<ShareLink>) {
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  const whole = { job: { id: "e1" }, shared: false, manage: vi.fn(), onChanged: vi.fn(), ...link } as ShareLink
  act(() => root?.render(<ShareLinkRows link={whole} onManage={onManage} />))
  return whole
}
const rows = () => [...host!.querySelectorAll("button")].map((button) => button.textContent)
const click = (label: string) =>
  act(async () => void [...host!.querySelectorAll("button")].find((button) => button.textContent === label)!.click())

// Tyler, 20 Dec 2026: "Move this share link card into the 3 dot dropdown".
describe("the share link on a video's ⋮", () => {
  it("has no row before the first finished export, and offers to make one after it", async () => {
    draw({ job: null })
    expect(rows()).toEqual([])
    act(() => root?.unmount())
    draw({})
    expect(rows()).toEqual(["Make a share link"])
    await click("Make a share link")
    expect(onManage).toHaveBeenCalledTimes(1)
  })

  it("copies a live link and says so, and turns it off in the window", async () => {
    draw({ shared: true })
    expect(rows()).toEqual(["Copy share link", "Switch off share link"])
    await click("Copy share link")
    expect(calls.copied).toHaveBeenCalledWith(expect.stringContaining("abc"))
    expect(rows()[0]).toBe("Copied")
    await click("Switch off share link")
    expect(onManage).toHaveBeenCalledTimes(1)
  })

  it("says a link that ran out has, copies nothing and reads the video again", async () => {
    calls.load.mockResolvedValueOnce({ token: "abc", expired: true })
    const link = draw({ shared: true })
    await click("Copy share link")
    expect(calls.copied).not.toHaveBeenCalled()
    expect(calls.toast).toHaveBeenCalledWith("This link has run out. Make a new one.")
    expect(link.onChanged).toHaveBeenCalled()
  })
})
