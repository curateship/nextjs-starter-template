// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  addNewOn, button, card, click, column, formField, lines, newField, openPanel, pointerY, panel, repeat, screenIs, sendNew, settle, startPanel, stopPanel, timeRow, type,
} from "@/components/travel/panel-test-support"
import { TripMenu } from "@/components/travel/trip-menu"
import { makeActivity, saveDayHours, saveTrip } from "@/lib/api/travel/trips"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"

/** Travel features 9, stage 5: the hours of a day. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  makeActivity: vi.fn(async () => ({ id: "new" })),
  saveDayHours: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/repeats", () => ({}))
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
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(stopPanel)

const EARLY = { from: "06:00", to: "20:00" }
const withHours = (more: object) => ({ hours: { ...DEFAULT_TRIP_HOURS, ...more } })
const saved = () => vi.mocked(saveDayHours).mock.calls.map(([input]) => input)
const popover = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!
/** Picks from a Select by its label, with the keyboard, since jsdom can't point at its list. */
async function choose(label: string, option: string) {
  const trigger = document.getElementById([...document.querySelectorAll("label")].find((each) => each.textContent === label)!.htmlFor)!
  await act(async () => void trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })))
  await settle()
  const row = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent === option)
  if (!row) throw new Error(`${label} has no ${option}: ${[...document.querySelectorAll('[role="option"]')].map((each) => each.textContent).join(" | ")}`)
  await act(async () => void row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await settle()
}

describe("a day's own hours (parts 74, 76 and 82)", () => {
  it("lists the day's own times, and says them under its name until they match the trip's", () => {
    openPanel([], { trip: { ...withHours({}), dayInfo: [{ note: "", hours: EARLY }, { note: "", hours: { from: "08:00", to: "20:00" } }, { note: "" }] } })
    expect([lines(1)[0], lines(2)[0]]).toEqual(["6:00 AM", "8:00 AM"])
    expect(column(1).textContent).toContain("6:00 AM to 8:00 PM")
    expect(column(2).textContent).not.toContain("8:00 PM")
  })

  it("opens Hours from the line under the name, and saves a pick, the way back and a stretch", async () => {
    openPanel([], { trip: { ...withHours({}), days: 9, dayInfo: [{ note: "", hours: EARLY }] } })
    await click("Day 1's hours: 6:00 AM to 8:00 PM. Click to change them.")
    await choose("To", "1:00 AM, next day")
    await click("Same as the trip")
    await choose("Last day", "Day 5")
    await click("Set Days 2 to 5")
    expect(saved()).toEqual([
      { tripId: "trip-1", first: 1, last: 1, hours: { to: "01:00" } },
      { tripId: "trip-1", first: 1, last: 1, hours: null },
      { tripId: "trip-1", first: 2, last: 5, hours: EARLY },
    ])
    expect(document.body.textContent).not.toContain("Also set these days")
  })

  it("is in the day's ⋮, ticked on Same as the trip while it is", async () => {
    openPanel([], { trip: withHours({}) })
    await click("More for Day 2")
    await click("Times")
    await click("Hours")
    expect(button("Same as the trip")!.querySelector('[aria-label="Picked"]')).not.toBeNull()
    await click("Same as the trip")
    expect(saved()).toEqual([])
  })
})

