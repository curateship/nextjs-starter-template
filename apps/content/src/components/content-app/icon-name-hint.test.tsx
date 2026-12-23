// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import { IconNameHint } from "@/components/content-app/icon-name-hint"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ""
})

/** Whether the tooltip shows when the button takes the keyboard's focus, with its words drawn this wide. */
async function named(wordsWidth: number): Promise<boolean> {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(wordsWidth)
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  await act(async () =>
    root.render(
      <TooltipProvider delayDuration={0}>
        <IconNameHint label="Read now">
          <button type="button">
            <span>Read now</span>
          </button>
        </IconNameHint>
      </TooltipProvider>
    )
  )
  // The shared tooltip answers focus only when Tab moved it.
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))
    document.querySelector("button")!.focus()
  })
  const shown = document.querySelector("[role=tooltip]") !== null
  act(() => root.unmount())
  return shown
}

it("names a button whose words are hidden, and leaves one with its words showing alone", async () => {
  expect(await named(1)).toBe(true)
  expect(await named(60)).toBe(false)
})
