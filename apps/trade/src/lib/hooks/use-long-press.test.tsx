// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { HoldRows, holdMark } from "@/components/shared/hold-rows"

/** Press and hold on a row: what opens, where, and what a scroll or a tap does instead. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
let held: { id: string; x: number; y: number }[]
beforeEach(async () => {
  vi.useFakeTimers()
  held = []
  root = createRoot(document.body.appendChild(document.createElement("div")))
  await act(async () =>
    root.render(
      <HoldRows onHold={(at) => held.push(at)} rightClick>
        <table>
          <tbody>
            <tr>
              <td>
                <span {...holdMark("row-1")}>Squat</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p>Not a row</p>
      </HoldRows>
    )
  )
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

function touch(type: string, target: Element, at = { clientX: 30, clientY: 60 }) {
  const event = new Event(type, { bubbles: true })
  Object.defineProperty(event, "touches", { value: [at] })
  target.dispatchEvent(event)
}

const cell = () => document.querySelector("td")!

it("opens at the finger once it has rested on a row", async () => {
  await act(async () => touch("touchstart", cell()))
  await act(async () => vi.advanceTimersByTime(549))
  expect(held).toEqual([])
  await act(async () => vi.advanceTimersByTime(1))
  expect(held).toEqual([{ id: "row-1", x: 30, y: 60 }])
})

it("opens nothing for a scroll, a tap or a hold off the rows", async () => {
  await act(async () => touch("touchstart", cell()))
  await act(async () => touch("touchmove", cell()))
  await act(async () => vi.advanceTimersByTime(1000))
  await act(async () => touch("touchstart", cell()))
  await act(async () => touch("touchend", cell()))
  await act(async () => vi.advanceTimersByTime(1000))
  await act(async () => touch("touchstart", document.querySelector("p")!))
  await act(async () => vi.advanceTimersByTime(1000))
  expect(held).toEqual([])
})

it("keeps the click a phone sends as the finger lifts from reaching the row", async () => {
  const clicked = vi.fn()
  cell().addEventListener("click", clicked)
  await act(async () => touch("touchstart", cell()))
  await act(async () => vi.advanceTimersByTime(550))
  await act(async () => cell().click())
  expect(clicked).not.toHaveBeenCalled()
  await act(async () => cell().click())
  expect(clicked).toHaveBeenCalledTimes(1)
})

it("opens on a right-click of a row when asked to", async () => {
  const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 12, clientY: 34 })
  await act(async () => void cell().dispatchEvent(event))
  expect(held).toEqual([{ id: "row-1", x: 12, y: 34 }])
  expect(event.defaultPrevented).toBe(true)
})
