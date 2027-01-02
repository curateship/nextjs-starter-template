// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it } from "vitest"

import { FilterPopover } from "@/components/shared/filter-popover"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

it("offers Clear only while a filter is set", async () => {
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  const draw = (count: number) => act(async () => root.render(<FilterPopover open count={count} onClear={() => {}} save={<button type="button">Save as view</button>}>rows</FilterPopover>))
  const words = () => [...document.querySelectorAll("[data-slot=popover-content] button")].map((button) => button.textContent)
  await draw(0)
  expect(words()).toEqual(["Save as view"])
  await draw(2)
  expect(words()).toEqual(["Clear", "Save as view"])
  await act(async () => root.unmount())
})
