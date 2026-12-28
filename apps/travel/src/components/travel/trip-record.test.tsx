// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TripRecord } from "@/components/travel/trip-record"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadTrip, type TripListRow, type TripPage } from "@/lib/api/travel/trips"

/** The trip picked on the Trips dashboard, as standard cards (Tyler, 19 Dec 2026). */

const navigate = vi.fn()
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
}))
vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn() }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/travel/trip-menu", () => ({ TripMenu: () => null }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  window.localStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const row = (patch: Partial<TripListRow> = {}) =>
  ({
    id: "trip-1", name: "Tokyo", destination: "Japan", days: 2, startDate: "2099-01-19", tags: ["family"], status: "booked",
    rating: null, coverUrl: null, archived: false, deletedAt: null, ...patch,
  }) as unknown as TripListRow

const page = {
  trip: { id: "trip-1", name: "Tokyo", days: 2, startDate: "2099-01-19", coverUrl: null, dayInfo: [] },
  activities: [{ id: "tea", tripId: "trip-1", day: 1, position: 0, title: "Tea", typeId: null, photoUrl: "https://x.example/tea.jpg", startTime: "09:00" }],
  types: [], photos: [], notes: [{ id: "n1", body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Pack light" }] }] }), pinned: false }],
} as unknown as TripPage

async function draw(trip: TripListRow) {
  await act(async () => root.render(<TooltipProvider><TripRecord trip={trip} actions={[]} busy={false} /></TooltipProvider>))
}
const cards = () => [...host.querySelectorAll<HTMLElement>('[data-side-panel-body] > [data-slot="panel-card"]')]
const titles = () => cards().map((card) => card.querySelector("h2")!.textContent)
const press = (words: string) =>
  act(() => [...host.querySelectorAll("button")].find((each) => each.textContent?.includes(words))!.click())

describe("the picked trip's cards", () => {
  it("draws each part as a standard card straight in the panel's body, with its count", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    expect(titles()).toEqual(["Details", "Itinerary", "Photos · 1", "Notes · 1"])
    expect(cards()[1].textContent).toContain("2 days")
    expect(cards()[0].textContent).toContain("Booked")
    expect(cards()[0].textContent).toContain("family")
    expect(host.querySelector('[role="tab"]')).toBeNull()
  })

  it("opens the trip on an activity and on a note", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    press("Tea")
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { open: "tea" } }))
    press("Pack light")
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { note: "n1" } }))
  })

  it("opens an empty day's plan on that day, and a day with cards on its first card", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    press("Tue20")
    press("Open day plan")
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { day: 2, view: "board" } }))
    press("Mon19")
    press("Open day plan")
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { day: 1, view: "board", open: "tea" } }))
  })

  it("keeps Details and offers Try again when the trip can't be read", async () => {
    vi.mocked(loadTrip).mockRejectedValueOnce(new Error("down")).mockResolvedValue(page)
    // One never opened before: a trip opened earlier shows its last read under the error.
    await draw(row({ id: "trip-2" }))
    expect(titles()).toEqual(["Details"])
    await act(async () => [...host.querySelectorAll("button")].find((each) => each.textContent?.includes("Try again"))!.click())
    expect(titles()).toHaveLength(4)
  })

  it("reads the trip again once a tag is renamed, so Trip settings can't put the old one back (Travel features 8, part 9)", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    const drawFor = (readFor: string) =>
      act(async () => root.render(<TooltipProvider><TripRecord trip={row()} actions={[]} busy={false} readFor={readFor} /></TooltipProvider>))
    await drawFor("Beach\nFood")
    await drawFor("Beach\nFood")
    expect(loadTrip).toHaveBeenCalledTimes(1)
    await drawFor("Food\nSand")
    expect(loadTrip).toHaveBeenCalledTimes(2)
  })

  it("shows a trip in the Bin as Details alone, with no Open trip", async () => {
    await draw(row({ deletedAt: "2099-01-01T00:00:00.000Z" }))
    expect(titles()).toEqual(["Details"])
    expect(host.textContent).toContain("Put it back")
    expect(host.textContent).not.toContain("Open trip")
    expect(loadTrip).not.toHaveBeenCalled()
  })
})
