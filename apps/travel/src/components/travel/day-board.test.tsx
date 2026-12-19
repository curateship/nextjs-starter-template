// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { BoardActions } from "@/components/travel/board-actions"
import { DayBoard } from "@/components/travel/day-board"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TripPage } from "@/lib/api/travel/trips"
import { addDays, todayIn } from "@/lib/travel/dates"

vi.mock("@/lib/api/travel/days", () => ({ addTripDay: vi.fn(), moveTripDay: vi.fn(), removeTripDay: vi.fn() }))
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

function draw(startDate: string | null, jump: BoardLayout["jump"] = null) {
  const page = {
    trip: { id: "trip-1", name: "Kyoto", days: 5, startDate, timeZone: null, currency: "USD", dayInfo: [], travelMode: "walk" },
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
  const layout = { folded: new Set<string>(), toggleFold: () => {}, ideasHidden: false, jump } as unknown as BoardLayout
  act(() =>
    root.render(
      <TooltipProvider>
        <TripProvider value={value}>
          <DayBoard
            activities={[]}
            newActivity={(_key, _day, trigger) => trigger}
            actions={{} as BoardActions}
            compact={false}
            selecting={false}
            selected={new Set()}
            onToggleSelected={() => {}}
            layout={layout}
            showGaps
            onFillDay={() => {}}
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
