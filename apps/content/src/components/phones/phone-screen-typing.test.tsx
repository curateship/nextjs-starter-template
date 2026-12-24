// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  closeScreenWindow: vi.fn(async () => {}),
  loadScreen: vi.fn(),
  sendToScreen: vi.fn(),
  setScreenControl: vi.fn(),
}))
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/api/phones/screen", () => ({ ...api, getScreenErrorMessage: () => "The rack did not answer." }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: (words: string) => toasts.errors.push(words) }))

import { PhoneScreen } from "@/components/phones/phone-screen-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** The phone's typing box (Polish/20 Part 70): it empties only when the words reached the phone. */
describe("typing on a phone", () => {
  let root: Root
  let host: HTMLDivElement
  beforeEach(() => {
    toasts.errors = []
    host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  async function typeAndSend(controlUntil: Date | null) {
    api.loadScreen.mockResolvedValue({ controlUntil, frame: null, codes: [] })
    const phone = { id: "p1", name: "Pixel 7", kind: "android", status: "ready" } as never
    await act(async () =>
      root.render(
        <TooltipProvider>
          <PhoneScreen phone={phone} onChanged={async () => {}} wide />
        </TooltipProvider>
      )
    )
    const box = host.querySelector<HTMLInputElement>("#phone-screen-typing-p1")!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "hello there")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => box.form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })))
    return box
  }

  it("keeps the words when control is off", async () => {
    expect((await typeAndSend(null)).value).toBe("hello there")
    expect(api.sendToScreen).not.toHaveBeenCalled()
  })

  it("keeps the words when the rack did not answer, and says so", async () => {
    api.sendToScreen.mockRejectedValueOnce(new Error("no"))
    expect((await typeAndSend(new Date(Date.now() + 60_000))).value).toBe("hello there")
    expect(toasts.errors).toEqual(["The rack did not answer."])
  })

  it("empties once the words went", async () => {
    api.sendToScreen.mockResolvedValueOnce(undefined)
    expect((await typeAndSend(new Date(Date.now() + 60_000))).value).toBe("")
  })
})
