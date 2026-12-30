// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPanel } from "@/components/travel/activity-panel"
import ActivityTypesSettings from "@/components/travel/activity-types-settings"
import { CalendarLinkDialog } from "@/components/travel/calendar-link-dialog"
import {
  button, card, choices, click, column, drag, lines, middle, openPanel, panel, repeat, screenIs, settle, startPanel, stopPanel, types, type PanelOptions,
} from "@/components/travel/panel-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import { placeActivity, saveTrip } from "@/lib/api/travel/trips"
import { countActivityTypeUse, removeActivityType } from "@/lib/api/travel/types"
import { saveView } from "@/lib/api/saved-views"
import { addDays, todayIn } from "@/lib/travel/dates"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 9, stage 8: the List, the Calendar, the Map, Filter and the types. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/repeats", () => ({ saveRepeat: vi.fn(async () => undefined), saveRepeatDays: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(async () => ({ url: "https://t.test/c", webcalUrl: "webcal://t.test/c" })) }))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadSavedPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({
  getActivityTypes: vi.fn(async () => types),
  countActivityTypeUse: vi.fn(async () => ({ activities: 12, places: 1 })),
  removeActivityType: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/saved-views", () => ({ saveView: vi.fn(async () => ({ id: "view" })), updateView: vi.fn(), deleteView: vi.fn() }))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(stopPanel)

const BREAKFAST = card("Breakfast", 1, { startTime: "08:00", durationMinutes: 150, typeId: "type-food" })
const LUNCH = card("Lunch", 1, { startTime: "13:00", durationMinutes: 60, typeId: "type-food" })
const VIDEO = repeat("Video", { times: [{ slot: 0, startTime: "14:00", durationMinutes: 120 }] })
const MEDICINE = repeat("Medicine", { times: [{ slot: 0, startTime: null, durationMinutes: null }, { slot: 1, startTime: null, durationMinutes: null }] })
const list = (more: PanelOptions = {}): PanelOptions => ({ ...more, search: { view: "list", ...more.search } })
/** The List's rows as they read, a day's name and its free time among them. */
const listed = () => [...panel().querySelectorAll("tbody tr")].map((row) => row.querySelector("td")!.textContent!.trim())
const listRow = (name: string) => [...panel().querySelectorAll("tbody tr")].find((row) => row.textContent!.includes(name))!
/** A tick box by its words. */
const box = (name: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll<HTMLElement>('[role="checkbox"]')].find((each) => (each.closest("label") ?? within.querySelector(`label[for="${each.id}"]`))?.textContent?.trim() === name)!
const tick = (name: string) => act(async () => box(name).click())

describe("the List's free time (parts 136 and 137)", () => {
  it("is a row between a day's rows, which adds an activity at its start", async () => {
    openPanel([BREAKFAST, LUNCH], list())
    expect(listed().filter((row) => row.endsWith("free"))).toEqual([
      "10:30 AM to 1:00 PM free", "2:00 PM to 8:00 PM free", "8:00 AM to 8:00 PM free", "8:00 AM to 8:00 PM free",
    ])
    expect(listed().indexOf("10:30 AM to 1:00 PM free")).toBe(listed().findIndex((row) => row.includes("Breakfast")) + 1)
    // An empty day has its free time in place of the words, which Ideas keeps.
    expect(listed().filter((row) => row === "Nothing planned")).toHaveLength(1)
    await click("10:30 AM to 1:00 PM free on Day 1. Add an activity")
    // The two choices a time on the Board opens (Travel features 11, part 5).
    expect(choices()!.getAttribute("aria-label")).toBe("Day 1 at 10:30 AM")
  })

  it("isn't there while sorted, filtered, or with the times hidden, which the ⋮ does here too", async () => {
    openPanel([BREAKFAST, LUNCH], list({ search: { q: "Lunch" } }))
    await settle()
    expect(listed().some((row) => row.endsWith("free"))).toBe(false)
    stopPanel()
    startPanel()
    openPanel([BREAKFAST, LUNCH], list())
    await click("More for this trip")
    await click("Hide times")
    expect(listed().some((row) => row.endsWith("free"))).toBe(false)
    expect(listed()).toContain("Nothing planned")
  })

  it("starts from now today, and is plain words with no signal", () => {
    vi.useFakeTimers({ now: new Date(2099, 0, 5, 14, 10), toFake: ["Date"] })
    try {
      openPanel([BREAKFAST], list({ trip: { startDate: addDays(todayIn(null), -1), days: 2 }, value: { readOnly: true } }))
    } finally {
      vi.useRealTimers()
    }
    const free = [...panel().querySelectorAll("[data-free-time]")]
    expect(free.map((row) => row.textContent)).toEqual(["10:30 AM to 8:00 PM free", "2:30 PM to 8:00 PM free"])
    expect(free[0].querySelector("button")).toBeNull()
  })

  it("takes a row let go on it, at its start and on its day", async () => {
    openPanel([BREAKFAST, LUNCH, card("Museum", 2, { durationMinutes: 60 })], list())
    await click("Mass select")
    const grip = listRow("Museum").querySelector('[aria-label^="Drag"]')!
    await drag(grip, () => middle(listRow("10:30 AM to 1:00 PM free")))
    expect(vi.mocked(placeActivity).mock.calls[0][0]).toMatchObject({ activityId: "Museum", day: 1, times: [{ activityId: "Museum", startTime: "10:30" }] })
  })
})

