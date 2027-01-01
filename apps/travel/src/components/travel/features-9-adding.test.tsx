// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AddManyToTrip } from "@/components/travel/add-to-trip"
import {
  addNewOn, button, card, choices, click, column, formField, lines, newField, openPanel, press, repeat, screenIs, sendNew, settle, startPanel, stopPanel, timeRow, type, types, type PanelOptions,
} from "@/components/travel/panel-test-support"
import { PasteBooking } from "@/components/travel/paste-booking"
import { StartTimeField } from "@/components/travel/start-time-field"
import { readBooking } from "@/lib/api/travel/booking-email"
import { makeRepeat } from "@/lib/api/travel/repeats"
import { addManyPlaces } from "@/lib/api/travel/saved-places"
import { loadTrip, makeActivity } from "@/lib/api/travel/trips"
import { showErrorToast } from "@/lib/toast/error-toast"
import { todayIn } from "@/lib/travel/dates"

/** Travel features 9, stage 3: adding on a time. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({ makeActivity: vi.fn(async () => ({ id: "new" })), loadTrip: vi.fn(), saveActivity: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/repeats", () => ({ makeRepeat: vi.fn(async () => ({ id: "new" })) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({ readBooking: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({
  loadSavedPlaces: vi.fn(async () => []),
  addManyPlaces: vi.fn(async () => ({ firstId: "copy", added: 2, already: 0, gone: 0 })),
}))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(() => {
  vi.useRealTimers()
  stopPanel()
})

const LUNCH = card("Lunch", 1, { startTime: "13:00", durationMinutes: 60 })
const made = () => vi.mocked(makeActivity).mock.calls.map(([input]) => [input.title, input.day, input.startTime, input.durationMinutes ?? null])
const rows = () => [...document.body.querySelectorAll('[role="listbox"][aria-label="Times"] [role="option"]')].map((each) => each.textContent)
const openForm = async (cards = [LUNCH], options: PanelOptions = {}, day = 1) => {
  const now = openPanel(cards, options)
  await click(`Add to Day ${day}`)
  await click("New activity")
  return now
}
const choose = async (trigger: string, option: string) => {
  await press(document.body.querySelector(`[id$="${trigger}"]`)!, "Enter")
  await settle()
  await act(async () => {
    const found = [...document.body.querySelectorAll<HTMLElement>('[role="option"], [role="menuitem"]')].find((each) => each.textContent === option)!
    found.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  await settle()
}

describe("the start time's list (part 36)", () => {
  it("lists the day's times with the taken ones marked, and takes one", async () => {
    await openForm()
    await act(async () => formField("time").click())
    expect(rows()).toHaveLength(24)
    expect(rows().slice(9, 13)).toEqual(["12:30 PM", "1:00 PMtaken", "1:30 PMtaken", "2:00 PM"])
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')][12].click())
    expect(formField("time").value).toBe("2:00 PM")
    expect(rows()).toEqual([])
  })

  it("reads a typed time, one outside the day's hours too, and says so when it can't", async () => {
    await openForm()
    await type(formField("time"), "915am")
    expect(rows()).toEqual([])
    await type(formField("time"), "9:3")
    expect(rows()).toEqual(["9:30 AM"])
    await type(formField("time"), "6:45am")
    await act(async () => formField("time").focus())
    await act(async () => formField("time").blur())
    expect(formField("time").value).toBe("6:45 AM")
    await type(formField("time"), "soon")
    await act(async () => formField("time").focus())
    await act(async () => formField("time").blur())
    expect(showErrorToast).toHaveBeenCalledTimes(1)
    expect(formField("time").value).toBe("6:45 AM")
    // Letters and a colon: a phone keeps its ordinary keyboard.
    expect(formField("time").type).toBe("text")
    expect(formField("time").inputMode).toBe("")
  })

  it("moves with the arrow keys, and Enter takes the marked time without making anything", async () => {
    await openForm()
    await type(formField("title"), "Walk")
    await act(async () => formField("time").focus())
    await press(formField("time"), "ArrowDown")
    await press(formField("time"), "ArrowDown")
    await press(formField("time"), "Enter")
    expect(formField("time").value).toBe("8:30 AM")
    expect(makeActivity).not.toHaveBeenCalled()
  })

  it("saves one picked, cleared or left in the box, once each", async () => {
    const saved = vi.fn()
    function Box() {
      const [value, setValue] = React.useState("09:00")
      return <StartTimeField id="t" value={value} times={[{ minutes: 600, taken: false }]} onChange={setValue} onCommit={saved} />
    }
    openPanel([], {}, <Box />)
    const box = document.getElementById("t") as HTMLInputElement
    await act(async () => box.click())
    await act(async () => document.body.querySelector<HTMLElement>('[role="option"]')!.click())
    await type(box, "10:15")
    expect(saved.mock.calls).toEqual([["10:00"]])
    await act(async () => box.focus())
    await act(async () => box.blur())
    await click("Clear the start time")
    expect(saved.mock.calls).toEqual([["10:00"], ["10:15"], [""]])
  })
})

describe("New activity's length and overlap (parts 37 and 39)", () => {
  it("runs until the next activity, and follows the start time", async () => {
    await openForm()
    await type(formField("title"), "Walk")
    await type(formField("time"), "9am")
    await choose("-length", "Until 1:00 PM")
    expect(document.body.querySelector('[id$="-length"]')!.textContent).toBe("Until 1:00 PM")
    await type(formField("time"), "11:15am")
    await click("Create activity")
    expect(made()).toEqual([["Walk", 1, "11:15", 105]])
  })

  it("has no such row with nothing after it", async () => {
    await openForm([LUNCH], {}, 2)
    await press(document.body.querySelector('[id$="-length"]')!, "Enter")
    await settle()
    expect(document.body.textContent).not.toContain("Until")
  })

  it("says what it overlaps, until the time is a free one", async () => {
    await openForm([LUNCH, card("Call", 1, { startTime: "14:30", durationMinutes: 60 })])
    await type(formField("time"), "12:30pm")
    expect(document.body.textContent).toContain("Overlaps Lunch by 30m")
    await type(formField("time"), "1:45pm")
    expect(document.body.textContent).toContain("Overlaps Lunch by 15m and Call by 15m")
    await type(formField("time"), "10am")
    expect(document.body.textContent).not.toContain("Overlaps")
  })
})

describe("a time and a repeat typed in the name (parts 38 and 47)", () => {
  it("fills the boxes, leaves the words out of the name, and puts them back on a click", async () => {
    await openForm()
    await type(formField("title"), "3pm-5pm Editing")
    expect(formField("time").value).toBe("3:00 PM")
    expect(document.body.querySelector('[id$="-length"]')!.textContent).toBe("2h")
    await click("Keep 3pm-5pm in the name")
    expect(formField("time").value).toBe("8:00 AM")
    await click("Create activity")
    expect(made()).toEqual([["3pm-5pm Editing", 1, "08:00", null]])
  })

  it("sets Repeat, and one click turns it back", async () => {
    await openForm()
    await type(formField("title"), "Every day 3pm-5pm Editing")
    const repeats = () => document.body.querySelector('[id$="-repeat"]')!.textContent
    expect(repeats()).toBe("Every day")
    await click("Keep Every day in the name")
    expect(repeats()).toBe("Does not repeat")
    expect(formField("time").value).toBe("3:00 PM")
    await type(formField("title"), "Every Day Cafe")
    await click("Create activity")
    expect(made()).toEqual([["Every Day Cafe", 1, "08:00", null]])
  })

  it("makes the repeat it says", async () => {
    await openForm()
    await type(formField("title"), "every 3 days 3pm-5pm Editing")
    await click("Create activity")
    expect(vi.mocked(makeRepeat).mock.calls[0][0]).toMatchObject({
      title: "Editing",
      rule: { kind: "every", every: 3, times: [{ startTime: "15:00", durationMinutes: 120 }] },
    })
  })
})

describe('a day\'s "+" and Create and add another (parts 40 and 43)', () => {
  it("opens on the next free time, and with none left it is empty", async () => {
    await openForm([card("Breakfast", 1, { startTime: "08:00", durationMinutes: 60 })])
    expect(formField("time").value).toBe("9:00 AM")
    stopPanel()
    startPanel()
    await openForm([card("Tour", 1, { startTime: "08:00", durationMinutes: 720 })])
    expect(formField("time").value).toBe("")
  })

  it("is the next one from now on today, in the trip's time zone", async () => {
    vi.useFakeTimers({ now: new Date("2027-02-01T05:10:00Z"), toFake: ["Date"] })
    const timeZone = "Asia/Tokyo"
    await openForm([], { trip: { startDate: todayIn(timeZone), timeZone } })
    expect(formField("time").value).toBe("2:30 PM")
  })

  it("stays open and empty on the same day, on the next free time", async () => {
    const now = await openForm()
    await type(formField("title"), "Walk")
    await type(formField("time"), "12pm")
    await click("Create and add another")
    expect(formField("title").value).toBe("")
    expect(document.activeElement).toBe(formField("title"))
    // After Lunch, which is on from 1:00 PM to 2:00 PM.
    expect(formField("time").value).toBe("2:00 PM")
    await type(formField("title"), "Tea")
    await click("Create and add another")
    await type(formField("title"), "Bar")
    await click("Create activity")
    expect(made()).toEqual([["Walk", 1, "12:00", null], ["Tea", 1, "14:00", null], ["Bar", 1, "15:00", null]])
    expect(now.opened).toEqual(["new"])
  })
})

describe("on the Board (parts 41, 42 and 46)", () => {
  it('opens the two choices where a card ends from "1h 15m free"', async () => {
    openPanel([card("Tea", 1, { startTime: "09:45", durationMinutes: 30 }), card("Museum", 1, { startTime: "11:30" })])
    await click("More for this trip")
    await click("Hide times")
    await click("1h 15m free. Add an activity at 10:15 AM")
    expect(choices()!.getAttribute("aria-label")).toBe("Day 1 at 10:15 AM")
    expect([...choices()!.querySelectorAll("button")].map((each) => each.textContent)).toEqual(["Your Places", "New activity"])
  })

  it("adds a new one on the time clicked, with its type and must do, and leaves the right panel", async () => {
    const now = openPanel([LUNCH])
    await addNewOn(timeRow(2, "8:30 AM"))
    expect(document.activeElement).toBe(newField("name"))
    await type(newField("name")!, "Walk")
    await act(async () => choices()!.querySelector<HTMLElement>('[role="checkbox"]')!.click())
    await sendNew()
    expect(made()).toEqual([["Walk", 2, "08:30", null]])
    expect(vi.mocked(makeActivity).mock.calls[0][0]).toMatchObject({ mustDo: true, typeId: null, nights: null })
    // It isn't opened, which would take the keyboard to its notes.
    expect(now.opened).toEqual([])
    expect(choices()).toBeUndefined()
    // The keyboard is on the next free time, to go on from.
    await settle(40)
    expect(document.activeElement).toBe(timeRow(2, "9:00 AM"))
  })

  it("reads a time in the name there too", async () => {
    openPanel([LUNCH])
    await addNewOn(timeRow(2, "8:30 AM"))
    await type(newField("name")!, "3-5pm Editing")
    await sendNew()
    expect(made()).toEqual([["Editing", 2, "15:00", 120]])
  })

  it("makes nothing on Escape, which gives the keyboard back to the time, and with no name", async () => {
    openPanel([LUNCH])
    await addNewOn(timeRow(2, "8:30 AM"))
    await sendNew()
    expect(newField("name")!.getAttribute("aria-invalid")).toBe("true")
    await press(newField("name")!, "Escape")
    await settle(40)
    expect(choices()).toBeUndefined()
    expect(document.activeElement).toBe(timeRow(2, "8:30 AM"))
    expect(makeActivity).not.toHaveBeenCalled()
  })

  it("opens the whole form for a repeat typed there", async () => {
    openPanel([LUNCH])
    await addNewOn(timeRow(2, "8:30 AM"))
    await type(newField("name")!, "every day 3pm Editing")
    await sendNew()
    expect(document.body.querySelector('[id$="-repeat"]')!.textContent).toBe("Every day")
    expect(formField("time").value).toBe("3:00 PM")
    expect(makeActivity).not.toHaveBeenCalled()
  })

  it("has a menu on its right-click, whose New repeat has Every day picked", async () => {
    openPanel([LUNCH])
    await act(async () => void timeRow(2, "8:30 AM").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))
    const item = (name: string) => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === name)
    expect(item("New activity")).toBeDefined()
    await act(async () => item("New repeat")!.click())
    await settle()
    expect(formField("time").value).toBe("8:30 AM")
    expect(document.body.querySelector('[id$="-repeat"]')!.textContent).toBe("Every day")
  })
})

describe("the ready-made repeats (part 48)", () => {
  it("fills the form and makes nothing by itself", async () => {
    await openForm([], { trip: { startDate: "2027-02-01" } })
    await click("Work")
    expect([formField("title").value, formField("time").value, document.body.querySelector('[id$="-repeat"]')!.textContent]).toEqual(["Work", "9:00 AM", "Monday to Friday"])
    expect(makeRepeat).not.toHaveBeenCalled()
    await click("Create activity")
    expect(vi.mocked(makeRepeat).mock.calls[0][0]).toMatchObject({ title: "Work", typeId: "type-work", rule: { weekdays: [1, 2, 3, 4, 5], times: [{ durationMinutes: 240 }] } })
  })

  it("moves one outside the trip's hours to the first free time", async () => {
    await openForm([], { trip: { hours: { from: "10:00", to: "16:00", weekend: null, step: 30, gap: 0 } } as never })
    await click("Gym")
    expect(formField("time").value).toBe("10:00 AM")
  })
})

describe("the other ways to add (parts 44 and 45)", () => {
  it("adds many places from a start time, with the taken ones marked, and no time in Ideas", async () => {
    vi.mocked(loadTrip).mockResolvedValue({ trip: { id: "rome", days: 3, startDate: null, timeZone: null }, activities: [{ ...LUNCH, day: 2 }], repeats: [repeat("Gym")], types } as never)
    const trip = { id: "rome", name: "Rome", days: 3, startDate: null, timeZone: null, status: "planning", archivedAt: null, deletedAt: null }
    openPanel([], {}, <AddManyToTrip trips={[trip as never]} places={["a", "b"].map((id) => ({ id, from: "saved", typeId: null, city: null }))} onDone={() => {}} />)
    expect(document.getElementById("add-many-to-trip-time")).toBeNull()
    await choose("add-many-to-trip-day", "Day 2")
    const box = document.getElementById("add-many-to-trip-time") as HTMLInputElement
    expect(box.value).toBe("")
    await act(async () => box.click())
    expect(rows()[10]).toBe("1:00 PMtaken")
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')][2].click())
    await click("Add to a trip")
    expect(addManyPlaces).toHaveBeenCalledWith(
      "rome",
      [{ id: "a", from: "saved", startTime: "09:00", nights: null }, { id: "b", from: "saved", startTime: "10:00", nights: null }],
      { day: 2, mustDo: false, city: null }
    )
  })

  it("says what a pasted booking overlaps, before it is made", async () => {
    vi.mocked(readBooking).mockResolvedValue({ title: "Tour", day: 1, startTime: "13:30", date: null, nights: null, typeId: null, placeName: "", address: "", costCents: null } as never)
    openPanel([LUNCH], {}, <PasteBooking open onClose={() => {}} tripId="trip-1" days={3} startDate={null} today={null} types={types} currency="CAD" onCreated={() => {}} />)
    const email = document.body.querySelector("textarea")!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(email, "Your tour is booked")
      email.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => [...document.body.querySelectorAll("button")].find((each) => /read/i.test(each.textContent ?? ""))!.click())
    await settle()
    expect(document.body.textContent).toContain("Overlaps Lunch by 30m")
    await type(document.getElementById("paste-booking-time") as HTMLInputElement, "3pm")
    expect(document.body.textContent).not.toContain("Overlaps")
    expect(makeActivity).not.toHaveBeenCalled()
  })
})

it("the times stay plain with no signal: no box, no menu and no button on the free line", async () => {
  openPanel([card("Tea", 1, { startTime: "09:45", durationMinutes: 30 }), card("Museum", 1, { startTime: "11:30" })], { value: { readOnly: true } })
  await act(async () => timeRow(2, "8:30 AM").click())
  expect(choices()).toBeUndefined()
  await click("More for this trip")
  await click("Hide times")
  expect(lines(1)).toEqual(["Tea", "Museum"])
  expect(column(1).textContent).toContain("1h 15m free")
  expect(button("1h 15m free. Add an activity at 10:15 AM")).toBeUndefined()
})
