// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  button, card, cardRow, click, column, drag, lines, middle, openPanel, pointerY, reload, screenIs, scrollTo, settle, startPanel, stopPanel, timeRow, choices,
} from "@/components/travel/panel-test-support"
import { placeActivity, saveActivity } from "@/lib/api/travel/trips"
import { addDays, todayIn } from "@/lib/travel/dates"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"

/** Travel features 9, stage 1: the half-hour times on the Board. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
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
const VIDEO = card("Video", 1, { startTime: "13:00", durationMinutes: 120 })
const NINE_TO_ELEVEN = { hours: { ...DEFAULT_TRIP_HOURS, from: "09:00", to: "11:00" } }
const pointer = (target: EventTarget, name: string, x: number) =>
  act(async () => {
    const event = new MouseEvent(`pointer${name}`, { bubbles: true, button: 0, clientX: x, clientY: 5 })
    target.dispatchEvent(Object.assign(event, { pointerType: "mouse" }))
  })

describe("the times on the Board (part 1)", () => {
  it("lists a day's free half hours around its cards, and all 24 on an empty day", () => {
    openPanel([LUNCH, VIDEO])
    expect(lines(1)).toEqual([
      "8:00 AM", "8:30 AM", "9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "Lunch", "Video",
      "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM", "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
    ])
    expect([lines(2).length, lines(2)[0], lines(2).at(-1)]).toEqual([24, "8:00 AM", "7:30 PM"])
    expect(column(2).textContent).not.toContain("Nothing planned")
    expect(lines("ideas")).toEqual([])
  })

  it("keeps a time taken when a filter hides the card that takes it", async () => {
    openPanel([LUNCH, VIDEO], { search: { q: "Video" } })
    await settle()
    expect(lines(1)).not.toContain("12:00 PM")
    expect(lines(1)).toContain("Video")
    expect(column(1).textContent).toContain("1 hidden by the filter")
  })

  it("hides them from the ⋮, on the Board and the List, and remembers it for that trip", async () => {
    // No dates and nothing in the bin, which left the ⋮ with nothing in it before.
    openPanel([LUNCH, card("Tea", 1, { startTime: "14:30" })])
    expect(column(1).textContent).not.toContain("free")
    await click("More for this trip")
    await click("Hide times")
    expect(lines(1)).toEqual(["Lunch", "Tea"])
    expect(column(1).textContent).toContain("1h 30m free")
    expect(column(2).textContent).toContain("Nothing planned")
    reload()
    openPanel([LUNCH])
    expect(lines(1)).toEqual(["Lunch"])
    await click("More for this trip")
    await click("Show times")
    expect(lines(2)).toHaveLength(24)
    reload()
    // Not on a tab that lists no days.
    openPanel([LUNCH], { search: { view: "calendar" } })
    if (button("More for this trip")) await click("More for this trip")
    expect(button("Hide times")).toBeUndefined()
  })

  it("draws a card as tall as the times it takes, with one at the same time beside it", async () => {
    openPanel([card("Work", 1, { startTime: "12:00", durationMinutes: 240 }), card("Call", 1, { startTime: "13:00", durationMinutes: 60 }), { ...VIDEO, day: 2 }])
    const grid = (id: string) => document.querySelector<HTMLElement>(`li[data-activity-id="${id}"]`)!.parentElement!.style
    const place = (id: string) => document.querySelector<HTMLElement>(`li[data-activity-id="${id}"]`)!.style
    expect([grid("Work").gridTemplateColumns, grid("Video").gridTemplateColumns]).toEqual(["repeat(2, minmax(0, 1fr))", "repeat(1, minmax(0, 1fr))"])
    expect([place("Work").gridRow, place("Call").gridRow, place("Call").gridColumn]).toEqual(["1 / 4", "2 / 3", "2"])
    expect(column(1).textContent).not.toMatch(/Overlaps|Move to|End at/)
    expect(lines(1)).toEqual(expect.arrayContaining(["11:30 AM", "Work", "Call", "4:00 PM"]))
    // With the times hidden there is nothing to be as tall as.
    await click("More for this trip")
    await click("Hide times")
    expect(document.querySelector<HTMLElement>('li[data-activity-id="Work"]')!.style.gridRow).toBe("")
    expect(column(1).textContent).toContain("Overlaps by 3h")
  })

  describe("a card's edges", () => {
    const edge = (id: string, name: "start" | "end") => document.querySelector(`li[data-activity-id="${id}"] [data-card-edge="${name}"]`)
    const pull = async (id: string, name: "start" | "end", by: number, during?: () => void) => {
      await pointerY(edge(id, name)!, "down", 500)
      await pointerY(window, "move", 500 + by * 30)
      during?.()
      await pointerY(window, "up", 500 + by * 30)
      await settle()
    }

    it("fill more or less time as they are pulled, and save it once let go", async () => {
      openPanel([LUNCH])
      await pull("Lunch", "end", 4, () => {
        expect(lines(1)).toEqual(expect.arrayContaining(["11:30 AM", "Lunch", "3:00 PM"]))
        expect(lines(1)).not.toContain("2:30 PM")
        expect(column(1).textContent).toContain("Until 3:00 PM")
        expect(saveActivity).not.toHaveBeenCalled()
      })
      await pull("Lunch", "start", -2, () => expect(column(1).textContent).toContain("From 11:00 AM"))
      await pull("Lunch", "end", 0.3)
      expect(vi.mocked(saveActivity).mock.calls.map(([sent]) => sent)).toEqual([
        { activityId: "Lunch", durationMinutes: 180 },
        { activityId: "Lunch", startTime: "11:00", durationMinutes: 120 },
      ])
    })

    it("open the card when they are clicked, and not when they were pulled", async () => {
      const now = openPanel([LUNCH])
      const clickAt = (clientY: number) => act(async () => void edge("Lunch", "start")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientY })))
      await pull("Lunch", "start", 0)
      await clickAt(500)
      expect(now.opened).toEqual(["Lunch"])
      await pull("Lunch", "start", -2)
      await clickAt(440)
      expect(now.opened).toEqual(["Lunch"])
    })

    it("are not there on a locked card's top, with the times hidden, or with no signal", async () => {
      openPanel([{ ...LUNCH, locked: true }])
      expect([edge("Lunch", "start"), edge("Lunch", "end") !== null]).toEqual([null, true])
      await click("More for this trip")
      await click("Hide times")
      expect(edge("Lunch", "end")).toBeNull()
      reload()
      window.localStorage.clear()
      openPanel([LUNCH], { value: { readOnly: true } })
      expect(edge("Lunch", "end")).toBeNull()
    })
  })

  it("shows a card's photo in the room its time leaves, with Compact cards on", async () => {
    window.localStorage.setItem("travel-compact-cards", "on")
    const photo = { photoUrl: "https://photos.test/a.jpg" }
    openPanel([{ ...LUNCH, durationMinutes: 180, ...photo }, { ...VIDEO, day: 2, durationMinutes: 60, ...photo }, { ...card("Call", 3, { startTime: "12:00", durationMinutes: 180, ...photo }) }, card("Tea", 3, { startTime: "13:00" })])
    await settle()
    expect(["Lunch", "Video", "Call"].map((id) => document.querySelectorAll(`li[data-activity-id="${id}"] img`).length)).toEqual([1, 0, 1])
  })

  it("shows plain words with no signal, and still hides them", async () => {
    openPanel([LUNCH], { value: { readOnly: true } })
    expect(timeRow(1, "8:00 AM").tagName).toBe("P")
    await click("More for this trip")
    await click("Hide times")
    expect(lines(1)).toEqual(["Lunch"])
  })

  it("takes the Tab key once a day, and the arrows move through its times past the cards", async () => {
    openPanel([LUNCH])
    const stops = [...column(1).querySelectorAll<HTMLElement>("[data-time]")].filter((each) => each.tabIndex === 0)
    expect(stops.map((each) => each.textContent)).toEqual(["8:00 AM"])
    const key = (name: string) => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })))
    timeRow(1, "11:30 AM").focus()
    await key("ArrowDown")
    expect(document.activeElement?.textContent).toBe("1:00 PM")
    await key("ArrowUp")
    expect(document.activeElement?.textContent).toBe("11:30 AM")
  })
})

describe("the Board's own drags and clicks over the times (part 1)", () => {
  it("a drag that starts on a time moves the Board and adds nothing", async () => {
    openPanel([])
    const at = timeRow(1, "9:00 AM")
    const view = at.closest<HTMLElement>("[data-radix-scroll-area-viewport]")!
    await pointer(at, "down", 300)
    await pointer(window, "move", 200)
    await pointer(window, "up", 200)
    await act(async () => at.click())
    expect(view.scrollLeft).toBe(100)
    expect(choices()).toBeUndefined()
    await settle(60)
    // A click that moved nothing still adds.
    await pointer(at, "down", 200)
    await pointer(window, "up", 200)
    await act(async () => at.click())
    expect(choices()).toBeDefined()
  })

  it("a double-click on a time doesn't go to today", async () => {
    openPanel([], { trip: { startDate: addDays(todayIn(null), -1) } })
    scrollTo.mockClear()
    await act(async () => void timeRow(3, "9:00 AM").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("drops a card on the day and the time under the pointer, however tall the days beside it are", async () => {
    openPanel([card("Walk", 1), card("A", 3), card("B", 3)])
    vi.mocked(placeActivity).mockReturnValueOnce(new Promise(() => {}) as never)
    await drag(cardRow("Walk"), () => middle(timeRow(2, "2:00 PM")))
    expect(vi.mocked(placeActivity).mock.calls).toEqual([
      [{ activityId: "Walk", day: 2, order: ["Walk"], times: [{ activityId: "Walk", startTime: "14:00" }] }],
    ])
    expect(lines(2)[12]).toBe("Walk")
  })

  it("saves the order the rest of Travel reads, though cards with no time are drawn on top", async () => {
    openPanel([LUNCH, card("A", 1, { position: 0 }), card("B", 1, { position: 1 }), card("C", 2)], { trip: NINE_TO_ELEVEN })
    expect(lines(1)).toEqual(["A", "B", "9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM", "Lunch"])
    // Between A and B.
    await drag(cardRow("C"), () => ({ x: middle(cardRow("B")).x, y: middle(cardRow("B")).y - 5 }))
    expect(vi.mocked(placeActivity).mock.calls[0][0]).toMatchObject({ activityId: "C", day: 1, order: ["Lunch", "A", "C", "B"] })
  })

  it("moves a timed card to the time it is dropped on, on its own day too", async () => {
    openPanel([LUNCH, card("A", 1)])
    await drag(cardRow("Lunch"), () => middle(timeRow(1, "6:00 PM")))
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "Lunch", day: 1, order: ["Lunch", "A"], times: [{ activityId: "Lunch", startTime: "18:00" }] })
  })

  it("saves nothing for a timed card let go among the cards of its own day", async () => {
    openPanel([LUNCH, card("A", 1)])
    await drag(cardRow("Lunch"), () => middle(cardRow("A")))
    expect(placeActivity).not.toHaveBeenCalled()
  })
})

describe("a day's own menu and heading (parts 4 to 7)", () => {
  const dated = { trip: { startDate: "2099-01-19", days: 5, dayInfo: [{ note: "Temples" }] } as never }
  const menu = () => document.body.querySelector('[data-slot="popover-content"]')!
  const rows = () => [...menu().querySelectorAll("button")].map((each) => each.textContent!.trim())
  const escape = () => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })))

  it("opens each list of days in the menu's place, and goes back with the arrow or Escape", async () => {
    openPanel([LUNCH], dated)
    await click("More for Day 1")
    const main = ["Add a day after", "Mark the day done", "Fill this day", "Best order", "Times", "Move or copy", "Remove this day"]
    expect(rows()).toEqual(main)
    const lists = [...main.slice(0, -1), "Move day to", "Swap with", "Copy day to", "Remove this day"]
    await click("Move or copy")
    await click("Swap with")
    expect(rows()).toEqual(["Swap with", "Day 2 · Tue 20 Jan", "Day 3 · Wed 21 Jan", "Day 4 · Thu 22 Jan", "Day 5 · Fri 23 Jan"])
    expect(document.activeElement?.textContent).toBe("Swap with")
    await click("Swap with", menu())
    expect(rows()).toEqual(lists)
    expect(document.activeElement?.textContent).toBe("Swap with")
    await click("Move day to")
    await escape()
    expect(rows()).toEqual(lists)
    // On its first page Escape closes it, and it opens there again.
    await click("Copy day to")
    await act(async () => button("More for Day 1")!.click())
    await settle()
    await click("More for Day 1")
    expect(rows()).toEqual(main)
    await escape()
    await settle()
    expect(menu()).toBeNull()
  })

  it("has the description under the bar, outside the heading that drags the day", () => {
    openPanel([LUNCH], dated)
    const bar = column(1).querySelector('[role="meter"]')!
    const description = button("Day 1's description: Temples. Click to change it.", column(1))!
    expect(bar.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(column(1).querySelector('[aria-roledescription="movable day"]')!.contains(description)).toBe(false)
    // A day with none says nothing, and what is under its bar comes up to it.
    expect(column(2).querySelector("[aria-label*='description']")).toBeNull()
    expect([1, 2].map((day) => column(day).querySelector("[data-day-top]")!.nextElementSibling!.className)).toEqual(["grid mb-3", "grid mb-1"])
  })

  it("draws the open card raised and with a shadow, in the colour it has while shut, and the others without them", () => {
    openPanel([LUNCH, { ...VIDEO, startTime: "15:00" }], { value: { openActivityId: "Lunch" } })
    const [open, other] = [cardRow("Lunch"), cardRow("Video")]
    expect(open.className).toContain("shadow-lg")
    expect(open.className).not.toContain("border-foreground")
    // Its fill in light mode is the shut card's own (Tyler, 28 Dec 2026: "when selected, dont make gray go darker").
    const fill = (row: HTMLElement) => row.className.split(" ").filter((each) => each.startsWith("bg-"))
    expect(fill(open)).toEqual(fill(other))
    expect(open.parentElement!.className).toContain("-translate-y-0.5")
    expect(other.className).not.toContain("shadow-lg")
    // Right above another it stays where it is, so the room between them does too.
    reload()
    openPanel([LUNCH, VIDEO], { value: { openActivityId: "Lunch" } })
    expect(cardRow("Lunch").className).toContain("shadow-lg")
    expect(cardRow("Lunch").parentElement!.className).not.toContain("translate")
  })
})
