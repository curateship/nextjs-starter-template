// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DraftPlanDialog } from "@/components/travel/draft-plan-dialog"
import { button, card, click, openPanel, repeat, screenIs, settle, startPanel, stopPanel, timeRow, type, types, type PanelOptions } from "@/components/travel/panel-test-support"
import { createPlan, draftPlan, fillDay, fillGaps, suggestAtTime } from "@/lib/api/travel/trip-draft"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 9, stage 10: what AI plans, and how much of it. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({ saveTrip: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/repeats", () => ({}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({
  createIdeas: vi.fn(),
  createPlan: vi.fn(async () => ({ created: ["made"], placed: 0, repeated: 0, looked: false })),
  draftPlan: vi.fn(async (_trip: string, days: number[]) => ({ items: days.map((day) => ({ day, title: `Stop ${day}`, typeId: null, startTime: "09:00", durationMinutes: 60 })), days })),
  fillDay: vi.fn(async (_trip: string, day: number) => ({ items: [{ day, title: "Lunch", typeId: null, startTime: "24:30", durationMinutes: 60 }], days: [day] })),
  fillGaps: vi.fn(async (_trip: string, days: number[]) => ({ items: [{ day: days[0], title: "Lunch", typeId: null, startTime: "12:00", durationMinutes: 60 }], days })),
  suggestAtTime: vi.fn(async (_trip: string, day: number, startTime: string) => ({
    items: ["Blue Bottle", "Weekenders", "Kurasu"].map((title) => ({ day, title, typeId: null, startTime, durationMinutes: 45, reason: `${title} is close by.` })),
  })),
  suggestIdeas: vi.fn(),
}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadSavedPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({ getActivityTypes: vi.fn(async () => types) }))
vi.mock("@/lib/api/saved-views", () => ({ saveView: vi.fn(), updateView: vi.fn(), deleteView: vi.fn() }))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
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

const said = () => vi.mocked(showErrorToast).mock.calls.at(-1)?.[0]
const words = () => document.body.querySelector('[role="dialog"]')?.textContent ?? ""
const ticked = () =>
  [...document.body.querySelectorAll('[role="dialog"] label')]
    .filter((each) => /^Day \d+/.test(each.textContent ?? "") && each.querySelector('[role="checkbox"][aria-checked="true"]'))
    .map((each) => each.textContent)
const tickDay = (day: string) =>
  act(async () => [...document.body.querySelectorAll('[role="dialog"] label')].find((each) => each.textContent === day)!.querySelector<HTMLElement>('[role="checkbox"]')!.click())

type Window = { gaps?: boolean; day?: number; today?: number }
function plan(cards: Parameters<typeof openPanel>[0], { gaps, day, today }: Window, options: PanelOptions = {}) {
  const onClose = vi.fn()
  openPanel(cards, options, <DraftPlanDialog open tripId="trip-1" startDate={null} today={today ?? null} types={types} gaps={gaps} day={day ?? null} onClose={onClose} onMade={async () => {}} />)
  return onClose
}

describe("Pick which days get filled (part 155)", () => {
  it("lists the empty days with the next 14 ticked, and asks for the ones left ticked", async () => {
    plan([card("Tea", 3)], { today: 5 }, { trip: { days: 30 } })
    await settle()
    expect(draftPlan).not.toHaveBeenCalled()
    expect(ticked()).toHaveLength(14)
    expect(ticked()[0]).toMatch(/^Day 5/)
    expect(ticked().at(-1)).toBe("Day 18")
    // One more is one too many, said on the click.
    await tickDay("Day 19")
    await click("Draft 15 days")
    expect(said()).toBe("AI plans at most 14 days at a time. Untick 1 to go on.")
    await tickDay("Day 18")
    await tickDay("Day 19")
    await tickDay("Day 7")
    await click("Draft 12 days")
    expect(vi.mocked(draftPlan).mock.calls).toEqual([["trip-1", [5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]]])
    // The list folds to a line once there is a plan to read.
    expect(ticked().filter((each) => each === "Day 19")).toEqual([])
    expect(words()).toContain("12 of 29 ticked")
    expect(words()).toContain("Create 12 activities")
  })

  it("says to tick one with none ticked", async () => {
    plan([], {}, { trip: { days: 2 } })
    await tickDay("Day 1")
    await tickDay("Day 2")
    await click("Draft days")
    expect(said()).toBe("Tick the days to plan first.")
    expect(draftPlan).not.toHaveBeenCalled()
  })

  it("keeps a day with only repeats in Draft a plan, and a full one out of Fill every gap", async () => {
    const page = { repeats: [repeat("Gym")] }
    const cards = [card("Tea", 1, { startTime: "09:00", durationMinutes: 60 }), card("Tour", 2, { startTime: "08:00", durationMinutes: 720 })]
    plan(cards, { gaps: true }, { page })
    await settle()
    expect(ticked()).toEqual(["Day 1"])
    expect(words()).toContain("Day 2 has no free time left.")
    await click("Fill 1 day")
    expect(fillGaps).toHaveBeenCalledWith("trip-1", [1], null)
    stopPanel()
    startPanel()
    plan(cards, {}, { page })
    await settle()
    expect(ticked()).toEqual(["Day 3"])
  })

  it("says so with no day to plan, and asks nothing", async () => {
    plan([card("Tea", 1)], {}, { trip: { days: 1 } })
    await settle()
    expect(words()).toContain(TRAVEL_ERRORS.draftNoEmptyDays)
    expect(button("Draft days")).toBeUndefined()
  })
})

