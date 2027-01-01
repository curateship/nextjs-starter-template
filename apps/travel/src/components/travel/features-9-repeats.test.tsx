// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPanel } from "@/components/travel/activity-panel"
import { BinDropdown } from "@/components/travel/bin-dropdown"
import { CalendarLinkDropdown } from "@/components/travel/calendar-link"
import { DuplicateTrip } from "@/components/travel/duplicate-trip"
import {
  button, card, cardRow, click, column, drag, lines, middle, openPanel, panel, repeat, repeatDay, screenIs, settle, startPanel, stopPanel, timeRow, type PanelOptions,
} from "@/components/travel/panel-test-support"
import { RateTrip } from "@/components/travel/rate-trip"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { TripMenu } from "@/components/travel/trip-menu"
import { getCalendarLink } from "@/lib/api/travel/calendar"
import { deleteRepeat, putRepeatBack, saveRepeat, saveRepeatDays, skipRepeats } from "@/lib/api/travel/repeats"
import { copyTripAs, loadBin } from "@/lib/api/travel/trip-admin"
import { placeActivity, saveTrip } from "@/lib/api/travel/trips"
import { addDays, todayIn } from "@/lib/travel/dates"

/** Travel features 9, stage 2: repeats on the screen. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/repeats", () => ({
  deleteRepeat: vi.fn(async () => undefined),
  deleteRepeatForGood: vi.fn(async () => undefined),
  putRepeatBack: vi.fn(async () => undefined),
  saveRepeat: vi.fn(async () => undefined),
  saveRepeatDays: vi.fn(async () => undefined),
  saveRepeatPhotos: vi.fn(async () => undefined),
  skipRepeats: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({ loadBin: vi.fn(), copyTripAs: vi.fn(async () => ({ id: "copy" })) }))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(async () => ({ url: "https://t.test/c", webcalUrl: "webcal://t.test/c" })) }))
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

const VIDEO = repeat("Video")
const LUNCH = card("Lunch", 1, { startTime: "12:00", durationMinutes: 60 })
const withRepeats = (repeats: ReturnType<typeof repeat>[], more: PanelOptions = {}): PanelOptions => ({ ...more, page: { repeats, ...more.page } })
const text = () => document.body.textContent
const saved = () => vi.mocked(saveRepeat).mock.calls.map(([input]) => input)
const savedDays = () => vi.mocked(saveRepeatDays).mock.calls.map(([input]) => input)
const today = todayIn(null)

describe("a repeat on the Board (parts 11 to 15 and 23)", () => {
  it("is on every day at its time, which is no longer free, and is no activity of the day", () => {
    openPanel([LUNCH], withRepeats([VIDEO]))
    for (const day of [1, 2, 3]) {
      expect(lines(day)).toContain(`Video~${day}~0`)
      expect(lines(day)).not.toContain("1:30 PM")
      expect(lines(day)).toContain("3:00 PM")
    }
    expect(lines("ideas")).toEqual([])
    // Between the cards by the clock.
    expect(lines(1).slice(lines(1).indexOf("Lunch"), lines(1).indexOf("Lunch") + 3)).toEqual(["Lunch", "Video~1~0", "3:00 PM"])
  })

  it("opens on the day clicked, and Done is that day's alone", async () => {
    const now = openPanel([], withRepeats([VIDEO]))
    await act(async () => cardRow("Video~2~0").click())
    expect(now.opened).toEqual(["Video~2~0"])
    await click("Mark Video done", column(2))
    expect(savedDays()).toMatchObject([{ repeatId: "Video", days: [{ day: 2, slot: 0 }], patch: { done: true } }])
  })

  it("moves that day's time alone when dragged, and never as a card", async () => {
    openPanel([LUNCH], withRepeats([VIDEO]))
    await drag(cardRow("Video~2~0"), () => middle(timeRow(2, "4:00 PM")))
    expect(savedDays()).toEqual([{ repeatId: "Video", days: [expect.objectContaining({ day: 2, slot: 0 })], patch: { ownTime: { startTime: "16:00", durationMinutes: 120 } } }])
    expect(placeActivity).not.toHaveBeenCalled()
    // Off its day it goes back.
    await drag(cardRow("Video~3~0"), () => middle(timeRow(1, "4:00 PM")))
    expect(savedDays()).toHaveLength(1)
  })

  it("is off a day with No repeats on this day, and back with Bring repeats back", async () => {
    openPanel([], withRepeats([repeat("Video", {}, { days: [repeatDay(1, { skip: "hand" })] })]))
    expect(lines(1)).toContain("1:30 PM")
    await click("More for Day 2")
    await click("No repeats on this day")
    await click("More for Day 1")
    await click("Bring repeats back")
    expect(vi.mocked(skipRepeats).mock.calls).toEqual([["trip-1", 2, true], ["trip-1", 1, false]])
  })

  it("hides from Filter's Repeats, and its time stays taken", async () => {
    openPanel([LUNCH], withRepeats([VIDEO], { search: { repeats: "hide" } }))
    await settle()
    expect(lines(1)).not.toContain("Video~1~0")
    expect(lines(1)).not.toContain("1:30 PM")
  })

  it("is found once by a search, on today or the next day it runs, with how many days it is on (part 32)", async () => {
    openPanel([LUNCH], withRepeats([VIDEO], { search: { q: "video" }, trip: { startDate: addDays(today, -1) } }))
    await settle()
    expect(panel().querySelectorAll("[data-repeat]")).toHaveLength(1)
    expect(column(2).textContent).toContain("on 3 days")
  })

  it("can't be changed with no signal", () => {
    openPanel([], withRepeats([VIDEO], { value: { readOnly: true } }))
    expect(cardRow("Video~1~0")).toBeDefined()
    expect(button("Mark Video done")).toBeUndefined()
  })
})

describe("its panel (parts 13, 14 and 16)", () => {
  const openOn = (id: string, one = VIDEO, more: PanelOptions = {}) => openPanel([], withRepeats([one], more), <ActivityPanel activityId={id} />)
  const pickScope = async (name: string) => {
    await act(async () => {
      const trigger = [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Changes for"))!
      trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    await settle()
    const option = [...document.body.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((each) => each.textContent === name)!
    await act(async () => option.click())
    await settle()
  }

  it("saves for every day, or from this day on", async () => {
    openOn("Video~2~0", VIDEO, { trip: { startDate: "2027-02-01" } })
    expect(text()).toContain("Every day")
    const phone = () => document.getElementById([...document.body.querySelectorAll("label")].find((each) => each.textContent === "Phone calendar")!.htmlFor)!
    await act(async () => phone().click())
    await settle()
    await pickScope("From this day on")
    await act(async () => phone().click())
    await settle()
    expect(saved().map(({ fromDay, patch }) => [fromDay, Object.keys(patch)])).toEqual([[null, ["onPhone"]], [2, ["onPhone"]]])
  })

  it("says that only the time can differ on one day", async () => {
    openOn("Video~2~0")
    await pickScope("This day")
    expect(text()).toContain("Only the time, the length, the notes and the ticks can differ on one day.")
  })

  it("says why it isn't on a day, and shows it anyway", async () => {
    openOn("Video~2~0", VIDEO, { value: { weather: { forecast: [], typical: [], holidays: [{ day: 2, name: "Christmas Day" }] } } })
    await act(async () => document.body.querySelector<HTMLElement>('[data-slot="record-status"]')!.click())
    expect(text()).toContain("Not on Day 2: a public holiday")
    await click("Show anyway")
    expect(savedDays()).toMatchObject([{ days: [{ day: 2, slot: 0 }], patch: { shown: true } }])
  })

  it("asks before deleting: every day, or from this day on, and on its first day only the whole of it", async () => {
    openOn("Video~2~0")
    const ask = async () => {
      await click("More for this repeat")
      await click("Delete", document.body.querySelector('[data-slot="popover-content"]')!)
    }
    const confirm = () => act(async () => [...document.body.querySelectorAll<HTMLButtonElement>("button")].filter((each) => each.textContent === "Delete").at(-1)!.click())
    await ask()
    await act(async () => void document.body.querySelector('[role="combobox"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await settle()
    await act(async () => void [...document.body.querySelectorAll('[role="option"]')].at(-1)!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await settle()
    await confirm()
    expect(vi.mocked(deleteRepeat).mock.calls).toEqual([["Video", 2]])
    stopPanel()
    startPanel()
    openOn("Video~1~0")
    await ask()
    // Its first day, so there is no "from this day on" to offer.
    expect(document.body.querySelector('[role="combobox"]')).toBeNull()
    await confirm()
    expect(vi.mocked(deleteRepeat).mock.calls).toEqual([["Video", null]])
  })
})

describe("the other tabs (parts 26 and 30)", () => {
  it("is a row on each day of the List, never ticked in Mass select", async () => {
    openPanel([LUNCH], withRepeats([VIDEO], { search: { view: "list" } }))
    await settle()
    expect(text()!.split("Video").length - 1).toBe(3)
    await click("Mass select")
    expect(button("Select Video")).toBeUndefined()
  })

  it("is one bar over the days it runs on the Calendar, each day of it opening that day's", async () => {
    // Day 1 is a Monday, so the three days are in one week.
    const now = openPanel([LUNCH], withRepeats([VIDEO], { search: { view: "calendar" }, trip: { startDate: "2027-02-01" } }))
    await settle()
    expect(text()!.split("Video").length - 1).toBe(1)
    const days = [...document.body.querySelectorAll<HTMLElement>('button[aria-label^="Video, Day"]')]
    expect(days).toHaveLength(3)
    await act(async () => days[1].click())
    expect(now.opened).toEqual(["Video~2~0"])
  })
})

describe("once wherever something counts once", () => {
  it("is in Trip settings with its days and time, one on no day too, and opens on its nearest day (part 22)", async () => {
    const now = openPanel([], withRepeats([VIDEO, repeat("Gym", { from: 50 })]), <TripMenu />)
    await click("Trip settings")
    await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Repeats"))!.click())
    await settle()
    expect(text()).toContain("VideoEvery day · 1:00 PM")
    expect(text()).toContain("GymEvery day, from Day 50 · 1:00 PM")
    await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Gym"))!.click())
    expect(now.opened).toEqual(["Gym"])
  })

  it("has no Repeats line on a trip with none", async () => {
    openPanel([LUNCH], {}, <TripMenu />)
    await click("Trip settings")
    expect(text()).not.toContain("Repeats")
  })

  it("is one line under its type in Budget (part 28)", async () => {
    openPanel([card("Museum", 1, { costCents: 2000 })], withRepeats([repeat("Video", {}, { costCents: 1000, days: [repeatDay(3, { skip: "hand" })] })], { trip: { currency: "CAD" } }), <BudgetMoney />)
    await act(async () => button("By type")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    await settle()
    expect(text()).toMatch(/Video, \D*10 × 2 days = \D*20/)
  })

  it("comes up once in Rate the trip, last, and its stars are the whole repeat's (part 31)", async () => {
    openPanel([card("Museum", 1)], withRepeats([VIDEO], { trip: { startDate: addDays(today, -5) } }), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
    await settle()
    expect(text()).toContain("1 of 2")
    await click("Skip")
    expect(text()).toContain("Video")
    expect(text()).toContain("2 of 2")
    await click("4 of 5")
    expect(saved()).toEqual([{ repeatId: "Video", fromDay: null, patch: { rating: 4 } }])
  })

  it("is one row in the Bin, and Put back returns it", async () => {
    vi.mocked(loadBin).mockResolvedValue({
      activities: [], notes: [], repeats: [{ id: "Gym", title: "Gym", typeId: null, deletedAt: new Date().toISOString() }],
    })
    const onPutBack = vi.fn()
    const now = openPanel([], withRepeats([]), <BinDropdown open onClose={() => {}} onPutBack={onPutBack} />)
    await settle()
    expect(text()).toContain("Repeat · deleted today")
    await click("Put back")
    expect(putRepeatBack).toHaveBeenCalledWith("Gym")
    expect(now.opened).toEqual(["Gym"])
    // It has no one day for the Board to go to.
    expect(onPutBack).not.toHaveBeenCalled()
  })
})

describe("the phone calendar and Duplicate (parts 25 and 34)", () => {
  it("counts a repeat once, and the count changes as Repeats is unticked", async () => {
    openPanel([LUNCH], withRepeats([VIDEO], { trip: { startDate: "2027-02-01", repeatsOnPhone: true } }), <CalendarLinkDropdown open onClose={() => {}} />)
    await settle()
    // Still saving: the count follows the tick, not the save.
    vi.mocked(saveTrip).mockReturnValueOnce(new Promise(() => {}))
    expect(getCalendarLink).toHaveBeenCalled()
    expect(text()).toContain("2 activities will show in your calendar.")
    await act(async () => document.body.querySelector<HTMLElement>("#trip-calendar-repeats")!.click())
    expect(text()).toContain("1 activity will show in your calendar.")
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "trip-1", repeatsOnPhone: false })
  })

  it("asks to bring the repeats, ticked, and only on a trip that has some", async () => {
    const trip = (hasRepeats: boolean) => ({ id: "trip-1", name: "Kyoto", hasRepeats }) as never
    openPanel([], {}, <DuplicateTrip trip={trip(false)} onClose={() => {}} />)
    expect(text()).not.toContain("Bring its repeats")
    stopPanel()
    startPanel()
    openPanel([], {}, <DuplicateTrip trip={trip(true)} onClose={() => {}} />)
    await click("Duplicate")
    await act(async () => document.body.querySelector<HTMLElement>("#copy-trip-repeats")!.click())
    await click("Duplicate")
    expect(vi.mocked(copyTripAs).mock.calls.map((call) => call[2])).toEqual([true, false])
  })
})
