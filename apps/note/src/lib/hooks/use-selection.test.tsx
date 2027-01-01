// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import { useSelection } from "@/lib/hooks/use-selection"

it("ticks every row in between when Shift is held, from the one ticked last", () => {
  let selection!: ReturnType<typeof useSelection>
  function Table() {
    selection = useSelection()
    return null
  }
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  act(() => createRoot(document.createElement("div")).render(<Table />))
  const rows = ["a", "b", "c", "d"]
  const ticked = () => [...selection.selected].sort()

  act(() => selection.toggle("d"))
  act(() => selection.toggle("b", rows))
  expect(ticked()).toEqual(["b", "c", "d"])

  act(() => selection.toggle("c"))
  expect(ticked()).toEqual(["b", "d"])

  // With nothing ticked before it, Shift ticks the one row.
  act(() => selection.clear())
  act(() => selection.toggle("a", rows))
  expect(ticked()).toEqual(["a"])
})