describe("a day's repeats on the List (part 138)", () => {
  it("are one row that opens, and one alone is itself", async () => {
    openPanel([LUNCH], list({ page: { repeats: [VIDEO, MEDICINE] } }))
    expect(listed().filter((row) => row === "2 repeats")).toHaveLength(3)
    expect(listed().some((row) => row.includes("Video"))).toBe(false)
    await click("2 repeats on Day 1")
    expect(listed().filter((row) => row.includes("Video"))).toHaveLength(1)
    // Medicine is twice a day, and one repeat.
    expect(listed().filter((row) => row.includes("Medicine"))).toHaveLength(2)
    await click("2 repeats on Day 1")
    expect(listed().some((row) => row.includes("Video"))).toBe(false)
    stopPanel()
    startPanel()
    openPanel([], list({ page: { repeats: [VIDEO] } }))
    expect(listed().filter((row) => row.includes("Video"))).toHaveLength(3)
  })

  it("start open when a filter finds them", async () => {
    openPanel([LUNCH], list({ page: { repeats: [VIDEO, repeat("Gym")] }, search: { type: "type-work" } }))
    await settle()
    expect(listed().filter((row) => row.includes("Video")).length).toBeGreaterThan(0)
  })
})

describe("the Calendar's free hours (part 139)", () => {
  it("are under each day of the trip, and not on a full one", () => {
    const full = card("Tour", 2, { startTime: "08:00", durationMinutes: 720 })
    openPanel([BREAKFAST, full], { search: { view: "calendar" }, trip: { startDate: "2099-01-19" } })
    const free = [...panel().querySelectorAll("p")].map((each) => each.textContent).filter((words) => words?.endsWith("free"))
    expect(free).toEqual(["9h 30m free", "12h free"])
  })
})

const openFilter = () => click([...document.querySelectorAll("button")].find((each) => each.getAttribute("aria-label")?.startsWith("Filter"))!.getAttribute("aria-label")!)

describe("Filter (parts 141 to 143)", () => {
  const drop = async (label: string) =>
    act(async () => [...document.querySelectorAll<HTMLElement>("button")].find((each) => each.getAttribute("aria-label")?.startsWith(`${label}:`))!.click())

  it("takes several types, and All but this", async () => {
    const now = openPanel([LUNCH, card("Museum", 1), card("Bus", 1, { typeId: "type-transport" })])
    await openFilter()
    await drop("Type")
    await tick("Restaurant")
    await tick("Sight")
    expect(now.search.type).toBe("type-food,type-sight")
    await settle()
    expect(lines(1).filter((each) => ["Lunch", "Museum", "Bus"].includes(each!))).toHaveLength(2)
    await click("All but Restaurant")
    expect(now.search.type?.split(",")).not.toContain("type-food")
    expect(now.search.type?.split(",")).toContain("other")
    // Every one ticked is no filter.
    await tick("Restaurant")
    expect(now.search.type).toBeUndefined()
  })

  it("keeps only the weekdays ticked, says how many days it hides, and Jump to a day brings one back", async () => {
    // 19 Jan 2099 is a Monday, so Days 6 and 7 are the weekend.
    const now = openPanel([], { trip: { startDate: "2099-01-19", days: 7 } })
    await openFilter()
    await drop("Weekday")
    await tick("Weekends")
    expect(now.search.weekdays).toBe("sat,sun")
    await settle()
    expect([1, 5, 6, 7].map((day) => Boolean(column(day)))).toEqual([false, false, true, true])
    expect(panel().textContent).toContain("5 days hidden by the filter")
    await click("Show every day")
    expect(now.search.weekdays).toBeUndefined()
    expect(column(1)).toBeTruthy()
  })

  it("has no Weekday on a trip with no dates, and leaves out a day with under 2 free hours", async () => {
    const full = card("Tour", 2, { startTime: "08:00", durationMinutes: 660 })
    openPanel([full], { search: { free: "2h", weekdays: "sat" } })
    await settle()
    expect([1, 2, 3].map((day) => Boolean(column(day)))).toEqual([true, false, true])
    expect(panel().textContent).toContain("1 day hidden by the filter")
    await openFilter()
    expect(document.body.textContent).toContain("Free time")
    expect(document.body.textContent).not.toContain("Weekday")
  })
})

