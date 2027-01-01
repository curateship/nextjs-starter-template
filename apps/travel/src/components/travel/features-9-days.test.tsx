// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { button, card, click, column, openPanel, panel, screenIs, settle, startPanel, stopPanel, type, types } from "@/components/travel/panel-test-support"
import { addTripDays, copyTripDays, moveTripDays, removeTripDays } from "@/lib/api/travel/days"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 9, stage 9: whole days on the Board and the List. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDays: vi.fn(async () => undefined),
  copyTripDays: vi.fn(async () => undefined),
  moveTripDays: vi.fn(async () => undefined),
  removeTripDays: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({}))
vi.mock("@/lib/api/travel/repeats", () => ({}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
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
const field = (within: ParentNode = document.body) => within.querySelector<HTMLInputElement>('input[aria-label="How many days to add"]')!
const enter = (input: HTMLElement) => act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
/** A day's box in Copy day to's list. */
const tickRow = (day: string) =>
  act(async () => [...document.body.querySelectorAll("label")].find((each) => each.textContent === day)!.querySelector<HTMLElement>('[role="checkbox"]')!.click())
const dayBox = (day: number) => panel().querySelector<HTMLElement>(`[role="checkbox"][aria-label="Select Day ${day}"]`)
/** Ticks whole days under Select, on the Board or the List. */
async function tickDays(...days: number[]) {
  await click("Select")
  for (const day of days) await act(async () => dayBox(day)!.click())
}
const menuRows = () => [...document.body.querySelectorAll('[data-slot="popover-content"] button, [role="menu"] [role="menuitem"]')].map((each) => each.textContent?.trim())
/** Picks a row of the open menu by its words. */
const row = (name: string) =>
  act(async () =>
    [...document.body.querySelectorAll<HTMLElement>('[data-slot="popover-content"] button, [role="menu"] [role="menuitem"]')].find((each) => each.textContent?.trim() === name)!.click()
  )

describe("Copy day to, with tick boxes (part 148)", () => {
  it("copies to every day ticked in one save, and says to tick one first", async () => {
    openPanel([card("Tea", 1)], { trip: { days: 6 } })
    await click("More for Day 1")
    await click("Move or copy")
    await click("Copy day to")
    await click("Copy")
    expect(said()).toBe("Tick the days to copy to first.")
    for (const day of ["Day 5", "Day 2", "Day 6", "Day 3"]) await tickRow(day)
    await click("Copy to 4 days")
    await settle()
    expect(vi.mocked(copyTripDays).mock.calls).toEqual([["trip-1", [2, 3, 5, 6].map((to) => ({ from: 1, to }))]])
  })
})

describe("days ticked under Select (part 149)", () => {
  it("has a box on every day, not on Ideas, and ticks none of its cards", async () => {
    openPanel([card("Tea", 1), card("Someday", null)])
    expect(dayBox(1)).toBeNull()
    await tickDays(1)
    expect(panel().querySelectorAll('[aria-label^="Select Day "]')).toHaveLength(3)
    expect(column("ideas").querySelector('[aria-label^="Select Day "]')).toBeNull()
    expect(panel().querySelector('[aria-label="Select Tea"]')!.getAttribute("aria-checked")).toBe("false")
    await click("1 selected")
    // Only what is for days, as no card is ticked.
    expect(menuRows()).toEqual(expect.arrayContaining(["Move day to", "Copy day to", "Remove day"]))
    expect(menuRows()).not.toContain("Delete")
  })

  it("moves them after the day picked, in order", async () => {
    openPanel([card("Tea", 2)], { trip: { days: 6 } })
    await tickDays(3, 2)
    await click("2 selected")
    await row("Move days to")
    // Not after Day 1, where they are, and not after themselves.
    expect(menuRows().filter((each) => /^(At|After)/.test(each ?? ""))).toEqual(["At the start", "After Day 4", "After Day 5", "After Day 6"])
    await row("After Day 5")
    await settle()
    expect(vi.mocked(moveTripDays).mock.calls).toEqual([["trip-1", [2, 3], 5]])
    // The ticks were by number, so they go.
    expect(dayBox(2)!.getAttribute("aria-checked")).toBe("false")
  })

  it("copies them to as many days in a row", async () => {
    openPanel([card("Tea", 1)], { trip: { days: 6 }, search: { view: "list" } })
    await tickDays(1, 3)
    await click("2 selected")
    await row("Copy days to")
    await row("Day 4 to Day 5")
    await settle()
    expect(vi.mocked(copyTripDays).mock.calls).toEqual([["trip-1", [{ from: 1, to: 4 }, { from: 3, to: 5 }]]])
  })

  it("asks once where their cards go, and not at all when they are empty", async () => {
    openPanel([card("Tea", 1), card("Lunch", 2)], { trip: { days: 6 } })
    await tickDays(1, 2)
    await click("2 selected")
    await row("Remove days")
    const asked = document.body.querySelector('[role="dialog"], [role="alertdialog"]')!
    expect(asked.textContent).toContain("Remove 2 days?")
    expect(asked.textContent).toContain("They have 2 activities.")
    expect(removeTripDays).not.toHaveBeenCalled()
    await act(async () => [...asked.querySelectorAll("button")].find((each) => /Ideas/.test(each.textContent ?? ""))!.click())
    await settle()
    expect(vi.mocked(removeTripDays).mock.calls).toEqual([["trip-1", [1, 2], "ideas"]])
    await act(async () => dayBox(5)!.click())
    await click("1 selected")
    await row("Remove day")
    await settle()
    expect(removeTripDays).toHaveBeenLastCalledWith("trip-1", [5], "ideas")
  })

  it("says why when every day is ticked", async () => {
    openPanel([])
    await tickDays(1, 2, 3)
    await click("3 selected")
    await row("Remove days")
    expect(said()).toBe("A trip needs at least one day.")
    await row("Copy days to")
    expect(said()).toBe("Those days have no activities to copy.")
    await row("Move days to")
    expect(said()).toBe("Every day is ticked, so there is nowhere to move them.")
  })
})

describe("several days at once (part 150)", () => {
  it("adds as many as the number says from a day's ⋮, one at first", async () => {
    openPanel([])
    await click("More for Day 2")
    const menu = document.body.querySelector('[data-slot="popover-content"]')!
    expect(field(menu).value).toBe("1")
    expect(button("Add a day after")).toBeDefined()
    await type(field(menu), "3")
    await click("Add 3 days after")
    await settle()
    expect(vi.mocked(addTripDays).mock.calls).toEqual([["trip-1", 2, 3]])
  })

  it("has the number under the last +, where Enter adds them, and says how many still fit", async () => {
    openPanel([], { trip: { days: 3 } })
    await type(field(), "400")
    await enter(field())
    expect(said()).toBe("Only 362 more days fit. A trip can have at most 365 days.")
    await type(field(), "0")
    await enter(field())
    expect(said()).toBe("Type how many days to add, 1 or more.")
    expect(addTripDays).not.toHaveBeenCalled()
    await type(field(), "7")
    await enter(field())
    await settle()
    expect(vi.mocked(addTripDays).mock.calls).toEqual([["trip-1", 3, 7]])
  })
})
