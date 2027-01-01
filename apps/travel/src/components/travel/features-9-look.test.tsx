// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  button, card, click, column, drag, lines, middle, openPanel, press, reload, repeat, rows, screenIs, settle, startPanel, stopPanel, type,
} from "@/components/travel/panel-test-support"
import { placeActivity, saveDayInfo, shareDayInfo } from "@/lib/api/travel/trips"
import { todayIn } from "@/lib/travel/dates"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"

/** Travel features 9, stage 6: how the Board looks. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveDayInfo: vi.fn(async () => undefined),
  shareDayInfo: vi.fn(async () => undefined),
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
afterEach(() => {
  vi.useRealTimers()
  stopPanel()
})

const TEN_TO_TWO = { hours: { ...DEFAULT_TRIP_HOURS, from: "10:00", to: "14:00", step: 60 as const } }
const LUNCH = card("Lunch", 1, { startTime: "12:00", durationMinutes: 60 })
const heading = (day: number, part: string) => column(day).querySelector<HTMLElement>(`[data-day-part="${part}"]`)!
const rightClick = (target: Element) =>
  act(async () => void target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 9, clientY: 9 })))
const pickItem = async (name: string) => {
  const item = [...document.body.querySelectorAll<HTMLElement>("[role=menuitem]")].find((each) => each.textContent === name)!
  await act(async () => item.click())
  await settle()
}

describe("a heading for each part of a day (parts 87 and 88)", () => {
  it("folds on that day alone, says what is under it, and is remembered", async () => {
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    expect(rows(1)).toEqual(["Morning", "10:00 AM", "11:00 AM", "Afternoon", "Lunch", "1:00 PM"])
    await click("Day 1, Afternoon")
    expect(rows(1)).toEqual(["Morning", "10:00 AM", "11:00 AM", "Afternoon, 1 activity, 1h free"])
    expect(heading(1, "afternoon").getAttribute("aria-expanded")).toBe("false")
    expect(rows(2)).toContain("Afternoon")
    reload()
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    expect(rows(1)).toHaveLength(4)
    await click("Day 1, Afternoon, 1 activity, 1h free")
    expect(rows(1)).toHaveLength(6)
  })

  it("folds that part on every day from its right-click, on a day added later too, and opens it again", async () => {
    openPanel([LUNCH], { trip: { ...TEN_TO_TWO, days: 2 } })
    await rightClick(heading(1, "morning"))
    await pickItem("Fold every morning")
    expect([rows(1)[0], rows(2)[0]]).toEqual(["Morning, 2h free", "Morning, 2h free"])
    reload()
    openPanel([LUNCH], { trip: { ...TEN_TO_TWO, days: 3 } })
    expect(rows(3)[0]).toBe("Morning, 2h free")
    // One opened by hand is the odd one out, and folds again with the rest.
    await click("Day 3, Morning, 2h free")
    expect(rows(3)[0]).toBe("Morning")
    await rightClick(heading(3, "morning"))
    await pickItem("Fold every morning")
    expect(rows(3)[0]).toBe("Morning, 2h free")
    await rightClick(heading(1, "morning"))
    await pickItem("Unfold every morning")
    expect([rows(1)[0], rows(2)[0], rows(3)[0]]).toEqual(["Morning", "Morning", "Morning"])
  })

  it("folds every part but the one it is now from the Board's corner, and opens them all again (Misc 2)", async () => {
    const at = (hour: number, minute = 0) => vi.useFakeTimers({ now: new Date(2026, 11, 28, hour, minute), toFake: ["Date"] })
    at(11, 50)
    const trip = { ...TEN_TO_TWO, days: 2, startDate: todayIn(null) }
    openPanel([LUNCH], { trip })
    await click("Fold all times except now")
    expect(rows(1)).toEqual(["Morning", "10:00 AM", "11:00 AM", "Afternoon, 1 activity, 1h free"])
    expect(rows(2)).toEqual(["Morning, 2h free", "Afternoon, 2h free"])
    // Remembered, and a day added later is folded too.
    reload()
    openPanel([LUNCH], { trip: { ...trip, days: 3 } })
    expect(rows(3)).toEqual(["Morning, 2h free", "Afternoon, 2h free"])
    // Left open past noon, the page's next click goes by the time it is then.
    at(12, 5)
    await click("Unfold all times")
    expect(rows(1)).toEqual(["Morning, 2h free", "Afternoon", "Lunch", "1:00 PM"])
    await click("Unfold all times")
    expect([rows(1), rows(2), rows(3)].map((each) => each.length)).toEqual([6, 6, 6])
  })

  it("goes by the trip's own clock, and folds every part of a trip that isn't on (Misc 2)", async () => {
    // 11:00 PM on the 28th in Tokyo.
    vi.useFakeTimers({ now: new Date("2026-12-28T14:00:00Z"), toFake: ["Date"] })
    const hours = { ...DEFAULT_TRIP_HOURS, from: "20:00", to: "23:00", step: 60 as const }
    openPanel([], { trip: { hours, days: 2, startDate: "2026-12-27", timeZone: "Asia/Tokyo" } as never })
    await click("Fold all times except now")
    expect(rows(1)).toEqual(["Evening, 1h free", "Night, 2h free"])
    expect(rows(2)).toEqual(["Evening, 1h free", "Night", "9:00 PM", "10:00 PM"])
    reload()
    window.localStorage.clear()
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    await click("Fold all times")
    expect([1, 2, 3].map((day) => rows(day).length)).toEqual([2, 2, 2])
  })

  it("shows that button on a phone, and only while a day lists its times (Misc 2)", async () => {
    screenIs.phone = true
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    expect(button("Fold all times")).toBeTruthy()
    await click("More for this trip")
    await click("Hide times")
    expect(document.body.querySelector('[aria-label="Fold all times"]')).toBeNull()
  })

  it("counts a repeat, and has no headings with the times hidden", async () => {
    openPanel([LUNCH], { trip: TEN_TO_TWO, page: { repeats: [repeat("Video")] } as never })
    await click("Day 1, Afternoon")
    expect(rows(1).at(-1)).toBe("Afternoon, 2 activities")
    await click("More for this trip")
    await click("Hide times")
    expect(rows(1)).toEqual(["Lunch", "Video~1~0"])
  })

  it("gives a card let go on a folded part its first free time", async () => {
    openPanel([LUNCH, card("Museum", 2)], { trip: TEN_TO_TWO })
    await click("Day 1, Afternoon")
    await drag(column(2).querySelector("li[data-activity-id=Museum] button")!, () => middle(heading(1, "afternoon")))
    expect(placeActivity).toHaveBeenCalledWith(expect.objectContaining({ activityId: "Museum", day: 1, times: [{ activityId: "Museum", startTime: "13:00" }] }))
  })
})

describe("moving half a day (part 65)", () => {
  it("takes the activities under a heading to another day with their times, and leaves a stay and a flight", async () => {
    const day = [
      LUNCH,
      card("Walk", 1, { startTime: "13:00", durationMinutes: 60 }),
      card("Plane", 1, { startTime: "15:00", typeId: "type-flight" }),
      card("Hotel", 1, { startTime: "15:00", typeId: "type-hotel", nights: 2 }),
      card("Tea", 1, { startTime: "10:00" }),
    ]
    openPanel([...day, card("Call", 2, { startTime: "12:30", durationMinutes: 30 })], { trip: TEN_TO_TWO })
    await drag(heading(1, "afternoon"), () => middle(column(2)))
    expect(placeActivity).toHaveBeenCalledTimes(1)
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "Lunch", day: 2, order: ["Lunch", "Call", "Walk"], group: ["Lunch", "Walk"] })
  })

  it("moves nothing to Ideas or its own day, and nothing from a part with nothing to take", async () => {
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    await drag(heading(1, "afternoon"), () => middle(column("ideas")))
    await drag(heading(1, "afternoon"), () => middle(heading(1, "morning")))
    await drag(heading(1, "morning"), () => middle(column(2)))
    expect(placeActivity).not.toHaveBeenCalled()
    // A drag is no click, so nothing folded.
    expect(rows(1)).toHaveLength(6)
  })
})

describe("today", () => {
  it("lists every time, the ones already gone too, as any other day does", () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 27, 21, 0), toFake: ["Date"] })
    openPanel([LUNCH], { trip: { ...TEN_TO_TWO, startDate: todayIn(null) } })
    expect(rows(1)).toEqual(["Morning", "10:00 AM", "11:00 AM", "Afternoon", "Lunch", "1:00 PM"])
    expect(rows(2)).toEqual(["Morning", "10:00 AM", "11:00 AM", "Afternoon", "12:00 PM", "1:00 PM"])
    expect([1, 2].map((day) => column(day).querySelectorAll("[data-day-edge]").length)).toEqual([2, 2])
    vi.useRealTimers()
  })
})

describe("Compact cards and one day's times (part 91)", () => {
  it("lists every time with Compact cards on, with nothing to click first", async () => {
    window.localStorage.setItem("travel-compact-cards", "on")
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    await settle()
    expect([rows(1), rows(3)]).toEqual([
      ["Morning", "10:00 AM", "11:00 AM", "Afternoon", "Lunch", "1:00 PM"],
      ["Morning", "10:00 AM", "11:00 AM", "Afternoon", "12:00 PM", "1:00 PM"],
    ])
  })

  it.each(["on", "off"])("says how long each card is, with Compact cards %s", async (compact) => {
    window.localStorage.setItem("travel-compact-cards", compact)
    openPanel([{ ...LUNCH, durationMinutes: 180 }, card("Walk", 2, { durationMinutes: 90 }), card("Tea", 2)], { trip: TEN_TO_TWO })
    await settle()
    const text = (name: string) => document.querySelector(`li[data-activity-id="${name}"]`)!.textContent
    // As tall as its time, the line needs only the start.
    expect(text("Lunch")).toContain(compact === "on" ? "12:00 PMLunch" : "12:00 PM to 3:00 PM")
    expect(text("Walk")).toContain("1h 30m")
    expect(text("Tea")).not.toMatch(/\dh|\dm/)
    await click("More for this trip")
    await click("Hide times")
    expect(text("Lunch")).toContain(compact === "on" ? "12:00 PM · 3hLunch" : "12:00 PM to 3:00 PM")
  })

  it("hides or shows one day's times from its ⋮, until the header sets every day again", async () => {
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    await click("More for Day 1")
    await click("Times")
    await click("Hide times on this day")
    expect([rows(1), rows(2).length]).toEqual([["Lunch"], 6])
    reload()
    openPanel([LUNCH], { trip: TEN_TO_TWO })
    expect(rows(1)).toEqual(["Lunch"])
    await click("More for this trip")
    await click("Hide times")
    expect([rows(1), rows(2)]).toEqual([["Lunch"], []])
    await click("More for Day 2")
    await click("Times")
    await click("Show times on this day")
    expect([rows(1), rows(2).length]).toEqual([["Lunch"], 6])
  })
})

describe("finding a day (parts 96 and 97)", () => {
  const finder = () => document.body.querySelector<HTMLInputElement>('[aria-label="Find a day"]')!

  it("jumps to the first day a typed date finds, or one picked from the month", async () => {
    openPanel([LUNCH], { trip: { days: 20, startDate: "2027-02-01" } })
    await click("Jump to a day")
    // The days outside the trip can't be picked.
    const inMonth = [...document.body.querySelectorAll<HTMLButtonElement>("[role=gridcell] button")]
    expect(inMonth.filter((each) => !each.disabled)).toHaveLength(20)
    await type(finder(), "19 feb")
    await press(finder(), "Enter")
    expect(finder()).toBeNull()
    await click("Jump to a day")
    await type(finder(), "march")
    expect(document.body.textContent).toContain('No day matches "march".')
    await press(finder(), "Enter")
    expect(finder()).not.toBeNull()
  })

  it("moves a card to the day typed in its menu, from a letter typed on a row too", async () => {
    openPanel([LUNCH], { trip: { days: 20, startDate: "2027-02-01" } })
    await rightClick(column(1).querySelector("li[data-activity-id=Lunch]")!.firstElementChild!)
    await pickItem("Days")
    await pickItem("Move to day")
    const row = [...document.body.querySelectorAll<HTMLElement>("[role=menuitem]")].find((each) => each.textContent?.startsWith("Day 2"))!
    row.focus()
    await press(row, "1")
    expect(document.activeElement).toBe(finder())
    await type(finder(), "14 feb")
    await press(finder(), "Enter")
    expect(placeActivity).toHaveBeenCalledWith(expect.objectContaining({ activityId: "Lunch", day: 14 }))
  })
})

describe("what the header and the corner choose (parts 99 and 101)", () => {
  it("puts the date first in a day's heading, and keeps Today as it was", async () => {
    vi.useFakeTimers({ now: new Date(2027, 1, 2, 12), toFake: ["Date"] })
    openPanel([LUNCH], { trip: { startDate: "2027-02-01" } })
    const heads = () => [1, 2].map((day) => column(day).querySelector("h3")!.textContent)
    expect(heads()).toEqual(["Day 1· Mon 1 Feb", "Day 2Today"])
    await click("More for this trip")
    await click("Date first")
    expect(heads()).toEqual(["Mon 1 Feb· Day 1", "Day 2Today"])
    reload()
    openPanel([LUNCH], { trip: { startDate: "2027-02-01" } })
    expect(heads()[0]).toBe("Mon 1 Feb· Day 1")
  })

  it("leaves a part off every card, never the time", async () => {
    openPanel([card("Lunch", 1, { startTime: "12:00", costCents: 120000, place: { name: "Uobei", address: "Shibuya", placeId: null, lat: null, lng: null } as never })])
    const words = () => column(1).querySelector("li[data-activity-id=Lunch]")!.textContent
    expect(words()).toMatch(/Lunch.*12:00 PM.*Uobei.*1,200/)
    const menu = button("What cards show")!
    await act(async () => void menu.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, button: 0 }), { pointerType: "mouse" })))
    for (const name of ["Place", "Cost"]) {
      const row = [...document.body.querySelectorAll<HTMLElement>("[role=menuitemcheckbox]")].find((each) => each.textContent === name)!
      expect(row.getAttribute("aria-checked")).toBe("true")
      await act(async () => row.click())
    }
    expect(words()).toMatch(/12:00 PM/)
    expect(words()).not.toMatch(/Uobei|1,200/)
    // Compact cards leaves all of it off by itself.
    await press(document.activeElement!, "Escape")
    await click("Compact cards")
    expect(button("What cards show")).toBeUndefined()
  })
})

describe("one description over several days (parts 104 and 105)", () => {
  const visit = { dayInfo: [{ note: "Visit", shared: "m" }, { note: "Visit", shared: "m" }, { note: "Museum" }], days: 4 }
  const description = (day: number) => column(day).querySelector<HTMLElement>("[aria-label*='s description']")!
  const write = async (box: HTMLTextAreaElement, text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, text)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  }

  it("saves what is typed, then asks for the last day", async () => {
    openPanel([], { trip: { days: 4, dayInfo: [] } })
    await click("Add to Day 2")
    await click("Add a description")
    expect(button("Show on more days")).toBeUndefined()
    await write(document.activeElement as HTMLTextAreaElement, "Visit")
    await click("Show on more days")
    expect(saveDayInfo).toHaveBeenCalledWith({ tripId: "trip-1", day: 2, note: "Visit" })
    expect(document.body.querySelector('[data-slot="popover-content"]')!.textContent).toContain("Last day")
  })

  it("asks whether clearing it is for this day or all of them", async () => {
    openPanel([], { trip: visit })
    await act(async () => description(1).click())
    await write(document.activeElement as HTMLTextAreaElement, "")
    await press(document.activeElement!, "Enter")
    expect(saveDayInfo).not.toHaveBeenCalled()
    expect(document.body.querySelector("[role=dialog]")!.textContent).toContain('"Visit" is on 2 days.')
    await click("This day")
    expect(saveDayInfo).toHaveBeenCalledWith({ tripId: "trip-1", day: 1, note: "", only: true })
    expect(document.body.querySelector("[role=dialog]")).toBeNull()
  })

  it("is pulled over the days beside it, and asks before one loses its own", async () => {
    openPanel([], { trip: visit })
    expect(column(1).querySelector("[data-stretch]")).toBeNull()
    const grip = column(2).querySelector("[data-stretch]")!
    let during = ""
    await drag(grip, () => middle(column(4)), () => (during = description(4).textContent!))
    expect(during).toBe("Visit")
    expect(shareDayInfo).not.toHaveBeenCalled()
    expect(document.body.querySelector("[role=dialog]")!.textContent).toContain(`Replace Day 3's description?`)
    await click("Replace")
    expect(shareDayInfo).toHaveBeenCalledWith({ tripId: "trip-1", day: 2, last: 4 })
  })
})

describe("searching descriptions (part 107)", () => {
  const trip = { days: 4, dayInfo: [{ note: "" }, { note: "Mum visiting" }, { note: "Visiting friends" }] }

  it("shows those days with all their cards, says when that is all it found, and Empty days leaves them", async () => {
    openPanel([LUNCH, card("Tea", 2), card("Walk", 4)], { trip, search: { q: "visit", empty: "hide" } })
    const shown = [...document.body.querySelectorAll("[data-day-column]")].map((each) => each.getAttribute("data-day-column"))
    expect(shown).toEqual(["ideas", "day-2", "day-3"])
    expect(lines(2)).toContain("Tea")
    expect([2, 3].map((day) => column(day).textContent!.includes("Found by its description"))).toEqual([true, true])
    expect(document.body.textContent).not.toContain("No activities match")
  })

  it("doesn't say so on a day with a card of that name", () => {
    openPanel([card("Visit the zoo", 2), card("Tea", 2)], { trip, search: { q: "visit" } })
    expect([2, 3].map((day) => column(day).textContent!.includes("Found by its description"))).toEqual([false, true])
    expect(lines(2)).toEqual(expect.arrayContaining(["Visit the zoo", "Tea"]))
  })
})
