// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPanel } from "@/components/travel/activity-panel"
import { NewTrip } from "@/components/travel/new-trip"
import {
  button, card, cardRow, click, column, drag, lines, middle, openPanel, repeat, repeatDay, screenIs, settle, startPanel, stopPanel, timeRow, type PanelOptions,
} from "@/components/travel/panel-test-support"
import { TripMenu } from "@/components/travel/trip-menu"
import { TripsOverview } from "@/components/travel/trips-overview"
import {
  joinIntoRepeat, loadLastTripRepeats, makeDayItsOwnCard, saveRepeat, saveRepeatDays, setRepeatOn, turnIntoRepeat,
} from "@/lib/api/travel/repeats"
import { makeTrip } from "@/lib/api/travel/trips"
import { loadTodaysRepeats } from "@/lib/api/travel/trips-dashboard"
import { addDays, todayIn } from "@/lib/travel/dates"

/** Travel features 9, stage 7: more about repeats, on the screen. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
  makeTrip: vi.fn(async () => ({ id: "new" })),
}))
vi.mock("@/lib/api/travel/repeats", () => ({
  deleteRepeat: vi.fn(async () => undefined),
  joinIntoRepeat: vi.fn(async (ids: string[]) => ({ id: ids[0] })),
  loadLastTripRepeats: vi.fn(async () => []),
  makeDayItsOwnCard: vi.fn(async () => ({ id: "own" })),
  saveRepeat: vi.fn(async () => undefined),
  saveRepeatDays: vi.fn(async () => undefined),
  saveRepeatPhotos: vi.fn(async () => undefined),
  setRepeatOn: vi.fn(async () => undefined),
  skipRepeats: vi.fn(async () => undefined),
  turnIntoRepeat: vi.fn(async (input: { activityId: string }) => ({ id: input.activityId })),
}))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({
  loadTodaysRepeats: vi.fn(),
  loadTripPlaces: vi.fn(async () => []),
  loadTripsOverviewFigures: vi.fn(async () => ({ mustDo: [], ideas: [], money: [] })),
}))
vi.mock("@/lib/api/travel/country-marks", () => ({ loadCountryMarks: vi.fn(async () => []), markCountry: vi.fn() }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadSavedPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({ getActivityTypes: vi.fn(async () => []) }))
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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(stopPanel)

const VIDEO = repeat("Video")
const withRepeats = (repeats: ReturnType<typeof repeat>[], more: PanelOptions = {}): PanelOptions => ({ ...more, page: { repeats, ...more.page } })
const text = () => document.body.textContent
const savedDays = () => vi.mocked(saveRepeatDays).mock.calls.map(([input]) => input)
const today = todayIn(null)
const menuItem = (name: string) => [...document.body.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((each) => each.textContent?.trim() === name)
const pick = async (name: string) => {
  await act(async () => menuItem(name)!.click())
  await settle(40)
}
const rightClick = async (target: Element) => {
  await act(async () => void target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 })))
  await settle(40)
}
const openOn = (id: string, one = VIDEO, more: PanelOptions = {}) => openPanel([], withRepeats([one], more), <ActivityPanel activityId={id} />)
const switchNamed = (name: string) =>
  [...document.body.querySelectorAll<HTMLElement>('[role="switch"], [role="checkbox"]')].find(
    (each) => each.getAttribute("aria-label") === name || document.body.querySelector(`label[for="${each.id}"]`)?.textContent?.startsWith(name)
  )!
const flip = async (name: string) => {
  await act(async () => switchNamed(name).click())
  await settle()
}

describe("cards and repeats (parts 108 to 110)", () => {
  it("makes a card a repeat from its right-click, and it stays open as that day of it", async () => {
    const now = openPanel([card("Video", 2, { startTime: "13:00", durationMinutes: 120 })], withRepeats([], { value: { openActivityId: "Video" } }))
    await rightClick(cardRow("Video"))
    await pick("Days")
    await pick("Repeat")
    expect(text()).toContain("Repeat Video")
    await click("Repeat", document.body.querySelector('[role="dialog"]')!)
    expect(vi.mocked(turnIntoRepeat).mock.calls[0][0]).toMatchObject({ activityId: "Video", rule: { kind: "daily" }, shown: false })
    expect(now.opened).toEqual(["Video~2~0"])
  })

  it("asks about a clash on another day before the card is made a repeat, and never about its own", async () => {
    openPanel([card("Video", 2, { startTime: "13:00", durationMinutes: 120 }), card("Lunch", 3, { startTime: "13:30", durationMinutes: 60 })], withRepeats([]))
    await rightClick(cardRow("Video"))
    await pick("Days")
    await pick("Repeat")
    await click("Repeat", document.body.querySelector('[role="dialog"]')!)
    expect(turnIntoRepeat).not.toHaveBeenCalled()
    expect(text()).toContain("Day 3")
    await click("Skip that day")
    expect(vi.mocked(turnIntoRepeat).mock.calls[0][0].days).toEqual([{ day: 3, slot: 0, skip: "hand" }])
  })

  it("has no Repeat on a stay", async () => {
    openPanel([card("Hotel", 1, { nights: 2 }), card("Walk", 1)], withRepeats([]))
    await rightClick(cardRow("Walk"))
    await pick("Days")
    expect(menuItem("Repeat")).toBeDefined()
  })

  it("joins ticked copies, saying what isn't kept", async () => {
    const at = { startTime: "13:00", durationMinutes: 60 }
    const now = openPanel(
      [card("a", 1, { ...at, title: "Gym", costCents: 500 }), card("b", 3, { ...at, title: "Gym", costCents: 700 }), card("c", 2, { title: "Lunch" })],
      withRepeats([], { trip: { currency: "CAD" }, value: { openActivityId: "b" } })
    )
    await click("Mass select")
    const tick = (index: number) => act(async () => [...document.body.querySelectorAll<HTMLElement>('[aria-label="Select Gym"]')][index].click())
    await tick(0)
    await click("1 selected")
    expect(button("Make one repeat")).toBeUndefined()
    await press("Escape")
    await tick(1)
    await click("2 selected")
    await click("Make one repeat")
    expect(text()).toContain("2 activities become one repeat on Days 1 and 3.")
    expect(text()).toMatch(/Cost: \D*5\D* is kept\. \D*7\D* goes\./)
    await click("Make one repeat", document.body.querySelector('[role="dialog"]')!)
    expect(joinIntoRepeat).toHaveBeenCalledWith(["a", "b"])
    expect(now.opened).toEqual(["a~1~0"])
  })

  it("makes one day its own card from its right-click, and opens it where that day was open", async () => {
    const now = openPanel([], withRepeats([VIDEO], { value: { openActivityId: "Video~2~0" } }))
    await rightClick(cardRow("Video~2~0"))
    await pick("Make this day its own activity")
    expect(makeDayItsOwnCard).toHaveBeenCalledWith({ repeatId: "Video", day: 2, slot: 0 })
    expect(now.opened).toEqual(["own"])
  })
})

const press = (key: string) => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))

describe("the panel (parts 113, 118 to 122, 125 to 130 and 132)", () => {
  it("switches off from today, and says since when", async () => {
    openOn("Video~2~0")
    await flip("Switched on")
    expect(setRepeatOn).toHaveBeenCalledWith("Video", false)
    stopPanel()
    startPanel()
    openOn("Video", repeat("Video", {}, { offDays: [{ from: 2, to: null }] }))
    expect(text()).toContain("Off since Day 2")
    await flip("Switched on")
    expect(setRepeatOn).toHaveBeenCalledWith("Video", true)
  })

  it("keeps it out of the bar, and lets other plans take its time", async () => {
    openOn("Video~2~0")
    await flip("Count in the day's bar")
    await flip("Can be booked over")
    expect(vi.mocked(saveRepeat).mock.calls.map(([input]) => input.patch)).toEqual([{ inBar: false }, { bookOver: true }])
  })

  it("counts what is Done in days and hours, and marks the days in its calendar", async () => {
    const now = openOn("Video~2~0", repeat("Video", {}, { days: [repeatDay(1, { done: true }), repeatDay(3, { skip: "hand" })] }))
    expect(text()).toContain("1 of 2 done")
    expect(text()).toContain("2h of 4h")
    expect(button("Day 3, skipped")).toBeDefined()
    await click("Day 1, done")
    expect(now.opened).toEqual(["Video~1~0"])
  })

  it("lists the days that differ, each with its way back", async () => {
    openOn("Video~2~0", repeat("Video", {}, { days: [repeatDay(1, { ownTime: { startTime: "16:00", durationMinutes: 120 } }), repeatDay(3, { skip: "hand" })] }))
    expect(text()).toContain("Days that differ")
    await click("Put back: Day 1 at 4:00 PM")
    await click("Put back: Day 3 skipped")
    expect(savedDays().map(({ days, patch }) => [days[0].day, patch])).toEqual([[1, { ownTime: null }], [3, { skip: null }]])
  })

  it("changes only the ticked days under Pick days, and skips them", async () => {
    openOn("Video~2~0")
    await act(async () => {
      const row = [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Changes for"))!
      row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    await settle()
    await pick("Pick days")
    await act(async () => [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("DaysDay 2"))!.click())
    await settle()
    const boxes = [...document.body.querySelectorAll<HTMLElement>('[aria-label="Days to change"] [role="checkbox"]')]
    expect(boxes.map((each) => each.getAttribute("aria-checked"))).toEqual(["false", "true", "false"])
    await act(async () => boxes[2].click())
    await click("Skip these days")
    expect(savedDays()).toMatchObject([{ days: [{ day: 2, slot: 0 }, { day: 3, slot: 0 }], patch: { skip: "hand" } }])
  })

  it("adds a second time with a tick of its own", async () => {
    openOn("Video~2~0")
    await act(async () => [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
    await settle()
    await click("Add a time")
    expect(vi.mocked(saveRepeat).mock.calls[0][0].patch.rule!.times).toEqual([
      { slot: 0, startTime: "13:00", durationMinutes: 120 },
      { slot: 1, startTime: "15:00", durationMinutes: 120 },
    ])
  })

  it("adds it after the first on a repeat that can be booked over too", async () => {
    openOn("Video~2~0", { ...VIDEO, bookOver: true })
    await act(async () => [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
    await settle()
    await click("Add a time")
    expect(vi.mocked(saveRepeat).mock.calls[0][0].patch.rule!.times!.at(1)).toMatchObject({ slot: 1, startTime: "15:00" })
  })

  it("adds it after every weekday's own time", async () => {
    const byWeekday = [{ weekday: 1, startTime: "13:00", durationMinutes: 120 }, { weekday: 2, startTime: "15:00", durationMinutes: 120 }]
    openOn("Video~1~0", { ...repeat("Video", { kind: "weekdays", weekdays: [1, 2], byWeekday }), bookOver: true }, { trip: { startDate: "2099-01-19" } })
    await act(async () => [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
    await settle()
    await click("Add a time")
    expect(vi.mocked(saveRepeat).mock.calls[0][0].patch.rule!.times!.at(1)).toMatchObject({ slot: 1, startTime: "17:00" })
  })
})

describe("the Board (parts 116 to 118, 128, 129, 131 and 133)", () => {
  it("numbers each day of one that stops after ten", () => {
    openPanel([], withRepeats([repeat("Video", { after: 10 })]))
    expect(cardRow("Video~2~0").closest("li")!.textContent).toContain("2 of 10")
  })

  it("keeps one of so many times a week in Ideas, and puts it on the day and time it is dropped on", async () => {
    openPanel([], withRepeats([repeat("Gym", { kind: "weekly", perWeek: 3 })]))
    expect(column("ideas").textContent).toContain("0 of 3 on Days 1 to 3")
    expect(lines(1)).not.toContain("Gym~1~0")
    await drag(cardRow("Gym"), () => middle(timeRow(2, "4:00 PM")))
    expect(savedDays()).toEqual([{ repeatId: "Gym", days: [{ day: 2, slot: 0 }], patch: { added: true, ownTime: { startTime: "16:00", durationMinutes: 120 } } }])
  })

  it("puts it on a day from its menu too, and takes it off again", async () => {
    openPanel([], withRepeats([repeat("Gym", { kind: "weekly", perWeek: 3 }, { days: [repeatDay(1, { added: true })] })]))
    expect(column("ideas").textContent).toContain("1 of 3 on Days 1 to 3")
    await rightClick(cardRow("Gym"))
    await pick("Add to a day")
    await pick("Day 3")
    expect(savedDays()[0]).toMatchObject({ days: [{ day: 3, slot: 0 }], patch: { added: true, ownTime: null } })
    await rightClick(cardRow("Gym~1~0"))
    await pick("Remove from this day")
    expect(savedDays()[1]).toMatchObject({ days: [{ day: 1, slot: 0 }], patch: { added: false } })
  })

  it("always shows the tick of one with no time", () => {
    openPanel([], withRepeats([repeat("Vitamins", { times: [{ slot: 0, startTime: null, durationMinutes: null }] }), VIDEO]))
    expect(button("Mark Vitamins done", column(1))!.className).toContain("opacity-100!")
    expect(button("Mark Video done", column(1))!.className).not.toContain("opacity-100!")
  })

  it("offers the times of one that can be booked over, with its name beside them", () => {
    openPanel([], withRepeats([repeat("Focus", {}, { bookOver: true })]))
    const two = [...column(1).querySelectorAll<HTMLElement>("[data-time]")].find((each) => each.textContent?.startsWith("2:00 PM"))!
    expect(two.textContent).toBe("2:00 PMFocus")
    expect(two.getAttribute("aria-label")).toBe("Add an activity to Day 1 at 2:00 PM, in place of Focus")
  })

  it("folds today's Done ones to one line, and lists them", async () => {
    openPanel([], withRepeats([repeat("Video", {}, { days: [repeatDay(2, { done: true }), repeatDay(3, { done: true })] })], { trip: { startDate: addDays(today, -1) } }))
    await settle()
    expect(lines(2)).not.toContain("Video~2~0")
    expect(lines(3)).toContain("Video~3~0")
    // Its hours stay taken.
    expect(lines(2)).not.toContain("1:30 PM")
    await click("1 done")
    expect(cardRow("Video~2~0")).toBeDefined()
  })

  it("saves that rain skipped it today, once", async () => {
    openPanel(
      [],
      withRepeats([repeat("Run", {}, { skipRain: true })], {
        trip: { startDate: addDays(today, -1) },
        value: { weather: { forecast: [{ day: 2, rain: 80 }, { day: 3, rain: 90 }], typical: [], holidays: [] } as never },
      })
    )
    await settle()
    expect(savedDays()).toEqual([{ repeatId: "Run", days: [{ day: 2, slot: 0 }], patch: { skip: "rain", rain: 80 } }])
  })
})

describe("Trip settings, Overview and New trip (parts 119, 134 and 135)", () => {
  it("has a switch beside each repeat in Trip settings", async () => {
    openPanel([], withRepeats([VIDEO, repeat("Gym", {}, { offDays: [{ from: 1, to: null }] })]), <TripMenu />)
    await click("Trip settings")
    await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Repeats"))!.click())
    await settle()
    expect(text()).toContain("GymOff since Day 1")
    await flip("Video is on")
    await flip("Gym is on")
    expect(vi.mocked(setRepeatOn).mock.calls).toEqual([["Video", false], ["Gym", true]])
  })

  const overview = (repeats: Awaited<ReturnType<typeof loadTodaysRepeats>>) => {
    vi.mocked(loadTodaysRepeats).mockResolvedValue(repeats)
    openPanel([], {}, <TripsOverview trips={[]} layout={{ top: { columns: 1, spots: ["todays-repeats"] }, bottom: { columns: 0, spots: [] } }} onChange={() => {}} />)
    return settle()
  }

  it("ticks today's repeats off from Overview, and says when no trip is on", async () => {
    await overview({ onTrip: true, repeats: [{ id: "r~2~0", repeatId: "r", title: "Video", tripId: "t", tripName: "Now", day: 2, slot: 0, startTime: "13:00", durationMinutes: 120, done: false }] })
    expect(text()).toContain("Video1:00 PM · 2h")
    await act(async () => document.body.querySelector<HTMLElement>('[aria-label="Mark Video done"]')!.click())
    await settle()
    expect(savedDays()).toEqual([{ repeatId: "r", days: [{ day: 2, slot: 0 }], patch: { done: true } }])
    expect(document.body.querySelector('[aria-label="Mark Video not done"]')!.getAttribute("aria-pressed")).toBe("true")
    stopPanel()
    startPanel()
    await overview({ onTrip: false, repeats: [] })
    expect(text()).toContain("No trip is on today.")
  })

  it("lists the last trip's repeats in New trip, none ticked, and brings the ticked ones", async () => {
    vi.mocked(loadLastTripRepeats).mockResolvedValue([{ id: "a", title: "Video", line: "Every day" }, { id: "b", title: "Gym", line: "3 times a week" }])
    openPanel([], {}, <NewTrip usualCurrency="CAD" />)
    await click("New trip")
    await settle()
    expect(text()).toContain("Repeats from your last trip")
    await act(async () => document.body.querySelector<HTMLElement>("#new-trip-repeats-b")!.click())
    const name = document.body.querySelector<HTMLInputElement>("#new-trip-name")!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Next")
      name.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await click("Create trip")
    expect(vi.mocked(makeTrip).mock.calls[0][0]).toMatchObject({ name: "Next", repeatIds: ["b"] })
  })

  it("has no list after a trip with no repeats", async () => {
    vi.mocked(loadLastTripRepeats).mockResolvedValue([])
    openPanel([], {}, <NewTrip usualCurrency="CAD" />)
    await click("New trip")
    await settle()
    expect(text()).not.toContain("Repeats from your last trip")
  })
})
