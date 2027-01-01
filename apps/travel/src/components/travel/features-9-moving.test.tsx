// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  button, card, cardRow, click, column, drag, formField, lines, middle, openPanel, panel, press, reload, repeat, repeatDay, screenIs, settle, startPanel, stopPanel,
  timeRow, type,
} from "@/components/travel/panel-test-support"
import {
  clearTripDayTimes, copyActivityToDays, duplicateTripActivity, lockTripDayTimes, saveCardTimes, splitTripActivity,
} from "@/lib/api/travel/days"
import { saveRepeat, saveRepeatDays } from "@/lib/api/travel/repeats"
import { placeActivity, saveActivity } from "@/lib/api/travel/trips"
import { hiddenTimesKey } from "@/lib/travel/panel-keys"

/** Travel features 9, stage 4: moving cards and changing their times. */

vi.mock("@/lib/api/travel/days", () => ({
  clearTripDayTimes: vi.fn(async () => undefined),
  copyActivityToDays: vi.fn(async () => undefined),
  duplicateTripActivity: vi.fn(async () => ({ id: "copy" })),
  lockTripDayTimes: vi.fn(async () => undefined),
  saveCardTimes: vi.fn(async () => undefined),
  splitTripActivity: vi.fn(async () => ({ id: "half" })),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/repeats", () => ({
  saveRepeat: vi.fn(async () => undefined),
  saveRepeatDays: vi.fn(async () => undefined),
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
afterEach(stopPanel)

const LUNCH = card("Lunch", 1, { startTime: "12:00", durationMinutes: 60 })
const said = () => vi.mocked(toast.error).mock.calls.map(([line]) => line)
const drops = () => vi.mocked(placeActivity).mock.calls.map(([input]) => input)
const saves = () => vi.mocked(saveActivity).mock.calls.map(([input]) => input)
const menuRows = () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"]')]
const row = (name: string) =>
  menuRows().find((each) => each.textContent === name) ?? menuRows().find((each) => each.textContent?.trim().startsWith(name))
const rows = () => menuRows().map((each) => each.textContent)
/** A row by how it starts, or by the whole of it when that is a row too. */
const pick = (name: string) => act(async () => row(name)!.click())
/** The fold of a card's right-click each of its rows is under (Travel trips 4, part 12). */
const FOLDS: Record<string, string> = {
  "Move to day": "Days", "Copy to days": "Days", "Set a time": "Times", "Set length": "Times", "Lock time": "Times", "Unlock time": "Times", "Split in two": "Times",
}
/** A card's right-click, and the view of it named, when one is. */
async function rightClick(id: string, view?: string) {
  const on = panel().querySelector(`[data-activity-id="${id}"]`)!
  await act(async () => void on.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 9, clientY: 9 })))
  if (view && FOLDS[view]) await pick(FOLDS[view])
  if (view) await pick(view)
}
const pointer = (target: EventTarget, name: string, x: number, y: number) =>
  act(async () => void target.dispatchEvent(Object.assign(new MouseEvent(`pointer${name}`, { bubbles: true, button: 0, clientX: x, clientY: y }), { pointerType: "mouse" })))

describe("Delete in a card's right-click", () => {
  it("is under the rows that scroll, so it is always in sight, and not on a list of its own", async () => {
    openPanel([card("Lunch", 1, { startTime: "13:00" })])
    await rightClick("Lunch")
    expect(rows().at(-1)).toBe("Delete")
    expect(menuRows().map((each) => each.closest('[data-slot="scroll-area"]') === null).slice(-2)).toEqual([false, true])
    await pick("Days")
    await pick("Move to day")
    expect(row("Delete")).toBeUndefined()
  })
})

