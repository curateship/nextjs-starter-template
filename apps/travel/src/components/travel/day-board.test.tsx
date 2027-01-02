// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { BoardActions } from "@/components/travel/board-actions"
import { DayBoard } from "@/components/travel/day-board"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { closedNewActivity, plainLayout } from "@/components/travel/board-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TripPage } from "@/lib/api/travel/trips"
import { addDays, todayIn } from "@/lib/travel/dates"

vi.mock("@/lib/api/travel/days", () => ({ addTripDays: vi.fn(), moveTripDay: vi.fn(), removeTripDays: vi.fn() }))
vi.mock("@/lib/api/travel/trips", () => ({ saveDayInfo: vi.fn() }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
/** What was scrolled, and where to. */
let scrolled: { element: Element; options: ScrollToOptions }[]
const scrollIntoView = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  scrolled = []
  Object.assign(Element.prototype, {
    scrollIntoView,
    scrollTo(this: Element, options: ScrollToOptions) {
      scrolled.push({ element: this, options })
    },
  })
  // jsdom lays nothing out: the board starts at 100, and day 3's column at 940.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const day = this.getAttribute("data-day-column")
    return new DOMRect(day === "day-3" ? 940 : 100, 0, 256, 224)
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  scrollIntoView.mockReset()
})

function draw(startDate: string | null, jump: BoardLayout["jump"] = null, days = 5, folded: string[] = []) {
  const page = {
    trip: { id: "trip-1", name: "Kyoto", days, startDate, timeZone: null, currency: "USD", dayInfo: [], travelMode: "walk" },
    activities: [],
    types: [],
    beenHere: [],
  } as unknown as TripPage
  const value: TripContextValue = {
    page,
    typesById: new Map(),
    refresh: async () => {},
    openActivity: () => {},
    openActivityId: undefined,
    readOnly: false,
    weather: { forecast: [], typical: [], holidays: [] },
    openTripNote: () => {},
    noteRequest: null,
  }
  const layout = plainLayout({ folded: new Set(folded), jump })
  act(() =>
    root.render(
      <TooltipProvider>
        <TripProvider value={value}>
          <DayBoard
            activities={[]}
            newActivity={closedNewActivity}
            actions={{} as BoardActions}
            compact={false}
            selecting={false}
            selected={new Set()}
            onToggleSelected={() => {}}
            layout={layout}
            showGaps
            onFillDay={() => {}}
            onDayAdded={() => {}}
          />
        </TripProvider>
      </TooltipProvider>
    )
  )
}

const board = () => host.querySelector("[data-radix-scroll-area-viewport]")

