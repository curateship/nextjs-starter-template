// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { EmaPeriodInput } from "@/components/trade/indicators-menu"

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const saved = vi.fn()

/** The box over a saved period, as the Indicators menu holds it. */
function Box() {
  const [period, setPeriod] = React.useState(9)
  return (
    <EmaPeriodInput
      value={period}
      disabled={false}
      onCommit={(next) => {
        saved(next)
        setPeriod(next)
      }}
    />
  )
}

function box() {
  return host.querySelector("input") as HTMLInputElement
}

// The setter off the prototype writes the DOM without touching React's own
// record of the value, which is what a real keystroke looks like.
const writeValue = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  "value"
)?.set

async function type(text: string) {
  await act(async () => {
    writeValue?.call(box(), text)
    box().dispatchEvent(new Event("input", { bubbles: true }))
  })
}

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  saved.mockReset()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(<Box />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

it("lets the box be cleared and a new period typed", async () => {
  expect(box().value).toBe("9")

  // Cleared, the box stays empty and is marked, and nothing is saved.
  await type("")
  expect(box().value).toBe("")
  expect(box().getAttribute("aria-invalid")).toBe("true")
  expect(saved).not.toHaveBeenCalled()

  await type("2")
  await type("21")
  expect(box().value).toBe("21")
  expect(box().getAttribute("aria-invalid")).toBeNull()
  expect(saved.mock.calls).toEqual([[2], [21]])
})

it("saves only a whole number from 1 to 1,000, and puts the saved one back on leaving", async () => {
  for (const text of ["0", "1001", "2.5", ""]) {
    await type(text)
    expect(box().getAttribute("aria-invalid")).toBe("true")
  }
  expect(saved).not.toHaveBeenCalled()

  await act(async () => {
    // React listens for focusout, which is what a blur bubbles as.
    box().dispatchEvent(new FocusEvent("focusout", { bubbles: true }))
  })
  expect(box().value).toBe("9")
  expect(box().getAttribute("aria-invalid")).toBeNull()
})
