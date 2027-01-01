// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SchedulePanel } from "@/components/travel/schedule-panel"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TooltipProvider } from "@/components/ui/tooltip"
import { moveTripDay, swapTripDays } from "@/lib/api/travel/days"
import { makeActivity, placeActivity, type Activity, type TripPage } from "@/lib/api/travel/trips"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { addDays, todayIn } from "@/lib/travel/dates"
import type { TripSearch } from "@/lib/travel/trip-search"

/** Travel features 8, parts 6 to 8 (Tyler's picks of 26 Dec 2026): moving, swapping and hiding a trip's days. */

vi.mock("@/lib/api/travel/days", () => ({ moveTripDay: vi.fn(async () => undefined), swapTripDays: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trips", () => ({
  makeActivity: vi.fn(async () => ({ id: "made" })),
  placeActivity: vi.fn(async () => undefined),
  saveDayInfo: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadSavedPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
const screenIs = vi.hoisted(() => ({ phone: false }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

// A drag waits on real timers at every step, so a busy computer needs longer than the usual five seconds.
vi.setConfig({ testTimeout: 30_000 })

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const scrollTo = vi.fn()
/** Where the drag's own copy is drawn from. */
let lifted = new DOMRect()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  screenIs.phone = false
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(Element.prototype, {
    scrollTo,
    scrollIntoView: () => {},
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
  })
  // Columns side by side in the order they are drawn, 268px apart, and cards 60px down from each other.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("[data-day-column]")
    if (!column) return this.matches("[data-radix-scroll-area-viewport]") ? new DOMRect(0, 0, 900, 600) : lifted
    const x = [...host.querySelectorAll("[data-day-column]")].indexOf(column) * 268
    if (this === column) return new DOMRect(x, 0, 256, 224)
    const item = this.closest("[data-activity-id]")
    return item ? new DOMRect(x, 60 + [...column.querySelectorAll("[data-activity-id]")].indexOf(item) * 60, 256, 50) : new DOMRect(x, 0, 256, 30)
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))
const button = (name: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
const said = () => vi.mocked(toast.error).mock.calls.at(-1)?.[0]
async function choose(id: string, option: string) {
  const key = (target: Element) => act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
  await key(document.getElementById(id)!)
  const row = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent?.startsWith(option))!
  await act(async () => row.focus())
  await key(row)
  await settle()
}
/** A save that waits for the test to answer it. */
function waiting() {
  let refuse!: (error: Error) => void
  return { promise: new Promise<undefined>((_, reject) => (refuse = reject)), refuse: (error: Error) => refuse(error) }
}

function card(title: string, day: number | null, patch: Partial<Activity> = {}): Activity {
  return {
    id: title, tripId: "trip-1", day, position: 0, title, typeId: "type-sight", startTime: null, dayPart: null, durationMinutes: null, nights: null,
    place: null, openingHours: null, website: null, menuUrl: null, phone: null, notes: "", costCents: null, done: false, rating: null, goAgain: false,
    mustDo: false, locked: false, overlapOk: null, photoUrl: null, photoCredit: null, updatedAt: "2099-01-01T00:00:00.000Z", ...patch,
  } as Activity
}

/** The middle panel with its address and its trip held here, as the trip page holds them. */
function open(cards: Activity[], trip: Partial<TripPage["trip"]>, start: TripSearch = {}, forecast: object[] = []) {
  const now = { search: start, set: (_cards: Activity[]) => {} }
  function Held() {
    const [search, setSearch] = React.useState<TripSearch>({ view: "board", ...start })
    const [activities, setActivities] = React.useState(cards)
    React.useLayoutEffect(() => {
      now.search = search
      now.set = setActivities
    }, [search])
    const page = React.useMemo(
      () =>
        ({
          trip: { id: "trip-1", name: "Kyoto", destination: "Kyoto", days: 5, startDate: null, currency: "JPY", timeZone: null, budgetCents: null, dayInfo: [], travelMode: "walk", ...trip },
          activities, types, notes: [], photos: [], beenHere: [], savedIds: [], views: [], binCount: 0,
        }) as unknown as TripPage,
      [activities]
    )
    const value: TripContextValue = {
      page,
      typesById: new Map(types.map((type) => [type.id, type])),
      refresh: async () => {},
      openActivity: () => {},
      openActivityId: undefined,
      landOn: null,
      readOnly: false,
      weather: { forecast, typical: [], holidays: [] } as unknown as TripContextValue["weather"],
      openTripNote: () => {},
      noteRequest: null,
    }
    return (
      <TooltipProvider>
        <TripProvider value={value}>
          <SchedulePanel search={search} onSearch={(patch) => setSearch((was) => ({ ...was, ...patch }))} />
        </TripProvider>
      </TooltipProvider>
    )
  }
  act(() => root.render(<Held />))
  return now
}

const columns = () => [...host.querySelectorAll("[data-day-column]")].map((each) => each.getAttribute("data-day-column")!.replace("day-", ""))
const column = (day: number) => host.querySelector(`[data-day-column="day-${day}"]`)!
const cardsOn = (day: number) => [...column(day).querySelectorAll("[data-activity-id]")].map((each) => each.getAttribute("data-activity-id"))
const board = (days: number) => Array.from({ length: days }, (_, index) => cardsOn(index + 1).join(" ")).join("|")
const heading = (day: number) => column(day).querySelector('[aria-roledescription="movable day"]')!
const pager = () => host.querySelector('[aria-live="polite"]')!.textContent
/** The rows a list of days in an open menu has. */
const dayRows = () => [...document.body.querySelectorAll('[data-slot="popover-content"] button')].map((each) => each.textContent!).filter((each) => each.startsWith("Day "))
async function dayMenu(day: number, list: string, to?: string) {
  await click(`More for Day ${day}`)
  await click("Move or copy")
  await click(list)
  if (to) await click(to)
}

async function drag(from: Element, to: { x: number; y: number }, during?: () => void) {
  const point = (target: EventTarget, name: string, x: number, y: number) =>
    act(async () => {
      const event = new MouseEvent(`pointer${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y })
      Object.assign(event, { isPrimary: true, pointerId: 1, pointerType: "mouse" })
      target.dispatchEvent(event)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  const at = from.getBoundingClientRect()
  lifted = at
  await point(from, "down", at.x + 5, at.y + 5)
  await point(document, "move", at.x + 20, at.y + 5)
  await point(document, "move", to.x + 5, to.y + 5)
  await point(document, "move", to.x + 6, to.y + 5)
  during?.()
  await point(document, "up", to.x + 6, to.y + 5)
  // dnd-kit swallows clicks for 50ms after a drop.
  await settle(60)
}
const five = () => ["A", "B", "C", "D", "E"].map((title, index) => card(title, index + 1))
const describedLast = { dayInfo: [{ note: "" }, { note: "" }, { note: "" }, { note: "" }, { note: "Beach" }] }

describe("Move day to (part 6)", () => {
  it("on a phone moves the day with its description, shows it in its new place, and goes back when refused", async () => {
    screenIs.phone = true
    const save = waiting()
    vi.mocked(moveTripDay).mockReturnValueOnce(save.promise as never)
    open(five(), describedLast)
    for (let step = 0; step < 4; step += 1) await click("Next day")
    expect(pager()).toBe("Day 5")
    await dayMenu(5, "Move day to")
    expect(dayRows()).toEqual(["Day 1", "Day 2", "Day 3", "Day 4"])
    await click("Day 2")
    expect(moveTripDay).toHaveBeenCalledWith("trip-1", 5, 2)
    expect(pager()).toBe("Day 2")
    expect(cardsOn(2)).toEqual(["E"])
    expect(column(2).textContent).toContain("Beach")
    await click("Next day")
    expect(cardsOn(3)).toEqual(["B"])
    await act(async () => save.refuse(new Error("offline")))
    await settle(20)
    expect(said()).toBeTruthy()
    expect(pager()).toBe("Day 5")
    expect(cardsOn(5)).toEqual(["E"])
  })

  it("saves and draws what dragging the heading does", async () => {
    vi.mocked(moveTripDay).mockReturnValue(waiting().promise as never)
    open(five(), describedLast)
    await drag(heading(5), { x: 2 * 268, y: 0 })
    expect(vi.mocked(moveTripDay).mock.calls).toEqual([["trip-1", 5, 2]])
    expect(board(5)).toBe("A|E|B|C|D")
    act(() => root.unmount())
    root = createRoot(host)
    scrollTo.mockClear()
    open(five(), describedLast)
    await dayMenu(5, "Move day to", "Day 2")
    expect(vi.mocked(moveTripDay).mock.calls[1]).toEqual(["trip-1", 5, 2])
    expect(board(5)).toBe("A|E|B|C|D")
    // The Board goes with it: Ideas, Day 1, then Day 2.
    expect(scrollTo.mock.calls.at(-1)![0].left).toBe(2 * 268 - 12)
  })

  it("says why on a trip of one day, and opens one list at a time", async () => {
    open([card("A", 1)], { days: 1 })
    await dayMenu(1, "Move day to")
    expect(said()).toBe("The trip has no other day to move to.")
    await click("Swap with")
    expect(said()).toBe("The trip has no other day to swap with.")
    act(() => root.unmount())
    root = createRoot(host)
    open(five(), {})
    await dayMenu(1, "Move day to")
    expect(button("Swap with")).toBeUndefined()
    await click("Move day to")
    await click("Swap with")
    expect(dayRows()).toHaveLength(4)
  })
})

describe("Swap with (part 7)", () => {
  const days = () => [card("hotel", 2, { typeId: "type-hotel" }), card("museum", 2, { position: 1 }), card("lunch", 2, { position: 2 }), card("park", 5), card("C", 3), card("D", 4)]

  it("trades the cards at once, hotels staying, leaves the Board where it is, and puts them back when refused", async () => {
    const save = waiting()
    vi.mocked(swapTripDays).mockReturnValueOnce(save.promise as never)
    open(days(), { dayInfo: [{ note: "" }, { note: "Old town" }, { note: "" }, { note: "" }, { note: "Hills" }] })
    scrollTo.mockClear()
    await dayMenu(2, "Swap with", "Day 5")
    expect(swapTripDays).toHaveBeenCalledWith("trip-1", 2, 5)
    expect(board(5)).toBe("|hotel park|C|D|museum lunch")
    expect([column(2).textContent, column(5).textContent].map((text) => text!.includes("Hills"))).toEqual([true, false])
    expect(scrollTo).not.toHaveBeenCalled()
    await act(async () => save.refuse(new Error("offline")))
    await settle(20)
    expect(board(5)).toBe("|hotel museum lunch|C|D|park")
    expect(said()).toBeTruthy()
  })

  it("lists each day's chance of rain, any at all, but none for a day spent somewhere else or past the forecast", async () => {
    const rain = (day: number, area: number, chance: number | null) => ({ day, area, rain: chance, high: 9, low: 1, kind: "rain", hourlyRain: [] })
    open(days(), { startDate: "2099-01-18" }, {}, [rain(1, 0, 70), rain(2, 0, 10), rain(3, 1, 0), rain(4, 0, null)])
    await dayMenu(1, "Swap with")
    expect(dayRows().map((row) => row.replace(/^(Day \d).*?( · \d+% rain)?$/, "$1$2"))).toEqual(["Day 2 · 10% rain", "Day 3", "Day 4", "Day 5"])
    await click("Swap with")
    await click("Move day to")
    expect(dayRows().some((row) => row.includes("rain"))).toBe(false)
    await click("More for Day 1")
    // Day 5 has no forecast yet. It is where Days 1 and 2 are, since none of them has a place of its own.
    await dayMenu(5, "Swap with")
    expect(dayRows()[0]).toContain("70% rain")
    expect(dayRows()[2]).not.toContain("rain")
  })
})

describe("Empty days (part 8)", () => {
  const long = { days: 30, dayInfo: Array.from({ length: 30 }, (_, index) => ({ note: index === 4 ? "Rest" : "" })) }
  const cards = () => [card("Tea", 3, { typeId: "type-food" }), card("Shrine", 9), card("Castle", 21), card("Garden", 21, { position: 1 })]
  const line = () => button("Show empty days")?.parentElement?.textContent

  it("Hide leaves the days with something on them, says how many went, and Show brings them back", async () => {
    const now = open(cards(), long)
    expect(columns()).toHaveLength(8)
    await click("Filter")
    await choose("trip-filter-empty", "Hide")
    expect(now.search.empty).toBe("hide")
    // Day 5 has a description and no cards, which doesn't keep it (Tyler, 26 Dec 2026).
    expect(columns()).toEqual(["ideas", "3", "9", "21"])
    expect(line()).toBe("27 empty days hiddenShow")
    expect(host.querySelector('[aria-label^="Filter"]')!.textContent).toContain("1")
    // The time between two cards still shows, since no card is hidden, and "+" would add one more day to hide.
    expect(button("Add Day 31")).toBeUndefined()
    await click("Jump to a day")
    expect(dayRows()).toEqual(["Day 3", "Day 9", "Day 21"])
    await click("Show empty days")
    expect(now.search.empty).toBeUndefined()
    expect(columns()).toHaveLength(8)
  })

  it("with a type picked leaves only the days with that type", () => {
    open(cards(), long, { empty: "hide", type: "type-food" })
    expect(columns()).toEqual(["ideas", "3"])
  })

  it("does the same on the List, and nothing on the Calendar", async () => {
    open(cards(), long, { empty: "hide", view: "list" })
    expect([...host.querySelectorAll("[data-day-heading]")].map((each) => each.getAttribute("data-day-heading"))).toEqual(["day-3", "day-9", "day-21", "ideas"])
    act(() => root.unmount())
    root = createRoot(host)
    open(cards(), { ...long, startDate: "2099-01-18" }, { empty: "hide", view: "calendar" })
    expect(line()).toBeUndefined()
    expect(host.querySelector('[aria-label^="Filter"]')!.textContent).not.toContain("1")
    await click("Filter")
    expect(document.getElementById("trip-filter-empty")).toBeNull()
  })

  it("says every day is empty on a trip with no cards", async () => {
    open([], { days: 30 }, { empty: "hide" })
    expect(columns()).toEqual(["ideas"])
    expect(line()).toBe("Every day is empty, so none show.Show")
    await click("Show empty days")
    expect(columns()).toHaveLength(8)
  })

  it("lists seven of the days that show, however far along the first one is, and always today", () => {
    const late = Array.from({ length: 9 }, (_, index) => card(`Late ${index}`, 21 + index))
    open(late, { days: 30 }, { empty: "hide" })
    expect(columns()).toEqual(["ideas", "21", "22", "23", "24", "25", "26", "27"])
    act(() => root.unmount())
    root = createRoot(host)
    open(late, { days: 30, startDate: addDays(todayIn(null), -1) }, { empty: "hide" })
    expect(columns()).toEqual(["ideas", "2", "21", "22", "23", "24", "25", "26"])
  })

  it("hides a day once its last card is dropped elsewhere, not while it is held", async () => {
    vi.mocked(placeActivity).mockReturnValueOnce(waiting().promise as never)
    open(cards(), long, { empty: "hide" })
    let during: string[] = []
    await drag(host.querySelector('[data-activity-id="Shrine"] [aria-roledescription]') ?? host.querySelector('[data-activity-id="Shrine"] button')!, { x: 3 * 268, y: 60 }, () => (during = columns()))
    expect(during).toEqual(["ideas", "3", "9", "21"])
    expect(placeActivity).toHaveBeenCalledWith(expect.objectContaining({ activityId: "Shrine", day: 21 }))
    expect(columns()).toEqual(["ideas", "3", "21"])
  })

  it("drags a day past hidden ones to the right number", async () => {
    vi.mocked(moveTripDay).mockReturnValueOnce(waiting().promise as never)
    open(cards(), long, { empty: "hide" })
    await drag(heading(3), { x: 2 * 268, y: 0 })
    expect(moveTripDay).toHaveBeenCalledWith("trip-1", 3, 9)
    expect(cardsOn(9)).toEqual(["Tea"])
    expect(cardsOn(8)).toEqual(["Shrine"])
  })

  it("a phone's arrows step over hidden days", async () => {
    screenIs.phone = true
    open(cards(), long, { empty: "hide" })
    const seen = [pager()]
    for (let step = 0; step < 2; step += 1) {
      await click("Next day")
      seen.push(pager())
    }
    expect(seen).toEqual(["Day 3", "Day 9", "Day 21"])
    expect(button("Next day")!.className).toContain("invisible")
  })

  it("New activity on a hidden day brings the day back and the Board goes to it, once the trip has been read again", async () => {
    const now = open(cards(), long, { empty: "hide" })
    await click("Add")
    await click("New activity")
    const id = document.body.querySelector('[id^="new-activity"][id$="-title"]')!.id
    const box = document.getElementById(id) as HTMLInputElement
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "Boat")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await choose(id.replace("-title", "-day"), "Day 28")
    scrollTo.mockClear()
    await click("Create activity")
    expect(makeActivity).toHaveBeenCalledWith(expect.objectContaining({ day: 28 }))
    expect(scrollTo).not.toHaveBeenCalled()
    await act(async () => now.set([...cards(), card("Boat", 28)]))
    expect(columns()).toEqual(["ideas", "3", "9", "21", "28"])
    expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([4 * 268 - 12])
  })
})
