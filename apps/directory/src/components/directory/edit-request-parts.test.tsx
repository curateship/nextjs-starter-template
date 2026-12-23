// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import { ChangedValue } from "@/components/directory/edit-request-parts"
import { blankListingHours } from "@/lib/directory/listing-details"

const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
})

/** What the Owner changes row prints for a week of opening hours (task directory/51). */
describe("opening hours in an owner's change", () => {
  const lines = () => Array.from(host.querySelectorAll("dt")).map((day) => `${day.textContent} ${day.nextElementSibling?.textContent}`)

  it("prints all seven days in the public page's words, closed days included", async () => {
    const hours = {
      ...blankListingHours(),
      monday: { open: "09:00", close: "17:00" },
      friday: { open: "11:30", close: "22:00" },
      saturday: { open: "00:00", close: "00:00" },
    }
    await act(async () => root.render(<ChangedValue field="hours" changes={{ hours }} />))
    expect(lines()).toEqual([
      "Monday 9 AM–5 PM",
      "Tuesday Closed",
      "Wednesday Closed",
      "Thursday Closed",
      "Friday 11:30 AM–10 PM",
      "Saturday Open 24 hours",
      "Sunday Closed",
    ])
  })

  it("prints seven Closed lines for a listing with no hours, never an empty card", async () => {
    await act(async () => root.render(<ChangedValue field="hours" changes={{ hours: blankListingHours() }} />))
    expect(lines()).toHaveLength(7)
    expect(lines().every((line) => line.endsWith(" Closed"))).toBe(true)
  })
})