describe("dropping on a time (parts 49 to 52, 62 and 64)", () => {
  it("puts an idea on the day and the time under it, and one let go on the heading at its own time", async () => {
    openPanel([card("Walk", null), card("Show", null, { startTime: "20:00" })])
    await drag(cardRow("Walk"), () => middle(timeRow(2, "10:00 AM")))
    expect(drops()).toEqual([{ activityId: "Walk", day: 2, order: ["Walk"], times: [{ activityId: "Walk", startTime: "10:00" }] }])
    await drag(cardRow("Show"), () => ({ x: middle(column(2)).x, y: 45 }))
    expect(drops()[1]).toEqual({ activityId: "Show", day: 2, order: ["Show"] })
  })

  it("lines ticked cards up from there, and says which one's locked time it left", async () => {
    openPanel([card("A", 1), card("Held", 1, { startTime: "18:00", locked: true }), card("B", 1, { durationMinutes: 30 }), card("Tea", 2, { startTime: "11:00" })])
    await click("Mass select")
    for (const id of ["A", "Held", "B"]) await click(`Select ${id}`)
    await drag(cardRow("A"), () => middle(timeRow(2, "10:00 AM")))
    expect(drops()[0]).toMatchObject({ day: 2, times: expect.arrayContaining([{ activityId: "A", startTime: "10:00" }, { activityId: "B", startTime: "12:00" }]) })
    expect((drops()[0] as { times: unknown[] }).times).toHaveLength(2)
    expect(said()).toEqual(["Held kept its time, because it is locked."])
  })

  it("lists the times of the day it is held over while they are hidden, and none once it is dropped", async () => {
    openPanel([card("Walk", 1), LUNCH])
    await click("More for this trip")
    await click("Hide times")
    expect(lines(2)).toEqual([])
    await drag(cardRow("Walk"), () => middle(column(2)), () => {
      expect(lines(2)).toContain("9:00 AM")
      expect(lines(3)).toEqual([])
    })
    expect(lines(2)).toEqual([])
  })

  it("makes the times a place is shut faint while its card is held, and none for a card with no hours", async () => {
    const openingHours = Array.from({ length: 7 }, () => [{ open: "09:00", close: "17:00" }])
    openPanel([card("Museum", 1, { openingHours }), card("Walk", 1)], { trip: { startDate: "2099-01-19" } })
    const faint = () => [...column(2).querySelectorAll("[data-time].opacity-40")].map((each) => each.textContent)
    await drag(cardRow("Museum"), () => middle(timeRow(3, "10:00 AM")), () => expect(faint()).toEqual(["8:00 AM", "8:30 AM", "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM"]))
    expect(faint()).toEqual([])
    await drag(cardRow("Walk"), () => middle(timeRow(3, "10:00 AM")), () => expect(faint()).toEqual([]))
  })

  it("leaves a locked repeat at its time, and says so", async () => {
    openPanel([], { page: { repeats: [repeat("Video", {}, { locked: true })] } })
    await drag(cardRow("Video~2~0"), () => middle(timeRow(2, "4:00 PM")))
    expect(saveRepeatDays).not.toHaveBeenCalled()
    expect(said()).toEqual(["Video kept its time, because it is locked."])
  })
})

describe("pulling down the times (part 53)", () => {
  const pull = async (from: string, to: { x?: number; y: number }) => {
    const at = middle(timeRow(1, from))
    await pointer(timeRow(1, from), "down", at.x, at.y)
    await pointer(window, "move", at.x, at.y + 6)
    await pointer(window, "move", to.x ?? at.x, to.y)
    await pointer(window, "up", to.x ?? at.x, to.y)
    await settle(60)
  }

  it("opens New activity with the time and the length", async () => {
    openPanel([])
    await pull("1:00 PM", { y: middle(timeRow(1, "3:00 PM")).y })
    expect([formField("time").value, formField("length").textContent]).toEqual(["1:00 PM", "2h"])
  })

  it("stops at a card", async () => {
    openPanel([LUNCH])
    await pull("10:30 AM", { y: 2000 })
    expect([formField("time").value, formField("length").textContent]).toEqual(["10:30 AM", "1h 30m"])
  })
})

