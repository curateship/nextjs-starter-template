// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { XIcon } from "lucide-react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RecordAction } from "@/components/shared/record-footer"
import { TripRecord } from "@/components/travel/trip-record"
import { TooltipProvider } from "@/components/ui/tooltip"
import { pinNote } from "@/lib/api/travel/trip-notes"
import { loadTrip, saveTrip, type TripListRow, type TripPage } from "@/lib/api/travel/trips"

/** The trip picked on the Trips dashboard, as standard cards (Tyler, 19 Dec 2026). */

const navigate = vi.fn()
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
}))
vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn(), saveTrip: vi.fn(async () => {}) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({ copyNote: vi.fn(), pinNote: vi.fn(async () => {}), removeNote: vi.fn(), newTripNote: vi.fn(), saveNote: vi.fn() }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))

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
  trip: {
    id: "trip-1", name: "Tokyo", destination: "Japan", days: 2, startDate: "2099-01-19", tags: ["family"], status: "booked", coverUrl: null, coverImages: [],
    dayInfo: [], currency: "JPY", travelMode: "transit", timeZone: null, budgetCents: null, descriptionLocked: false,
  },
  activities: [{ id: "tea", tripId: "trip-1", day: 1, position: 0, title: "Tea", typeId: null, photoUrl: "https://x.example/tea.jpg", startTime: "09:00" }],
  types: [], photos: [], notes: [{ id: "n1", body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Pack light" }] }] }), pinned: false }],
} as unknown as TripPage

const act1 = vi.fn()
const actions: RecordAction[] = [
  { tick: "open", label: "Open trip", icon: XIcon, primary: true, act: act1 },
  { tick: "copy", label: "Duplicate", icon: XIcon, act: act1 },
  { tick: "delete", label: "Delete", icon: XIcon, destructive: true, act: act1 },
]
const binActions: RecordAction[] = [
  { tick: "restore", label: "Put back", icon: XIcon, primary: true, act: act1 },
  { tick: "purge", label: "Delete for good", icon: XIcon, destructive: true, act: act1 },
]

async function draw(trip: TripListRow) {
  await act(async () => root.render(<TooltipProvider><TripRecord trip={trip} actions={actions} /></TooltipProvider>))
}
const cards = () => [...host.querySelectorAll<HTMLElement>('[data-side-panel-body] > [data-slot="panel-card"]')]
const titles = () => cards().map((card) => card.querySelector("h2")!.textContent)
/** The tabs of a card, by their keys, shown or not. */
const tabsOf = (card: number) => [...cards()[card].querySelectorAll<HTMLElement>("[data-record-tab]")].map((each) => each.dataset.recordTab)
const press = (words: string) =>
  act(() => [...host.querySelectorAll("button")].find((each) => each.textContent?.includes(words))!.click())

describe("the picked trip's cards", () => {
  it("draws three standard cards straight in the panel's body, two of them with tabs (Misc, 1 Jan 2027)", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    expect(titles()).toEqual(["Details", "Itinerary", "On this trip"])
    expect(cards()[1].textContent).toContain("2 days")
    expect(cards()[0].textContent).toContain("Booked")
    expect(cards()[0].textContent).toContain("family")
    expect(tabsOf(0)).toEqual(["general", "dates", "hours"])
    // Places is left out until his places are read, and on a trip with none.
    expect(tabsOf(2)).toEqual(["photos", "notes"])
  })

  it("has a line for everything Trip settings holds, and a status picked there saves", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    const lines = (tab: string) =>
      [...cards()[0].querySelectorAll(`[data-record-tab="${tab}"] [data-slot="property-rows"] > *`)].map((each) => each.querySelector("span > span")?.textContent)
    expect(lines("general")).toEqual(["Status", "Destination", "Tags", "Currency", "Getting around", "Rating", "Cover photo"])
    expect(lines("dates")).toEqual(["Start date", "End date", "Time zone", "Countdown"])
    expect(lines("hours")).toEqual(["Available time", "Weekends", "Show times every", "Time between activities"])
    const status = [...host.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Status"))!
    await act(async () => status.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })))
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === "Done")!.click())
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "trip-1", status: "done" })
  })

  it("has Open trip at its foot, and the rest in the foot's ⋮, Delete last", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    await draw(row())
    const foot = host.querySelector("[data-record-footer]")!
    expect([...foot.querySelectorAll(":scope > div:first-child > button")].map((each) => each.getAttribute("aria-label"))).toEqual(["Open trip", "More for this trip"])
    await act(async () => foot.querySelector<HTMLElement>('[aria-label="More for this trip"]')!.click())
    expect([...document.querySelectorAll("[data-action]")].map((each) => each.textContent)).toEqual(["Open trip", "Duplicate", "Rate the trip", "Lock blocks", "Delete"])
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
    expect(titles()).toHaveLength(3)
  })

  it("reads the trip again once a tag is renamed, so Trip settings can't put the old one back (Travel features 8, part 9)", async () => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    const drawFor = (readFor: string) =>
      act(async () => root.render(<TooltipProvider><TripRecord trip={row()} actions={actions} readFor={readFor} /></TooltipProvider>))
    await drawFor("Beach\nFood")
    await drawFor("Beach\nFood")
    expect(loadTrip).toHaveBeenCalledTimes(1)
    await drawFor("Food\nSand")
    expect(loadTrip).toHaveBeenCalledTimes(2)
  })

  it("shows a trip in the Bin as Details alone, with Put back and Delete for good at its foot", async () => {
    await act(async () => root.render(<TooltipProvider><TripRecord trip={row({ deletedAt: "2099-01-01T00:00:00.000Z" })} actions={binActions} /></TooltipProvider>))
    expect(titles()).toEqual(["Details"])
    expect(host.textContent).toContain("Goes for good")
    const foot = host.querySelector("[data-record-footer]")!
    expect([...foot.querySelectorAll(":scope > div:first-child > button")].map((each) => each.getAttribute("aria-label")).slice(0, 2)).toEqual(["Put back", "Delete for good"])
    expect(loadTrip).not.toHaveBeenCalled()
  })
})

it("has Pin, Duplicate and Delete on a right-click of a note", async () => {
  vi.mocked(loadTrip).mockResolvedValue(page)
  await draw(row())
  const note = () => [...host.querySelectorAll("button")].find((each) => each.textContent?.includes("Pack light"))!
  await act(async () => void note().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))
  const items = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  expect(items.map((each) => each.textContent)).toEqual(["Pin", "Duplicate", "Delete"])
  await act(async () => items[0].click())
  expect(pinNote).toHaveBeenCalledWith("n1", true)
})
