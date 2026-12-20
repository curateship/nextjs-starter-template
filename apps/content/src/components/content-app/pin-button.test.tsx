// @vitest-environment jsdom
import * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, expect, it, vi } from "vitest"

import { PinButton } from "@/components/content-app/pin-button"
import { TooltipProvider } from "@/components/ui/tooltip"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  document.body.innerHTML = ""
})

const fire = (target: Element, type: string, detail: number) =>
  React.act(async () => void target.dispatchEvent(new MouseEvent(type, { bubbles: true, detail })))

it("pins once on a double click, and never opens the row that moved under the pointer", async () => {
  const onPin = vi.fn()
  const openRow = vi.fn()
  const host = document.body.appendChild(document.createElement("div"))
  const root = createRoot(host)
  await React.act(async () =>
    root.render(
      <TooltipProvider>
        <PinButton name="Six City" pinned={false} onPin={onPin} />
        <p onClick={openRow} onDoubleClick={openRow}>
          Another row
        </p>
      </TooltipProvider>
    )
  )
  const pin = host.querySelector("button[aria-label='Pin Six City']")!
  const other = host.querySelector("p")!

  await fire(pin, "click", 1)
  await fire(other, "click", 2)
  await fire(other, "dblclick", 2)
  expect(onPin).toHaveBeenCalledTimes(1)
  expect(openRow).not.toHaveBeenCalled()

  // The next click of its own, and a double click after it, work as ever.
  await fire(other, "click", 1)
  await fire(other, "click", 2)
  await fire(other, "dblclick", 2)
  expect(openRow).toHaveBeenCalledTimes(3)
  await React.act(async () => root.unmount())
})
