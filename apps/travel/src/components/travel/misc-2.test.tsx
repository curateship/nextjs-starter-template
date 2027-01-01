// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityDetails } from "@/components/travel/activity-details"
import { button, card, cardRow, click, column, openPanel, panel, repeat, startPanel, stopPanel } from "@/components/travel/panel-test-support"
import { TripItinerary, type ItineraryDay } from "@/components/travel/trip-itinerary"
import { addDays, todayIn } from "@/lib/travel/dates"

/** Task "Misc 2" (Tyler, 28 Dec 2026). How things look is checked in a browser. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({}))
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
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => false }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: async () => {} }),
}))

beforeEach(startPanel)
afterEach(stopPanel)

describe("the Itinerary, a week at a time", () => {
  const onOpen = vi.fn()
  const show = (count: number, startDate: string | null, plans: Record<number, Partial<ItineraryDay>> = {}, today: number | null = null) =>
    openPanel(
      [],
      {},
      <TripItinerary
        days={Array.from({ length: count }, (_, index) => ({ day: index + 1, note: "", cards: [], ...plans[index + 1] }))}
        startDate={startDate}
        today={today}
        onOpen={onOpen}
      />
    )
  const tiles = () => [...panel().querySelectorAll<HTMLElement>("[aria-pressed]")]
  const picked = () => tiles().find((tile) => tile.getAttribute("aria-pressed") === "true")!.getAttribute("aria-label")
  const words = () => panel().textContent

  it("starts each week on a Monday, with room before a trip that starts later in it", async () => {
    // A Thursday.
    show(9, "2099-01-01")
    expect(words()).toContain("Week 1 of 2")
    expect(tiles().map((tile) => tile.textContent)).toEqual(["TThu1", "FFri2", "SSat3", "SSun4"])
    expect(tiles()[0].style.gridColumnStart).toBe("4")
    await click("Next week")
    expect(words()).toContain("Week 2 of 2")
    expect(tiles().map((tile) => tile.textContent)).toEqual(["MMon5", "TTue6", "WWed7", "TThu8", "FFri9"])
    expect(tiles()[0].style.gridColumnStart).toBe("1")
  })

  it("keeps the weekday from week to week, never past the trip, and stops at both ends", async () => {
    show(9, "2099-01-01")
    expect(button("Previous week")!.className).toContain("invisible")
    await click("Sun 4 Jan, Day 4, nothing planned")
    await click("Next week")
    expect(picked()).toBe("Fri 9 Jan, Day 9, nothing planned")
    expect(button("Next week")!.className).toContain("invisible")
    await click("Mon 5 Jan, Day 5, nothing planned")
    await click("Previous week")
    expect(picked()).toBe("Thu 1 Jan, Day 1, nothing planned")
  })

  it("shows the picked day's description and activities, and opens them", async () => {
    const tea = card("Tea", 2, { startTime: "09:00" })
    show(3, "2099-01-05", { 2: { note: "Asakusa", cards: [tea, card("Walk", 2, { dayPart: "evening" })] } })
    expect(words()).toContain("Nothing planned")
    await click("Tue 6 Jan, Day 2, 2 activities")
    expect(words()).toMatch(/Tue 6 JanDay 2AsakusaTea9:00 AMWalkEvening/)
    await click("Tea9:00 AM")
    expect(onOpen).toHaveBeenLastCalledWith({ open: "Tea" })
    await click("Open day plan")
    expect(onOpen).toHaveBeenLastCalledWith({ day: 2, view: "board", open: "Tea" })
    expect(tiles().map((tile) => tile.querySelector("[data-has-plans]") !== null)).toEqual([false, true, false])
  })

  it("counts days with no dates, and has no arrows for one week", () => {
    show(8, null)
    expect(tiles().map((tile) => tile.getAttribute("aria-label"))[6]).toBe("Day 7, nothing planned")
    expect(words()).toContain("Week 1 of 2")
    stopPanel()
    startPanel()
    show(7, null)
    expect(words()).not.toContain("Week")
    expect(button("Next week")).toBeUndefined()
  })

  it("reads today as on the Board, and any other day by its date", async () => {
    show(3, "2099-01-05", {}, 2)
    const heading = () => panel().querySelector("h3")!.textContent
    expect(heading()).toBe("Day 2Today")
    await click("Wed 7 Jan, Day 3, nothing planned")
    expect(heading()).toBe("Wed 7 JanDay 3")
  })

  it("goes to the last day when the trip gets shorter than the day picked", async () => {
    function Shorter() {
      const [count, setCount] = React.useState(20)
      return (
        <>
          <button onClick={() => setCount(5)}>Shorten</button>
          <TripItinerary days={Array.from({ length: count }, (_, index) => ({ day: index + 1, note: "", cards: [] }))} startDate="2099-01-05" today={20} onOpen={onOpen} />
        </>
      )
    }
    openPanel([], {}, <Shorter />)
    expect(picked()).toContain("Day 20, today")
    await click("Shorten")
    expect(picked()).toContain("Day 5, nothing planned")
  })
})

it("an open card's Day line has the Today chip in place of today's date, and the date on any other day", () => {
  const trip = { startDate: addDays(todayIn(null), -1) }
  const day = () => [...panel().querySelectorAll("button")].find((each) => each.textContent?.startsWith("Day"))!.textContent
  openPanel([], { trip }, <ActivityDetails activity={card("Tea", 2)} done={false} onDone={() => {}} />)
  expect(day()).toBe("DayDay 2Today")
  stopPanel()
  startPanel()
  openPanel([], { trip }, <ActivityDetails activity={card("Tea", 1)} done={false} onDone={() => {}} />)
  expect(day()).toMatch(/^DayDay 1 · \w{3} \d+ \w{3}$/)
})

it("days still to come are white on the Board, and days gone by and Ideas are not", () => {
  const white = (day: number | "ideas") => column(day).className.includes("not-dark:[--column:var(--card)]")
  openPanel([card("Tea", null)], { trip: { startDate: addDays(todayIn(null), -1) } })
  expect([1, 2, 3].map(white)).toEqual([false, true, true])
  expect(white("ideas")).toBe(false)
  stopPanel()
  startPanel()
  openPanel([card("Tea", 1)])
  expect([1, 2, 3].map(white)).toEqual([true, true, true])
})

it("pointing at a card opens no box and has no colour of its own, and a day's edges are unseen until pulled", async () => {
  openPanel([card("Tea", 1, { startTime: "09:00", durationMinutes: 60 }), card("Bath", 1, { startTime: "09:00", durationMinutes: 60 })])
  const tea = cardRow("Tea")
  expect(tea.className).not.toContain("hover:bg")
  await act(async () => {
    tea.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 700))
  })
  expect(document.body.querySelector("[role=tooltip]")).toBeNull()
  const edges = [...column(1).querySelectorAll("[data-day-edge]")]
  expect(edges).toHaveLength(2)
  for (const edge of edges) expect(edge.className.split(" ").filter((each) => each.includes("opacity"))).toEqual(["opacity-0"])
})

it("a one-line card of an hour has its words in the middle, and a longer one has them on top", async () => {
  openPanel([card("Hour", 1, { startTime: "09:00", durationMinutes: 60 }), card("Long", 1, { startTime: "11:00", durationMinutes: 180 })])
  await click("Compact cards")
  expect(cardRow("Hour").className).toContain("justify-center")
  expect(button("Mark Hour done")!.className).toContain("my-auto")
  expect(cardRow("Long").className).not.toContain("justify-center")
  expect(button("Mark Long done")!.className).not.toContain("my-auto")
})

it("no right-click menu has Open, which a click does", async () => {
  openPanel([card("Tea", 1)], { page: { repeats: [repeat("Work")] } as never })
  const menuOf = async (id: string) => {
    await act(async () => void cardRow(id).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 9, clientY: 9 })))
    return [...document.body.querySelectorAll("[role=menuitem]")].map((each) => each.textContent)
  }
  expect((await menuOf("Tea")).slice(0, 2)).toEqual(["Mass select", "Mark done"])
  const work = panel().querySelector<HTMLElement>("li[data-repeat]")!.dataset.activityId!
  expect((await menuOf(work)).slice(0, 2)).not.toContain("Open")
})