describe("Trip settings (parts 75, 78 and 79)", () => {
  const row = (name: string) => [...document.querySelectorAll("button")].find((each) => each.textContent?.startsWith(name))
  const open = (name: string) => act(async () => void row(name)!.click())
  /** A row with a few choices drops them, and one click picks. */
  const pick = async (name: string, choice: string) => {
    await act(async () => void row(name)!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })))
    await act(async () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === choice)!.click())
  }

  it("has the weekends, how far apart the times are, and the time between activities, in one dropdown", async () => {
    openPanel([], { trip: { ...withHours({ weekend: { from: "10:00", to: "18:00" } }), startDate: "2099-01-19" } }, <TripMenu />)
    await click("Trip settings")
    await pick("Show times every", "15 minutes")
    await open("Weekends")
    await act(async () => document.getElementById("trip-weekends")!.click())
    await pick("Time between activities", "15 minutes")
    expect(vi.mocked(saveTrip).mock.calls.map(([input]) => input)).toEqual([
      { tripId: "trip-1", hours: { step: 15 } },
      { tripId: "trip-1", hours: { weekend: null } },
      { tripId: "trip-1", hours: { gap: 15 } },
    ])
  })

  it("drops a box under a simple row with the menu still there, and keeps the menu's place for Cover photo", async () => {
    openPanel([], {}, <TripMenu />)
    await click("Trip settings")
    await open("Name")
    expect(document.getElementById("trip-name")).not.toBeNull()
    expect(row("Destination")!.closest(".hidden")).toBeNull()
    await open("Cover photo")
    expect(row("Destination")!.closest(".hidden")).not.toBeNull()
  })

  it("has one box open at a time, and saves the name being typed as another opens", async () => {
    openPanel([], {}, <TripMenu />)
    await click("Trip settings")
    await open("Name")
    await settle()
    await type(document.getElementById("trip-name") as HTMLInputElement, "Osaka")
    await act(async () => void row("Destination")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })))
    await open("Destination")
    expect(document.getElementById("trip-name")).toBeNull()
    expect(document.getElementById("trip-destination")).not.toBeNull()
    expect(vi.mocked(saveTrip).mock.calls.map(([input]) => input)).toEqual([{ tripId: "trip-1", name: "Osaka" }])
  })

  it("throws away the words being typed on Escape", async () => {
    openPanel([], {}, <TripMenu />)
    await click("Trip settings")
    await open("Name")
    await settle()
    const box = document.getElementById("trip-name") as HTMLInputElement
    act(() => box.focus())
    await type(box, "Osaka")
    await act(async () => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })))
    await settle()
    expect(document.getElementById("trip-name")).toBeNull()
    expect(saveTrip).not.toHaveBeenCalled()
  })

  it("has Rate the trip, Lock blocks, then Delete at its foot", async () => {
    openPanel([], {}, <TripMenu />)
    await click("Trip settings")
    const rows = [...document.querySelectorAll('[data-slot="popover-content"] button')].map((each) => each.textContent)
    expect(rows.slice(-3)).toEqual(["Rate the trip", "Lock blocks", "Delete"])
  })

  it("doesn't ask about weekends on a trip with no dates", async () => {
    openPanel([], { trip: withHours({}) }, <TripMenu />)
    await click("Trip settings")
    expect(row("Weekends")).toBeUndefined()
    await open("Available time")
    expect(document.getElementById("trip-hours-from")).not.toBeNull()
  })
})

describe("past midnight (part 77)", () => {
  const LATE = { trip: withHours({ from: "22:00", to: "01:00" }) }

  it("lists 12:00 AM and 12:30 AM at the foot, and an activity added there is that night's", async () => {
    openPanel([card("Flight", 1, { startTime: "00:30", durationMinutes: 60 })], LATE)
    expect(lines(1)).toEqual(["Flight", "10:00 PM", "10:30 PM", "11:00 PM", "11:30 PM", "12:00 AM", "12:30 AM"])
    await addNewOn(timeRow(1, "12:30 AM"))
    await type(newField("name")!, "Karaoke")
    await sendNew()
    expect(vi.mocked(makeActivity).mock.calls[0][0]).toMatchObject({ title: "Karaoke", day: 1, startTime: "24:30" })
  })

  it("reads a typed 12:15 AM as that night's", async () => {
    openPanel([], LATE)
    await click("Add to Day 2")
    await click("New activity")
    await type(formField("title"), "Ramen 12:15am")
    expect(formField("time").value).toBe("12:15 AM")
    await act(async () => formField("title").form!.requestSubmit())
    await settle()
    expect(vi.mocked(makeActivity).mock.calls[0][0]).toMatchObject({ title: "Ramen", day: 2, startTime: "24:15" })
  })
})