describe("a card's right-click (parts 54 to 56, 62, 66 to 68 and 71)", () => {
  it("sets the next free time, one of the free ones, or none", async () => {
    openPanel([LUNCH, card("Tour", 1, { startTime: "13:00", durationMinutes: 120 })])
    await rightClick("Lunch", "Set a time")
    // Lunch's own time is free to it, and the first row is after it.
    expect(rows().slice(0, 2)).toEqual(["Set a time", "Next free time, 3:00 PM"])
    expect(rows()).toContain("12:00 PM")
    expect(rows()).not.toContain("1:00 PM")
    expect(rows().at(-1)).toBe("No time")
    await pick("Next free time")
    await rightClick("Lunch", "Set a time")
    await pick("No time")
    expect(saves()).toEqual([{ activityId: "Lunch", startTime: "15:00" }, { activityId: "Lunch", startTime: null }])
  })

  it("sets a length offered, up to the next card, or typed", async () => {
    openPanel([card("Walk", 1, { startTime: "10:00" }), LUNCH])
    await rightClick("Walk", "Set length")
    expect(rows()).toEqual(["Set length", "30m", "1h", "1h 30m", "2h", "3h", "4h", "5h", "6h", "8h", "Until 12:00 PM", "Other"])
    await pick("Until 12:00 PM")
    await rightClick("Walk", "Set length")
    await pick("Other")
    const box = document.body.querySelector<HTMLInputElement>('input[aria-label^="Length"]')!
    await type(box, "1h 45m")
    await press(box, "Enter")
    await rightClick("Walk", "Set length")
    await pick("4h")
    expect(saves().map((save) => save.durationMinutes)).toEqual([120, 105, 240])
  })

  it("locks the time, and splits a visit around Lunch", async () => {
    openPanel([LUNCH, card("Museum", 1, { startTime: "11:00", durationMinutes: 240, locked: true }), card("Tea", 1)])
    expect(cardRow("Museum").querySelector('[aria-label="Time locked"]')).not.toBeNull()
    await rightClick("Museum", "Unlock time")
    expect(saves()).toEqual([{ activityId: "Museum", locked: false }])
    await rightClick("Museum", "Split in two")
    expect(splitTripActivity).toHaveBeenCalledWith({ activityId: "Museum", firstMinutes: 60, second: { startTime: "13:00", durationMinutes: 120 } })
    await rightClick("Tea")
    await pick("Times")
    expect([row("Lock time"), row("Split in two")]).toEqual([undefined, undefined])
  })

  it("puts a duplicate on the next time it fits, and on its own time on a full day", async () => {
    openPanel([LUNCH, card("Tour", 1, { startTime: "13:00", durationMinutes: 60 })])
    await rightClick("Lunch", "Duplicate")
    expect(duplicateTripActivity).toHaveBeenLastCalledWith("Lunch", "14:00")
    await stopPanel()
    startPanel()
    openPanel([LUNCH, card("Tour", 1, { startTime: "13:00", durationMinutes: 420 })])
    await rightClick("Lunch", "Duplicate")
    expect(duplicateTripActivity).toHaveBeenLastCalledWith("Lunch", undefined)
  })

  it("copies to the days ticked, and says which days have something on then", async () => {
    openPanel([LUNCH, card("Tea", 2, { startTime: "12:30" })])
    await rightClick("Lunch", "Move to day")
    expect(rows().filter((each) => each?.includes("taken"))).toEqual(["Day 212:00 PM taken"])
    await pick("Move to day")
    await pick("Copy to days")
    await pick("Copy")
    expect(said()).toEqual(["Tick the days to copy it to first."])
    await pick("Day 2")
    await pick("Day 3")
    await pick("Copy to 2 days")
    expect(copyActivityToDays).toHaveBeenCalledWith("Lunch", [2, 3])
  })
})

describe("an overlap with the times hidden (parts 59 to 61)", () => {
  beforeEach(() => window.localStorage.setItem(hiddenTimesKey("trip-1"), "hidden"))
  const MUSEUM = card("Museum", 1, { startTime: "11:00", durationMinutes: 90 })

  it("moves the later card, ends the earlier one, or is fine", async () => {
    openPanel([MUSEUM, LUNCH])
    expect(column(1).textContent).toContain("Overlaps by 30m")
    await click("Move Lunch to 12:30 PM")
    await click("End Museum at 12:00 PM")
    await click("Lunch overlapping Museum is fine")
    expect(saves()).toEqual([
      { activityId: "Lunch", startTime: "12:30" },
      { activityId: "Museum", durationMinutes: 60 },
      { activityId: "Lunch", overlapOk: { with: "Museum", mine: { startTime: "12:00", durationMinutes: 60 }, theirs: { startTime: "11:00", durationMinutes: 90 } } },
    ])
  })

  it("isn't said again until a time changes", () => {
    const overlapOk = { with: "Museum", mine: { startTime: "12:00", durationMinutes: 60 }, theirs: { startTime: "11:00", durationMinutes: 90 } }
    openPanel([MUSEUM, { ...LUNCH, overlapOk }])
    expect(column(1).textContent).not.toContain("Overlaps")
    reload()
    openPanel([{ ...MUSEUM, durationMinutes: 100 }, { ...LUNCH, overlapOk }])
    expect(column(1).textContent).toContain("Overlaps by 40m")
  })

  it("leaves a locked card's time, and offers nothing with no signal", () => {
    openPanel([MUSEUM, { ...LUNCH, locked: true }])
    expect(button("Move Lunch to 12:30 PM")).toBeUndefined()
    expect(button("End Museum at 12:00 PM")).toBeDefined()
    reload()
    openPanel([MUSEUM, LUNCH], { value: { readOnly: true } })
    expect(column(1).textContent).toContain("Overlaps by 30m")
    expect(column(1).querySelectorAll('button[aria-label*="Lunch"]')).toHaveLength(0)
  })

  it("is fine on that day of a repeat alone", async () => {
    const lunches = [1, 2].map((day) => card(`Lunch ${day}`, day, { startTime: "12:30", durationMinutes: 60 }))
    openPanel(lunches, { page: { repeats: [repeat("Video")] } })
    await click("Video overlapping Lunch 2 is fine")
    const overlapOk = { with: "Lunch 2", mine: { startTime: "13:00", durationMinutes: 120 }, theirs: { startTime: "12:30", durationMinutes: 60 } }
    expect(vi.mocked(saveRepeatDays).mock.calls[0][0]).toEqual({ repeatId: "Video", days: [expect.objectContaining({ day: 2 })], patch: { overlapOk } })
    reload()
    openPanel(lunches, { page: { repeats: [repeat("Video", {}, { days: [repeatDay(2, { overlapOk })] })] } })
    expect([1, 2].map((day) => column(day).textContent!.includes("Overlaps"))).toEqual([true, false])
  })
})