// Tyler, 18 Dec 2026: "The trip page is broken". The browser's scrollIntoView moved the whole page as well.
describe("going to a day moves the board and never the page", () => {
  it("opens on today's column while the trip is on", () => {
    draw(addDays(todayIn(null), -2))
    expect(scrolled).toEqual([{ element: board(), options: { left: 828, top: 0, behavior: "auto" } }])
    expect(scrollIntoView).not.toHaveBeenCalled()
  })

  it("goes to the day picked in Jump to a day", () => {
    draw(null)
    expect(scrolled).toEqual([])
    draw(null, { key: "day-3", at: 1 })
    expect(scrolled).toEqual([{ element: board(), options: { left: 828, top: 0, behavior: "smooth" } }])
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})

// Tyler, 27 Dec 2026: "if its today. replace the date with "Today" in green chip".
it.each([["open", []], ["folded", ["day-2", "day-3"]]])("today's heading has a green Today chip in place of its date, %s", (_, folded) => {
  const start = addDays(todayIn(null), -2)
  draw(start, null, 5, folded)
  const heading = (day: number) => host.querySelector(`[data-day-column="day-${day}"] h3`)!
  expect(heading(3).textContent).toBe("Day 3Today")
  // The shell's chip, in the green every live status has.
  expect(heading(3).querySelector('[data-slot="badge"]')!.getAttribute("data-tone")).toBe("live")
  expect(heading(2).textContent).toMatch(/^Day 2\s?· \w+ \d+ \w+$/)
  expect(heading(2).querySelector('[data-slot="badge"]')).toBeNull()
})

// Tyler, 19 Dec 2026: "Double clicking on empty area in middle panel jumps the panel to the start of the board".
describe("a double-click on the board", () => {
  const twice = (element: Element | null) =>
    act(() => void element!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))

  it("on empty space goes to the first column, Ideas", () => {
    draw(null)
    twice(host.querySelector('[data-day-column="day-4"]'))
    expect(scrolled).toEqual([{ element: board(), options: { left: -12, top: 0, behavior: "smooth" } }])
  })

  it("on a day's heading or a button does not", () => {
    draw(null)
    twice(host.querySelector('[data-day-column="day-4"] [aria-roledescription="movable day"]'))
    twice(host.querySelector('[data-day-column="day-4"] button'))
    expect(scrolled).toEqual([])
  })
})

// Tyler, 19 Dec 2026: "the board should not list all the days at once. It should list 7 at a time and infinite
// scroll and as scroll accross".
describe("the board lists seven days at a time", () => {
  let observers: { targets: Set<Element>; callback: (entries: unknown[]) => void }[]

  beforeEach(() => {
    observers = []
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        own
        constructor(callback: (entries: unknown[]) => void) {
          this.own = { targets: new Set<Element>(), callback }
          observers.push(this.own)
        }
        observe(target: Element) {
          this.own.targets.add(target)
        }
        disconnect() {
          this.own.targets.clear()
        }
      }
    )
  })

  /** What the browser says as an element comes near the screen, or leaves it. */
  function report(selector: string, isIntersecting: boolean, height = 224) {
    const target = host.querySelector(selector)!
    const entry = { target, isIntersecting, boundingClientRect: new DOMRect(0, 0, 256, height) }
    act(() => observers.filter((each) => each.targets.has(target)).forEach((each) => each.callback([entry])))
  }
  const listed = () => host.querySelectorAll('[data-day-column^="day-"]').length
  const column = (day: number) => host.querySelector<HTMLElement>(`[data-day-column="day-${day}"]`)
  const add = (day: number) => host.querySelector<HTMLElement>(`[aria-label="Add to Day ${day}"]`)

  it("lists seven more each time the end comes near, then the + after the last day", () => {
    draw(null, null, 16)
    expect(listed()).toBe(7)
    expect(host.querySelector('[aria-label="Add Day 17"]')).toBeNull()
    report("[data-more-days]", true)
    expect(listed()).toBe(14)
    report("[data-more-days]", true)
    expect(listed()).toBe(16)
    expect(host.querySelector("[data-more-days]")).toBeNull()
    expect(host.querySelector('[aria-label="Add Day 17"]')).not.toBeNull()
  })

  it("lists as far as today, and as far as a day jumped to, before going there", () => {
    draw(addDays(todayIn(null), -19), null, 60)
    expect(listed()).toBe(21)
    scrolled = []
    draw(addDays(todayIn(null), -19), { key: "day-40", at: 1 }, 60)
    expect(listed()).toBe(42)
    expect(scrolled).toHaveLength(1)
  })

  it("goes to today when a new start date makes it a day not listed yet, and still lists more after it", () => {
    draw(null, null, 60)
    expect(listed()).toBe(7)
    scrolled = []
    draw(addDays(todayIn(null), -19), null, 60)
    expect(listed()).toBe(21)
    expect(scrolled).toHaveLength(1)
    report("[data-more-days]", true)
    expect(listed()).toBe(28)
  })

  // A 365-day board drawn whole froze for 5 seconds as a drag began.
  it("on a trip over 60 days, draws a day as it comes near and holds its height open once it has gone", () => {
    draw(null, { key: "day-200", at: 1 }, 365)
    expect(add(1)).not.toBeNull()
    expect(add(150)).toBeNull()
    expect(column(150)!.textContent).toBe("Day 150")

    report('[data-day-slot="day-150"]', true)
    expect(add(150)).not.toBeNull()

    report('[data-day-slot="day-150"]', false, 700)
    expect(add(150)).toBeNull()
    expect(column(150)!.style.minHeight).toBe("700px")
  })

  it("keeps a day that is being used", () => {
    draw(null, null, 365)
    add(1)!.focus()
    report('[data-day-slot="day-1"]', false)
    expect(add(1)).not.toBeNull()
  })

  it("draws every day listed on a trip of 60 days or fewer", () => {
    draw(null, { key: "day-60", at: 1 }, 60)
    expect(add(30)).not.toBeNull()
    expect(add(60)).not.toBeNull()
  })
})
