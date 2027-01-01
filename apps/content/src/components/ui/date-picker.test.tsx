// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it } from "vitest"

import { DatePicker } from "@/components/ui/date-picker"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let root: Root
beforeEach(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as never
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (props: Partial<React.ComponentProps<typeof DatePicker>> = {}) =>
  act(async () => root.render(<DatePicker value={new Date(2027, 0, 4)} onChange={() => undefined} defaultOpen {...props} />))
const weekdays = () => [...document.querySelectorAll("thead th, [role=columnheader], .rdp-weekday")].map((each) => each.textContent)
const day = (date: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.getAttribute("aria-label")?.includes(date))!

it("writes the month first and starts a week on Sunday, unless an app asks for the other way", async () => {
  await draw()
  expect(document.body.textContent).toContain("January 4th, 2027")
  expect(weekdays()[0]).toBe("Su")
  await act(async () => root.render(null))
  await draw({ dayFirst: true, weekStartsOn: 1 })
  expect(document.body.textContent).toContain("4 Jan 2027")
  expect(weekdays()[0]).toBe("Mo")
})

it("greys the days outside from and to, and opens on the month asked for", async () => {
  await draw({ value: undefined, month: new Date(2027, 0, 1), from: new Date(2027, 0, 4), to: new Date(2027, 0, 20) })
  expect(["January 3rd", "January 4th", "January 20th", "January 21st"].map((each) => day(each).disabled)).toEqual([true, false, false, true])
})