describe("renaming a card (part 69)", () => {
  const box = () => document.body.querySelector<HTMLInputElement>('input[aria-label^="New name for"]')
  const rename = async (id: string) => {
    const name = panel().querySelector(`[data-activity-id="${id}"] [data-card-name]`)!
    await act(async () => void name.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))
  }

  it("saves with Enter, and not with Escape or an empty name", async () => {
    openPanel([card("Walk", 1)])
    for (const [typed, key] of [["River walk", "Escape"], ["  ", "Enter"], ["River walk", "Enter"]]) {
      await rename("Walk")
      await type(box()!, typed)
      await press(box()!, key)
      await settle()
      expect(box()).toBeNull()
    }
    expect(saves()).toEqual([{ activityId: "Walk", title: "River walk" }])
  })

  it("renames a repeat on every day", async () => {
    openPanel([], { page: { repeats: [repeat("Video")] } })
    await rename("Video~2~0")
    expect(document.body.querySelectorAll('input[aria-label^="New name for"]')).toHaveLength(1)
    await type(box()!, "Editing")
    await press(box()!, "Enter")
    expect(saveRepeat).toHaveBeenCalledWith({ repeatId: "Video", fromDay: null, patch: { title: "Editing" } })
  })
})

describe("two cards, a whole day and the List (parts 57, 58, 63 and 73)", () => {
  const tick = async (...ids: string[]) => {
    await click("Mass select")
    for (const id of ids) await click(`Select ${id}`)
    await click(`${ids.length} selected`)
  }

  it("swaps two cards' times, and isn't there for one, three or a stay", async () => {
    const cards = [LUNCH, card("Tea", 2, { startTime: "15:00" }), card("Walk", 2), card("Hotel", 1, { startTime: "15:00", nights: 2 })]
    openPanel(cards)
    await tick("Lunch", "Tea")
    await click("Swap times")
    expect([...vi.mocked(saveCardTimes).mock.calls[0]]).toEqual(["trip-1", [{ activityId: "Lunch", startTime: "15:00" }, { activityId: "Tea", startTime: "12:00" }]])
    for (const ids of [["Lunch"], ["Lunch", "Tea", "Walk"], ["Lunch", "Hotel"]]) {
      stopPanel()
      startPanel()
      openPanel(cards)
      await tick(...ids)
      expect(button("Move to day")).toBeDefined()
      expect(button("Swap times")).toBeUndefined()
    }
  })

  it("says which time is locked instead of swapping", async () => {
    openPanel([{ ...LUNCH, locked: true }, card("Tea", 2, { startTime: "15:00" })])
    await tick("Lunch", "Tea")
    await click("Swap times")
    expect(saveCardTimes).not.toHaveBeenCalled()
    expect(said()).toEqual(["Lunch has a locked time. Unlock it to swap."])
  })

  it("locks a day's times until all of them are, and then unlocks them", async () => {
    openPanel([LUNCH, card("Tea", 1, { startTime: "15:00", locked: true }), card("Dinner", 2, { startTime: "19:00", locked: true }), card("Walk", 3)])
    await click("More for Day 1")
    await click("Times")
    await click("Lock times")
    await click("More for Day 2")
    await click("Times")
    await click("Unlock times")
    expect(vi.mocked(lockTripDayTimes).mock.calls).toEqual([["trip-1", 1, true], ["trip-1", 2, false]])
    await click("More for Day 3")
    await click("Times")
    await click("Lock times")
    expect(said()).toEqual(["Day 3 has no times to lock."])
  })

  it("asks before clearing a day's times, and says how many", async () => {
    openPanel([LUNCH, card("Tea", 1, { startTime: "15:00" }), card("Show", 1, { startTime: "20:00", locked: true }), card("Walk", 1)])
    await click("More for Day 1")
    await click("Times")
    await click("Clear times")
    expect(clearTripDayTimes).not.toHaveBeenCalled()
    const dialog = document.body.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain("2 activities lose their start times")
    expect(dialog.textContent).toContain("1 activity with a locked time keeps it.")
    await click("Clear times", dialog)
    expect(clearTripDayTimes).toHaveBeenCalledWith("trip-1", 1)
  })

  it("changes a time from the List, the taken ones marked", async () => {
    openPanel([LUNCH, card("Walk", 1)], { search: { view: "list" }, page: { repeats: [repeat("Video")] } })
    await act(async () => {
      const cell = button("Time of Walk: None")!
      cell.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
    })
    expect(rows()).toContain("12:00 PMtaken")
    await pick("9:00 AM")
    expect(saves()).toEqual([{ activityId: "Walk", startTime: "09:00" }])
  })

  const box = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!

  it("changes a name and a cost from the List", async () => {
    openPanel([LUNCH], { search: { view: "list" } })
    await click("Name of Lunch")
    await type(box().querySelector("input")!, "Long lunch")
    await press(box().querySelector("input")!, "Enter")
    await settle()
    expect(saves()).toEqual([{ activityId: "Lunch", title: "Long lunch" }])
    await click("Cost of Lunch: None")
    await type(box().querySelector("input")!, "1200")
    await act(async () => void box().querySelector("input")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    expect(saves()[1]).toMatchObject({ activityId: "Lunch", costCents: expect.any(Number) })
  })

  it("asks which days a repeat's change is for, and only its time can differ on one day", async () => {
    openPanel([], { search: { view: "list" }, page: { repeats: [repeat("Video")] } })
    const choicesOf = async (name: RegExp) => {
      const cell = [...panel().querySelectorAll("button")].find((each) => name.test(each.getAttribute("aria-label") ?? ""))!
      await act(async () => cell.click())
      const which = box().querySelector<HTMLElement>('[role="combobox"]')!
      await press(which, "Enter")
      await settle()
      const found = [...document.body.querySelectorAll('[role="option"]')].map((each) => each.textContent)
      await press(document.body.querySelector('[role="listbox"]')!, "Escape")
      await settle()
      return found
    }
    const whole = await choicesOf(/^Name of Video/)
    expect(whole).toHaveLength(2)
    expect(whole[0]).toMatch(/^Every/)
    await act(async () => box().querySelector("input")!.focus())
    await type(box().querySelector("input")!, "Film")
    await press(box().querySelector("input")!, "Enter")
    await settle()
    expect(vi.mocked(saveRepeat).mock.calls).toEqual([[expect.objectContaining({ repeatId: "Video", fromDay: null, patch: { title: "Film" } })]])
    expect(await choicesOf(/^Time of Video/)).toHaveLength(4)
  })

  it("steps through the List's rows with the arrow keys", async () => {
    openPanel([LUNCH, card("Walk", 2)], { search: { view: "list" } })
    const rows = [...panel().querySelectorAll<HTMLElement>("tr[data-activity-id]")]
    await act(async () => rows[0].focus())
    await press(rows[0], "ArrowDown")
    expect(document.activeElement?.getAttribute("data-activity-id")).toBe("Walk")
    await press(rows[1], "ArrowUp")
    expect(document.activeElement?.getAttribute("data-activity-id")).toBe("Lunch")
  })
})

it("moves a card off a day its place is shut to a day its time is free, and says so when none is (part 72)", () => {
  // 19 Jan 2099 is a Monday.
  const openingHours = [1, 1, 1, 1, 1, 1, 1].map((_, day) => (day === 1 ? [] : [{ open: "09:00", close: "17:00" }]))
  const museum = card("Museum", 1, { startTime: "10:00", durationMinutes: 60, openingHours })
  const trip = { trip: { startDate: "2099-01-19" } }
  openPanel([museum, card("Tea", 2, { startTime: "10:30" })], trip)
  expect(cardRow("Museum").closest("li")!.textContent).toContain("Move to Wed")
  stopPanel()
  startPanel()
  openPanel([museum, card("Tea", 2, { startTime: "10:30" }), card("Call", 3, { startTime: "10:00" })], trip)
  expect(cardRow("Museum").closest("li")!.textContent).toContain("Move to Tue10:00 AM taken")
})
