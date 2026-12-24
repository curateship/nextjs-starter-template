// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ pasteProxies: vi.fn(), testPasted: vi.fn() }))
vi.mock("@/lib/api/browser/proxies", () => ({ ...api, getProxyErrorMessage: () => "failed" }))
const toast = vi.hoisted(() => ({ showErrorToast: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ ...toast, useErrorToast: () => {} }))

import { ProxyImportDialog } from "@/components/browser/proxy-import-dialog"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** Paste in a list: which line each sentence is about, and what an empty box says. */
describe("Paste in proxies", () => {
  let host: HTMLDivElement
  let root: Root
  const onClose = vi.fn()

  beforeEach(async () => {
    vi.clearAllMocks()
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
    host = document.createElement("div")
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root.render(<ProxyImportDialog open onClose={onClose} onImported={async () => {}} />))
  })

  afterEach(() => {
    act(() => root.unmount())
    document.body.innerHTML = ""
  })

  const box = () => document.querySelector<HTMLTextAreaElement>("#proxy-import")!
  async function paste(text: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text)
      box().dispatchEvent(new Event("input", { bubbles: true }))
    })
  }
  async function press(name: string) {
    await act(async () => [...document.querySelectorAll("button")].find((button) => button.textContent === name)!.click())
  }

  it("names each line by its place in the paste after Test them first (Polish/20 Part 72)", async () => {
    // Line 2 fails its test. The four that pass are sent, and the server refuses the third of them, line 4.
    api.testPasted.mockImplementation(async (lines: { line: number; text: string }[]) =>
      lines.map((line) => (line.line === 2 ? { line: 2, ok: false, reason: "it did not answer" } : { line: line.line, ok: true, text: line.text }))
    )
    api.pasteProxies.mockResolvedValue({ added: 3, problems: [{ line: 3, reason: "the port is wrong" }], skipped: [] })
    await paste("a:1\nb:2\nc:3\nd:4\ne:5")
    await press("Test them first")

    expect(api.pasteProxies.mock.calls[0][0]).toBe("a:1\nc:3\nd:4\ne:5")
    expect(document.body.textContent).toContain("Line 2: it did not answer.")
    expect(document.body.textContent).toContain("Line 4: the port is wrong.")
    expect(document.body.textContent).not.toContain("Line 3:")
    expect(box().value).toBe("b:2\nd:4")
    expect(onClose).not.toHaveBeenCalled()
  })

  it("says so and stays open when the box is empty (Polish/20 Part 77)", async () => {
    await press("Add them")
    expect(toast.showErrorToast).toHaveBeenCalledWith("There are no proxies in that paste.")
    expect(api.pasteProxies).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })
})