describe("Choose how many to add (part 154)", () => {
  it("lets AI decide until a number is picked, and says when fewer fit", async () => {
    plan([card("Tea", 1)], { day: 1 }, { trip: { days: 1, hours: { from: "18:00", to: "02:00" } } as never })
    await settle()
    const box = document.body.querySelector<HTMLElement>('[role="dialog"] [role="combobox"]')!
    expect(box.textContent).toBe("Let AI decide")
    await act(async () => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    const options = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
    expect(options.map((each) => each.textContent)).toEqual(["Let AI decide", "1", "2", "3", "4"])
    await act(async () => void options[3].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await click("Fill Day 1")
    expect(fillDay).toHaveBeenCalledWith("trip-1", 1, 3)
    expect(words()).toContain("Only 1 of the 3 you asked for fit the free time.")
    // Half past midnight shows as the browser's own time box can, and is added at the foot of the day.
    expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Start time of Lunch"]')!.value).toBe("00:30")
    await click("Create 1 activity")
    expect(vi.mocked(createPlan).mock.calls[0][1]).toEqual([{ day: 1, title: "Lunch", typeId: null, startTime: "24:30", durationMinutes: 60, savedPlaceId: null }])
  })
})

describe("Suggest something for a time (parts 152 and 153)", () => {
  const field = () => document.body.querySelector<HTMLInputElement>('[role="dialog"] input')!
  async function suggestAt(day: number, time: string) {
    await act(async () => void timeRow(day, time).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 9, clientY: 9 })))
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === "Suggest something")!.click())
    await settle()
  }

  it("asks for what is typed at the time clicked, and adds the one picked", async () => {
    const now = openPanel([])
    await suggestAt(2, "2:00 PM")
    expect(words()).toContain("Day 2, from 2:00 PM.")
    expect(suggestAtTime).not.toHaveBeenCalled()
    await type(field(), " coffee ")
    await act(async () => void field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await settle()
    expect(suggestAtTime).toHaveBeenCalledWith("trip-1", 2, "14:00", "coffee")
    expect(document.body.querySelectorAll('[role="dialog"] li')).toHaveLength(3)
    expect(words()).toContain("Weekenders is close by.")
    // Ask again keeps the words.
    await click("Ask again")
    expect(vi.mocked(suggestAtTime).mock.calls[1][3]).toBe("coffee")
    await click("Add Weekenders")
    await settle()
    expect(vi.mocked(createPlan).mock.calls).toEqual([["trip-1", [{ day: 2, title: "Weekenders", typeId: null, startTime: "14:00", durationMinutes: 45 }]]])
    expect(now.opened).toEqual(["made"])
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it("works with nothing typed, says why it can't, and says when the place is on the trip", async () => {
    vi.mocked(suggestAtTime).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.aiOff))
    openPanel([])
    await suggestAt(1, "9:00 AM")
    await click("Suggest")
    expect(vi.mocked(suggestAtTime).mock.calls[0]).toEqual(["trip-1", 1, "09:00", ""])
    expect(words()).toContain(TRAVEL_ERRORS.aiOff)
    expect(button("Try again")).toBeUndefined()
    await click("Cancel")
    await suggestAt(1, "9:00 AM")
    await click("Suggest")
    vi.mocked(createPlan).mockResolvedValueOnce({ created: [], placed: 0, repeated: 1, looked: true } as never)
    await click("Add Kurasu")
    expect(said()).toBe("Kurasu is already on the trip.")
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