describe("a saved view keeps the times (part 144)", () => {
  it("names the types ticked in the window that saves it", async () => {
    openPanel([LUNCH], { search: { type: "type-food" } })
    await settle()
    await openFilter()
    await click("Save as view")
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("these filters again: Restaurant · Times shown.")
  })

  it("saves whether they show, puts them back, and says when a type it had is gone", async () => {
    const view = { id: "v1", name: "Food only", filters: { type: "type-food,type-gone", times: "hidden" }, names: { "type-food": "Food", "type-gone": "Coffee" } }
    const now = openPanel([LUNCH], { search: { q: "Lunch" }, page: { views: [view] } as never })
    await settle()
    await click("Filter")
    await click("Save as view")
    const name = document.querySelector<HTMLInputElement>('[role="dialog"] input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Lunches")
      name.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => name.closest("form")!.requestSubmit())
    await settle()
    expect(vi.mocked(saveView).mock.calls[0][0]).toMatchObject({ name: "Lunches", filters: { q: "Lunch", times: "shown" } })
    await click("Cancel").catch(() => undefined)

    const views = [...document.querySelectorAll<HTMLElement>("button")].find((each) => each.getAttribute("aria-label")?.includes("iews") || each.textContent?.includes("Views"))!
    await act(async () => views.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await act(async () => views.click())
    const row = [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find((each) => each.textContent?.includes("Food only"))!
    await act(async () => row.click())
    await settle()
    expect(now.search).toMatchObject({ type: "type-food" })
    expect(vi.mocked(showErrorToast).mock.calls.at(-1)![0]).toBe("Coffee was removed, so the view opens without it.")
    expect(lines(1)).toEqual(["Lunch"])
  })
})

describe("types for the phone calendar (part 145)", () => {
  it("are all ticked at first, change the count as they are ticked, and hold when ticked fast", async () => {
    openPanel([LUNCH, card("Museum", 1, { startTime: "15:00" })], { trip: { startDate: "2099-01-19" } }, <CalendarLinkDialog open onClose={() => {}} />)
    await settle()
    expect(document.body.textContent).toContain("2 activities will show")
    act(() => {
      box("Restaurant").click()
      box("Other or no type").click()
    })
    expect(document.body.textContent).toContain("1 activity will show")
    await settle()
    expect(vi.mocked(saveTrip).mock.calls.at(-1)![0]).toEqual({ tripId: "trip-1", phoneTypesOff: ["type-food", "type-other", "none"] })
    act(() => ["Restaurant", "Other or no type", "Sight"].forEach((name) => box(name).click()))
    expect(document.body.textContent).toContain("No ticked type has an activity with a start time")
  })
})

describe("removing a type (part 146)", () => {
  const settings = () => openPanel([], {}, <TooltipProvider><ActivityTypesSettings /></TooltipProvider>)
  it("asks where its activities go, with Other picked, and only when something uses it", async () => {
    settings()
    await settle()
    await click("Remove Restaurant")
    expect(document.body.textContent).toContain("Move its 12 activities and 1 saved place to")
    expect(document.querySelector("#remove-type-move-to")!.textContent).toContain("Other")
    await click("Remove type")
    expect(removeActivityType).toHaveBeenCalledWith("type-food", "type-other")
    vi.mocked(countActivityTypeUse).mockResolvedValueOnce({ activities: 0, places: 0 })
    await click("Remove Sight")
    expect(document.body.textContent).toContain("No activity uses it.")
    expect(document.querySelector("#remove-type-move-to")).toBeNull()
  })
})

describe("a Work activity's panel (part 147)", () => {
  const open = (patch: Parameters<typeof card>[2]) => {
    const each = card(`Call ${JSON.stringify(patch)}`, 1, patch)
    openPanel([each], {}, <ActivityPanel activityId={each.id} />)
  }
  const shows = () => ["Place", "Rating", "Must do"].filter((name) => [...document.querySelectorAll("span")].some((each) => each.textContent === name))
  it("leaves out Place, Rating and Must do until Show more, and never one with something in it", async () => {
    open({ typeId: "type-work", done: true })
    expect(shows()).toEqual([])
    await click("Show more")
    expect(shows()).toEqual(["Place", "Rating", "Must do"])
    expect(button("Show more")).toBeUndefined()
    stopPanel()
    startPanel()
    open({ typeId: "type-work", mustDo: true, place: { name: "Office" } as never })
    expect(shows()).toEqual(["Place", "Must do"])
    stopPanel()
    startPanel()
    open({ typeId: "type-sight", done: true })
    expect(shows()).toEqual(["Place", "Rating", "Must do"])
  })
})