describe("pulling the day's start and end (part 81)", () => {
  const grip = (day: number, edge: "start" | "end") => column(day).querySelector(`[data-day-edge="${edge}"]`)!
  const pull = async (day: number, edge: "start" | "end", by: number, during?: () => void) => {
    await pointerY(grip(day, edge), "down", 500)
    await pointerY(window, "move", 500 + by)
    during?.()
    await pointerY(window, "up", 500 + by)
    await settle()
  }

  it("gives the day its own end, a time for each line, drawn as it is pulled", async () => {
    openPanel([], { trip: withHours({}) })
    await pull(1, "end", 4 * 30, () => {
      expect(lines(1).at(-1)).toBe("9:30 PM")
      expect(column(1).textContent).toContain("Until 10:00 PM")
      expect(lines(2).at(-1)).toBe("7:30 PM")
    })
    await pull(2, "end", -2 * 30)
    expect(saved()).toEqual([
      { tripId: "trip-1", first: 1, last: 1, hours: { to: "22:00" } },
      { tripId: "trip-1", first: 2, last: 2, hours: { to: "19:00" } },
    ])
  })

  it("gives it its own start from the bar over the first time", async () => {
    openPanel([], { trip: withHours({}) })
    await pull(1, "start", -4 * 30, () => {
      expect(lines(1)[0]).toBe("6:00 AM")
      expect(column(1).textContent).toContain("From 6:00 AM")
      expect(lines(2)[0]).toBe("8:00 AM")
    })
    await pull(2, "start", 2 * 30)
    expect(saved().map(({ hours }) => hours)).toEqual([{ from: "06:00" }, { from: "09:00" }])
  })

  it("stops at midnight and at one time, and saves nothing where it began", async () => {
    openPanel([], { trip: withHours({}) })
    for (const edge of ["end", "start"] as const) for (const by of [5000, -5000, 5]) await pull(1, edge, by)
    expect(saved().map(({ hours }) => hours)).toEqual([{ to: "00:00" }, { to: "08:30" }, { from: "19:30" }, { from: "00:00" }])
  })

  it("has no Earlier or Later button, and reveals the times with Compact cards on too", async () => {
    openPanel([], { trip: withHours({}) })
    expect([button("Earlier"), button("Later")]).toEqual([undefined, undefined])
    await click("Compact cards")
    await pull(1, "start", -2 * 30, () => expect(lines(1).slice(0, 2)).toEqual(["7:00 AM", "7:30 AM"]))
    expect(saved().map(({ hours }) => hours)).toEqual([{ from: "07:00" }])
  })
})

describe("the day's bar (parts 84 and 85)", () => {
  it("fills against the day's own hours, and a click says each type's", async () => {
    const cards = [
      card("Lunch", 1, { startTime: "12:00", durationMinutes: 120, typeId: "type-food" }),
      card("Museum", 1, { startTime: "13:00", durationMinutes: 180 }),
      card("Walk", 1),
      card("Tea", 1, { durationMinutes: 30 }),
    ]
    openPanel(cards, { trip: { ...withHours({}), dayInfo: [{ note: "", hours: { from: "09:00", to: "17:00" } }] }, page: { repeats: [repeat("Video", { from: 1, to: 1, times: [{ slot: 0, startTime: "09:00", durationMinutes: 120 }] })] } })
    const bar = "Day 1: 6h of 8h planned"
    expect(button(bar)).toBeDefined()
    await click(bar)
    expect([...popover().querySelectorAll("li")].map((each) => each.textContent)).toEqual(["Sight3h", "Restaurant2h", "Work2h", "Free2h"])
    expect(popover().textContent).toContain("Planned6h of 8h")
    expect(popover().textContent).toContain("An overlap is counted once in the total.1 with no length1 with no start time")
  })
})

describe("the Day tab (part 86)", () => {
  const labels = () => [...panel().querySelectorAll(".w-16.shrink-0")].map((each) => each.textContent)

  it("draws the day's hours, and starts at 6:00 AM for a flight then", () => {
    openPanel([card("Flight", 2, { startTime: "06:10", durationMinutes: 60 })], { trip: withHours({}), search: { view: "day" } })
    expect([labels()[0], labels().at(-1)]).toEqual(["8:00 AM", "7:00 PM"])
    stopPanel()
    startPanel()
    openPanel([card("Flight", 1, { startTime: "06:10", durationMinutes: 60 })], { trip: withHours({}), search: { view: "day" } })
    expect([labels()[0], labels().at(-1)]).toEqual(["6:00 AM", "7:00 PM"])
    expect(panel().querySelector<HTMLElement>('[data-activity-id="Flight"]')!.style.top).toMatch(/^9\.33/)
  })
})
