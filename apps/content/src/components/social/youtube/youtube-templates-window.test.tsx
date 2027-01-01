// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const save = vi.hoisted(() => vi.fn(async () => {}))
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/api/social/youtube", () => ({
  arrangeYoutubeTemplateOrder: vi.fn(),
  getYoutubeErrorMessage: () => "failed",
  newYoutubeTemplate: vi.fn(),
  removeYoutubeTemplate: vi.fn(),
  saveYoutubeTemplate: save,
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (words: string) => toasts.errors.push(words),
  dismissErrorToast: () => {},
}))

import { TooltipProvider } from "@/components/ui/tooltip"

import { unfinishedWords, YoutubeTemplatesDropdown } from "./youtube-templates-window"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const template = { id: "t1", name: "Tutorial", sections: [{ name: "Hook", kind: "fixed", text: "Hello" }] } as never

/** Done on an unfinished template (Polish/20 Part 115). */
describe("the description templates dropdown", () => {
  let root: Root
  let host: HTMLDivElement
  const onClose = vi.fn()
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  })
  beforeEach(async () => {
    toasts.errors = []
    onClose.mockClear()
    save.mockClear()
    host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
    await act(async () =>
      root.render(
        <TooltipProvider>
          <YoutubeTemplatesDropdown open projectId="p1" templates={[template]} onClose={onClose} onChanged={async () => {}} />
        </TooltipProvider>
      )
    )
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  const button = (words: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === words)!
  const click = (words: string) => act(async () => button(words).click())
  async function nameIt(value: string) {
    const box = document.querySelector<HTMLInputElement>('[aria-label="Name of section 1"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  it("closes on Done when every template is whole, sending the waiting save", async () => {
    await nameIt("Opening")
    await click("Done")
    expect(save).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("stays open on Done and names the unfinished one, and Escape leaves after asking", async () => {
    await nameIt("")
    await click("Done")
    expect(onClose).not.toHaveBeenCalled()
    expect(toasts.errors).toEqual(['"Tutorial" is not finished: its section 1 has no name. Its changes are not saved.'])

    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    expect(onClose).not.toHaveBeenCalled()
    await click("Discard changes")
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(save).not.toHaveBeenCalled()
  })

  it("names a section by its name when only its words are missing", () => {
    expect(unfinishedWords([{ name: "Tutorial", sections: [{ name: "Hook", kind: "fixed", text: "" }] }])).toBe(
      '"Tutorial" is not finished: its section "Hook" has no words. Its changes are not saved.'
    )
    expect(unfinishedWords([])).toBeNull()
  })
})
