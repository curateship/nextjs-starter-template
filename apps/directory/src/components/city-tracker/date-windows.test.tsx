// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import type { TrackerDate } from "@/lib/city-tracker/tracker-date"

const api = vi.hoisted(() => ({ closeListingForGood: vi.fn(), loadCloseQuestion: vi.fn(), saveNewTrackerPlace: vi.fn() }))
vi.mock("@/lib/api/city-tracker/listings-joined", () => api)
vi.mock("@/lib/api/city-tracker/places", () => ({ ...api, getTrackerErrorMessage: String }))
vi.mock("@/lib/api/directory/listings", () => ({ getListingErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listing-picker", () => ({ ListingPicker: () => null }))
vi.mock("@/components/city-tracker/tracker-dashboard/same-place-note", () => ({ SamePlaceNote: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => undefined }),
}))
/** What the real boxes promise: they start at `value`, once, and answer undefined while half typed. */
vi.mock("@/components/city-tracker/tracker-date-fields", async () => {
  const { useState } = await import("react")
  return {
    TrackerDateFields: ({ value, onChange }: { value: TrackerDate | null; onChange: (date: TrackerDate | undefined) => void }) => {
      const [shown, setShown] = useState(value?.start ?? "none")
      const set = (words: string, date: TrackerDate | undefined) => {
        setShown(words)
        onChange(date)
      }
      return (
        <>
          <output>{shown}</output>
          <button type="button" id="pick" onClick={() => set("2026-12-20", { start: "2026-12-20", exact: "day" })} />
          <button type="button" id="half" onClick={() => set("half typed", undefined)} />
        </>
      )
    },
  }
})

import { NewPlaceDropdown } from "@/components/city-tracker/tracker-dashboard/new-place-dropdown"
import { CloseListingQuestion } from "@/components/directory/listings-dashboard/close-listing-question"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The date a window shows is the date it saves, also after its boxes were taken away and drawn again. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(() => {
  for (const door of Object.values(api)) door.mockReset().mockResolvedValue({ id: "new" })
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (content: React.ReactNode) => act(async () => root.render(<TooltipProvider>{content}</TooltipProvider>))
const click = (selector: string) => act(async () => document.querySelector<HTMLElement>(selector)!.click())
const press = (words: string) =>
  act(async () => [...document.querySelectorAll("button")].find((button) => button.textContent === words)!.click())
const shown = () => document.querySelector("output")?.textContent

it.each(["#pick", "#half"])("closing a listing: unticked and ticked again, it saves the day it shows (%s)", async (first) => {
  const tracker = { place: null, hasAddress: true, today: "2026-12-30" }
  api.loadCloseQuestion.mockResolvedValue({ spotEnds: null, tracker })
  await draw(<CloseListingQuestion listingId="l1" name="Joe's Diner" onCancel={() => undefined} onClosed={() => undefined} />)
  await click(first)
  await click("#close-tracker")
  expect(shown()).toBeUndefined()
  await click("#close-tracker")
  expect(shown()).toBe("2026-12-30")
  await press("Close listing")
  expect(api.closeListingForGood).toHaveBeenCalledWith("l1", { closed: { start: "2026-12-30", exact: "day" }, fixReports: false })
})

it("New place: a half typed date is not held against a form that shows none", async () => {
  await draw(<NewPlaceDropdown />)
  const trigger = "button[aria-label='New place']"
  await click(trigger)
  await act(async () => {
    const name = document.querySelector<HTMLInputElement>("#new-place-name")!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Bar Nori")
    name.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await click("#half")
  await click(trigger)
  await click(trigger)
  expect(shown()).toBe("none")
  await press("Create place")
  expect(api.saveNewTrackerPlace).toHaveBeenCalledWith(expect.objectContaining({ name: "Bar Nori", standing: { status: "soon", date: null } }))
})
