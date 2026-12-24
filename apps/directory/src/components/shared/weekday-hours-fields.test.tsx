// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as React from "react"

import { WeekdayHoursFields } from "@/components/shared/weekday-hours-fields"
import { TooltipProvider } from "@/components/ui/tooltip"
import { LISTING_WEEKDAYS, type ListingHours } from "@/lib/directory/listing-details"

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.resetAllMocks()
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))

const shut = Object.fromEntries(LISTING_WEEKDAYS.map((day) => [day, null])) as ListingHours

describe("a week of times", () => {
  const open = async (monday: ListingHours["monday"]) => {
    const onChange = vi.fn()
    await draw(
      <WeekdayHoursFields
        idPrefix="hours"
        words={{ start: "Opens", end: "Closes" }}
        newDay={{ open: "09:00", close: "17:00" }}
        hours={{ ...shut, monday }}
        disabled={false}
        onChange={onChange}
      />
    )
    return onChange
  }
  const copy = () => [...document.querySelectorAll("button")].find((each) => each.textContent === "Copy Monday to weekdays")

  it("offers to copy Monday only once it has both times", async () => {
    await open(null)
    expect(copy()).toBeUndefined()
    await open({ open: "09:00", close: "" })
    expect(copy()).toBeUndefined()
    const onChange = await open({ open: "09:00", close: "17:00" })
    await act(async () => copy()!.click())
    const week = onChange.mock.calls[0][0] as ListingHours
    expect(week.friday).toEqual({ open: "09:00", close: "17:00" })
    expect(week.saturday).toBeNull()
  })
})
