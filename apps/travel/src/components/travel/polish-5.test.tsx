// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ShowLeftPanelProvider } from "@/components/shared/three-panels"
import { ActivityPanel } from "@/components/travel/activity-panel"
import { ActivityPlaceFields } from "@/components/travel/activity-place-fields"
import { ActivityRatingFields } from "@/components/travel/activity-rating-fields"
import { BinDropdown } from "@/components/travel/bin-dropdown"
import type { BoardActions } from "@/components/travel/board-actions"
import { DayBoard } from "@/components/travel/day-board"
import { DraftPlan } from "@/components/travel/draft-plan"
import { BinGoesLine } from "@/components/travel/local-day"
import { ImageBlockView, LinksBlockView } from "@/components/travel/note-block-views"
import { VideoBlockView } from "@/components/shared/notes/note-block-views"
import { NotePhotoWords } from "@/components/travel/note-photo-words"
import { PasteBooking } from "@/components/travel/paste-booking"
import { PasteLinks } from "@/components/travel/paste-links"
import { PlacesSection } from "@/components/travel/places-section"
import { RateTrip } from "@/components/travel/rate-trip"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { StartTimeField } from "@/components/travel/start-time-field"
import { SuggestIdeas } from "@/components/travel/suggest-ideas"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripDayView } from "@/components/travel/trip-day-view"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import { TripListView } from "@/components/travel/trip-list-view"
import { TripMapView } from "@/components/travel/trip-map-view"
import { TripPhotosView } from "@/components/travel/trip-photos-view"
import { UnsplashPicker } from "@/components/travel/unsplash-picker"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { closedNewActivity, plainLayout } from "@/components/travel/board-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import { readBooking } from "@/lib/api/travel/booking-email"
import { addActivityFromLink } from "@/lib/api/travel/maps-link"
import { makeSavedPlace } from "@/lib/api/travel/saved-places"
import { loadPlaceDetails, searchPlaces, searchUnsplash } from "@/lib/api/travel/services"
import { loadBin } from "@/lib/api/travel/trip-admin"
import { createPlan, draftPlan, suggestIdeas } from "@/lib/api/travel/trip-draft"
import { makeActivity, placeActivity, saveActivity, saveTrip, type Activity, type TripPage } from "@/lib/api/travel/trips"
import { NO_CITY } from "@/lib/travel/city"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { addDays } from "@/lib/travel/dates"
import { alreadyOnTripMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { landingColumn, scrollBoxTo } from "@/lib/travel/landing"
import { hasTag, onePerTag, spellTags } from "@/lib/travel/tags"
import { readTripSearch } from "@/lib/travel/trip-search"

/** Travel polish 5 (Tyler's picks of 22 Dec 2026): the parts that change what a screen does. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDays: vi.fn(async () => undefined),
  moveTripDay: vi.fn(async () => undefined),
  removeTripDays: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  makeActivity: vi.fn(async () => ({ id: "made" })),
  makeTrip: vi.fn(async () => ({ id: "made" })),
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveDayInfo: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({
  copyNote: vi.fn(async () => ({ id: "copy" })),
  newTripNote: vi.fn(),
  pinNote: vi.fn(async () => undefined),
  purgeNote: vi.fn(),
  removeNote: vi.fn(async () => undefined),
  restoreNote: vi.fn(),
  saveNote: vi.fn(),
}))
vi.mock("@/lib/api/travel/trip-admin", () => ({
  loadBin: vi.fn(),
  purgeActivity: vi.fn(),
  restoreActivity: vi.fn(),
  restoreWholeBin: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-draft", () => ({
  createIdeas: vi.fn(),
  createPlan: vi.fn(),
  draftPlan: vi.fn(),
  fillDay: vi.fn(),
  fillGaps: vi.fn(),
  suggestIdeas: vi.fn(),
}))
vi.mock("@/lib/api/travel/maps-link", () => ({
  addActivityFromLink: vi.fn(),
  fillActivityFromMapsLink: vi.fn(),
  makeActivityFromLink: vi.fn(),
}))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({ loadTripPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/booking-email", () => ({ readBooking: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(), replaceCalendarLink: vi.fn() }))
vi.mock("@/lib/api/travel/google-use", () => ({ getGoogleUse: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  addGoAgain: vi.fn(async () => ({ id: "copy" })),
  addSavedPlace: vi.fn(async () => ({ id: "copy" })),
  changeSavedPlaceList: vi.fn(async () => undefined),
  loadSavedPlaces: vi.fn(async () => []),
  makeSavedPlace: vi.fn(async () => ({ id: "new-place" })),
  editSavedPlace: vi.fn(async () => undefined),
  saveAsPlace: vi.fn(async () => ({ id: "saved" })),
}))
vi.mock("@/lib/api/travel/services", () => ({
  fillPlacePhoto: vi.fn(),
  findPlaces: vi.fn(async () => []),
  loadPlaceDetails: vi.fn(),
  pickUnsplashPhoto: vi.fn(async () => undefined),
  searchPlaces: vi.fn(async () => []),
  searchUnsplash: vi.fn(async () => []),
}))
vi.mock("@/lib/api/travel/types", () => ({
  addActivityType: vi.fn(),
  countActivityTypeUse: vi.fn(async () => ({ activities: 0, places: 0 })),
  getActivityTypes: vi.fn(async () => []),
  orderActivityTypes: vi.fn(async () => undefined),
  removeActivityType: vi.fn(async () => undefined),
  saveActivityType: vi.fn(async () => undefined),
}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ ...services, ready: true }) }))
// The editor is the shell's; a note's foot is what these tests look at.
vi.mock("@/components/travel/saving-document", () => ({ SavingDocument: () => null }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@/components/travel/use-is-admin", () => ({ useIsAdmin: () => true }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  createLink: () => ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => () => {},
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

/** What the server says is set up. Each test that needs one turns it on before it draws. */
const services = vi.hoisted(() => ({ google: false, unsplash: false, mapsKey: null as string | null }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const scrollTo = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(services, { google: false, unsplash: false })
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  // A long trip's Board watches for the days scrolled to.
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(Element.prototype, {
    scrollTo,
    scrollIntoView: () => {},
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const kind = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  act(() => {
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/** The button, in the page or in a window over it, whose name or words are `name`. */
function button(name: string, within: ParentNode = document.body) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
}
const click = (name: string) => act(async () => button(name)!.click())
/** What the red error toast last said. */
const said = () => vi.mocked(toast.error).mock.calls.at(-1)?.[0]
const text = () => document.body.textContent ?? ""

let made = 0
function card(title: string, patch: Partial<Activity> = {}): Activity {
  made += 1
  return {
    id: title,
    tripId: "trip-1",
    day: 1,
    position: made,
    title,
    typeId: "type-sight",
    startTime: null,
    dayPart: null,
    durationMinutes: null,
    nights: null,
    place: null,
    ...NO_CITY,
    openingHours: null,
    website: null,
    menuUrl: null,
    phone: null,
    notes: "",
    costCents: null,
    done: false,
    rating: null,
    goAgain: false,
    mustDo: false, locked: false, overlapOk: null,
    photoUrl: null,
    photoCredit: null,
    updatedAt: "2099-01-01T00:00:00.000Z",
    ...patch,
  }
}

function tripPage(activities: Activity[], trip: Partial<TripPage["trip"]> = {}, patch: Partial<TripPage> = {}) {
  return {
    trip: {
      id: "trip-1",
      name: "Kyoto",
      destination: "Kyoto",
      days: 3,
      startDate: null,
      currency: "JPY",
      timeZone: null,
      budgetCents: null,
      dayInfo: [],
      travelMode: "walk",
      status: "planning",
      tags: [],
      description: "",
      coverUrl: null,
      coverImages: [],
      ...trip,
    },
    activities,
    types,
    notes: [],
    photos: [],
    beenHere: [],
    savedIds: [],
    views: [],
    binCount: 0,
    ...patch,
  } as unknown as TripPage
}

function draw(page: TripPage, children: React.ReactNode, patch: Partial<TripContextValue> = {}) {
  const value: TripContextValue = {
    page,
    typesById: new Map(types.map((type) => [type.id, type])),
    refresh: async () => {},
    openActivity: () => {},
    openActivityId: undefined,
    readOnly: false,
    weather: { forecast: [], typical: [], holidays: [] },
    openTripNote: () => {},
    noteRequest: null,
    ...patch,
  }
  act(() =>
    root.render(
      <TooltipProvider>
        <TripProvider value={value}>{children}</TripProvider>
      </TooltipProvider>
    )
  )
}

const layout = plainLayout()

const board = (shown: Activity[], actions: Partial<BoardActions> = {}, boardLayout: BoardLayout = layout) => (
  <DayBoard
    activities={shown}
    newActivity={closedNewActivity}
    actions={actions as BoardActions}
    compact={false}
    selecting={false}
    selected={new Set()}
    onToggleSelected={() => {}}
    layout={boardLayout}
    showGaps
    onFillDay={() => {}}
    onDayAdded={() => {}}
  />
)

/** A save that waits for the test to answer it. */
function waiting() {
  let answer!: () => void
  let refuse!: (error: Error) => void
  const promise = new Promise<undefined>((resolve, reject) => {
    answer = () => resolve(undefined)
    refuse = reject
  })
  return { promise, answer, refuse }
}
const tick = (selector: string) => act(async () => document.body.querySelector<HTMLElement>(selector)!.click())
const rightClick = (element: Element) =>
  act(async () => void element.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 40 })))
const row = (words: string) =>
  [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent?.trim() === words)
const field = (id: string) => document.getElementById(id) as HTMLInputElement
/** Leaving a field, as React hears it. */
const leave = (input: HTMLElement) => act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))

describe("a click shows at once (parts 1 and 24)", () => {
  const stars = (count: number) => document.body.querySelector<HTMLElement>(`[aria-label="${count} of 5"]`)!

  it("Mark done changes on the click, takes no second click, and goes back when the save is refused", async () => {
    const save = waiting()
    vi.mocked(saveActivity).mockReturnValueOnce(save.promise as never)
    draw(tripPage([card("Tea")]), <ActivityPanel activityId="Tea" />)
    await click("Mark done")
    expect(button("Mark not done")).toBeDefined()
    await click("Mark not done")
    expect(saveActivity).toHaveBeenCalledTimes(1)
    await act(async () => save.refuse(new Error("offline")))
    await settle()
    expect(button("Mark done")).toBeDefined()
    expect(toast.error).toHaveBeenCalled()
  })

  it("the stars and Would go again do too, side by side", async () => {
    const [first, second] = [waiting(), waiting()]
    vi.mocked(saveActivity).mockReturnValueOnce(first.promise as never).mockReturnValueOnce(second.promise as never)
    const tea = card("Tea", { done: true })
    draw(tripPage([tea]), <ActivityRatingFields activity={tea} />)
    await act(async () => stars(4).click())
    expect(stars(4).getAttribute("aria-pressed")).toBe("true")
    await act(async () => stars(4).click())
    await tick("#activity-Tea-again")
    expect(field("activity-Tea-again").getAttribute("aria-checked")).toBe("true")
    expect(vi.mocked(saveActivity).mock.calls.map(([patch]) => patch)).toEqual([
      { activityId: "Tea", rating: 4 },
      { activityId: "Tea", goAgain: true },
    ])
    await act(async () => first.refuse(new Error("offline")))
    await settle()
    expect(stars(4).getAttribute("aria-pressed")).toBe("false")
    await act(async () => second.answer())
  })

  it("Must do is never off while it saves", async () => {
    const save = waiting()
    vi.mocked(saveActivity).mockReturnValueOnce(save.promise as never)
    draw(tripPage([card("Tea")]), <ActivityPanel activityId="Tea" />)
    await tick("#activity-Tea-must-do")
    expect(field("activity-Tea-must-do").getAttribute("aria-checked")).toBe("true")
    expect(field("activity-Tea-must-do").matches(":disabled")).toBe(false)
    await tick("#activity-Tea-must-do")
    expect(saveActivity).toHaveBeenCalledTimes(1)
    await act(async () => save.answer())
  })
})

describe("another activity opened while a save runs (parts 1, 2 and 24)", () => {
  it("shows its own Done and Must do, never the last one's", async () => {
    const saves = [waiting(), waiting(), waiting()]
    for (const save of saves) vi.mocked(saveActivity).mockReturnValueOnce(save.promise as never)
    const page = tripPage([card("Tea", { done: true }), card("Temple", { done: true })])
    draw(page, <ActivityPanel activityId="Tea" />)
    await click("Mark not done")
    await tick("#activity-Tea-must-do")
    expect(button("Mark done")).toBeDefined()
    draw(page, <ActivityPanel activityId="Temple" />)
    expect(button("Mark not done")).toBeDefined()
    expect(document.getElementById("activity-Temple-must-do")!.getAttribute("aria-checked")).toBe("false")
    // And its own click is taken at once.
    await click("Mark not done")
    expect(button("Mark done")).toBeDefined()
    await act(async () => saves.forEach((save) => save.answer()))
  })
})

describe("the Calendar (parts 2, 7, 22 and 23)", () => {
  const start = "2099-01-05"
  const cell = (day: number) => host.querySelector(`[data-date="${addDays(start, day - 1)}"]`)!
  /** The day's "+" comes before its activities. */
  const onCell = (day: number, title: string) => [...cell(day).querySelectorAll("button")].find((each) => each.textContent?.includes(title))!

  it("keeps a dropped card on its new day while the save runs, and puts it back when refused", async () => {
    // The copy that follows the mouse is measured where the drag began, on 5 Jan.
    const lifted = new DOMRect(500, 0, 90, 90)
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const day = this.closest("[data-date]")?.getAttribute("data-date")
      return day ? new DOMRect(Number(day.slice(8)) * 100, 0, 90, 90) : lifted
    })
    const save = waiting()
    vi.mocked(placeActivity).mockReturnValueOnce(save.promise as never)
    const tea = card("Tea")
    draw(tripPage([tea], { startDate: start }), <TripCalendarView newActivity={closedNewActivity} jump={null} activities={[tea]} />)
    const mouse = (target: EventTarget, name: string, x: number) =>
      act(async () => {
        target.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 20 }))
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
    await mouse(onCell(1, "Tea"), "mousedown", 510)
    await mouse(document, "mousemove", 530)
    await mouse(document, "mousemove", 710)
    await mouse(document, "mouseup", 710)
    expect(placeActivity).toHaveBeenCalledTimes(1)
    expect(cell(3).textContent).toContain("Tea")
    expect(cell(1).textContent).not.toContain("Tea")
    await act(async () => save.refuse(new Error("offline")))
    await settle(60)
    expect(cell(1).textContent).toContain("Tea")
    vi.restoreAllMocks()
  })

  it("says how many cards a filter hides on each day", () => {
    const [tea, walk] = [card("Tea"), card("Walk", { day: 2 })]
    draw(tripPage([tea, walk], { startDate: start }), <TripCalendarView newActivity={closedNewActivity} jump={null} activities={[tea]} />)
    expect(cell(1).textContent).not.toContain("hidden")
    expect(cell(2).textContent).toContain("1 hidden by the filter")
  })

  it("has the board card's menu on a right-click, with no Mass select, and none with no signal", async () => {
    const tea = card("Tea")
    const page = tripPage([tea], { startDate: start })
    draw(page, <TripCalendarView newActivity={closedNewActivity} jump={null} activities={[tea]} />)
    await rightClick(onCell(1, "Tea"))
    expect(row("Must do")).toBeDefined()
    expect(row("Mass select")).toBeUndefined()
    draw(page, <TripCalendarView newActivity={closedNewActivity} jump={null} key="offline" activities={[tea]} />, { readOnly: true })
    await settle()
    expect(row("Must do")).toBeUndefined()
    await rightClick(onCell(1, "Tea"))
    expect(row("Must do")).toBeUndefined()
  })
})

describe("the Day tab's right-click (part 23)", () => {
  it("opens the card's menu from the hours and from the strip", async () => {
    const [timed, loose] = [card("Lunch", { startTime: "12:00", durationMinutes: 60 }), card("Museum")]
    const actions = { setField: vi.fn(), moveTo: vi.fn(async () => true), halvesOf: () => null } as unknown as BoardActions
    draw(tripPage([timed, loose]), <TripDayView activities={[timed, loose]} day={1} onDay={() => {}} actions={actions} />)
    for (const id of ["Lunch", "Museum"]) {
      const spot = [...host.querySelectorAll("button")].find((each) => each.textContent?.includes(id))!
      await rightClick(spot)
      await act(async () => row("Days")!.click())
      await act(async () => row("Move to day")!.click())
      await act(async () => row("Day 3")!.click())
      expect(placeActivity).toHaveBeenLastCalledWith(expect.objectContaining({ activityId: id, day: 3 }))
    }
  })
})

describe("where List, Calendar and Board open (parts 10 and 22)", () => {
  const cards = [card("Temple", { day: 22 }), card("Someday", { day: null })]

  it("is the activity opened, then today, then the start", () => {
    expect(landingColumn({ activityId: "Temple" }, cards, 30, 12)).toBe("day-22")
    expect(landingColumn({ activityId: "Someday" }, cards, 30, 12)).toBe("ideas")
    expect(landingColumn({ activityId: "Gone" }, cards, 30, 12)).toBe("day-12")
    expect(landingColumn(null, cards, 30, 12)).toBe("day-12")
    expect(landingColumn(null, cards, 30, null)).toBeNull()
    expect(landingColumn({ day: 5 }, cards, 30, 12)).toBe("day-5")
    expect(landingColumn({ day: 31 }, cards, 30, 12)).toBe("day-12")
  })

  it("moves the box alone, and leaves it when the day is already in view", () => {
    const [box, target] = [document.createElement("div"), document.createElement("div")]
    box.getBoundingClientRect = () => new DOMRect(0, 100, 300, 400)
    target.getBoundingClientRect = () => new DOMRect(0, 900, 300, 50)
    scrollBoxTo(box, target)
    expect(box.scrollTop).toBe(800)
    target.getBoundingClientRect = () => new DOMRect(0, 200, 300, 50)
    scrollBoxTo(box, target, { onlyIfCut: true })
    expect(box.scrollTop).toBe(800)
  })

  it("opens the List on the day, once: a card opened afterwards never moves it", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const heading = this.getAttribute("data-day-heading")
      return new DOMRect(0, heading ? Number(heading.replace("day-", "")) * 100 : 0, 300, 40)
    })
    const list = (landOn: TripContextValue["landOn"]) =>
      draw(
        tripPage(cards, { days: 30 }),
        <TripListView sort="order" direction="asc" onSort={() => {}} jump={null} activities={cards} newActivity={closedNewActivity} actions={{} as BoardActions} selecting={false} selected={new Set()} onToggleSelected={() => {}} onSelectMany={() => {}} />,
        { landOn }
      )
    list({ activityId: "Temple" })
    await settle(30)
    const box = host.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
    expect(box.scrollTop).toBe(2200)
    list({ day: 3 })
    await settle(30)
    expect(box.scrollTop).toBe(2200)
    vi.restoreAllMocks()
  })

  it("opens the Board on the day of Open day plan, and never on the activity the page opened by itself", () => {
    const page = tripPage(cards, { days: 30 })
    draw(page, board(cards), { landOn: { day: 12 } })
    expect(host.querySelector('[data-day-column="day-12"]')).not.toBeNull()
    act(() => root.render(null))
    draw(page, board(cards), { openActivityId: "Temple", landOn: null })
    expect(host.querySelector('[data-day-column="day-22"]')).toBeNull()
  })

  it("reads a whole day from the address and drops anything else", () => {
    expect(readTripSearch({ day: "12" }).day).toBe(12)
    for (const day of ["0", "-1", "1.5", "366", "soon", undefined]) expect(readTripSearch({ day }).day).toBeUndefined()
  })
})

describe("what a filter hides (part 7)", () => {
  const photo = { photoUrl: "https://example.com/a.jpg" }

  it("Photos counts them, and keeps its own line for a trip with none", () => {
    const tea = card("Tea", photo)
    draw(tripPage([tea]), <TripPhotosView activities={[]} jump={null} onShowAll={() => {}} />)
    expect(text()).toContain("1 hidden by the filter")
    expect(text()).not.toContain("No photos on this trip yet.")
    draw(tripPage([card("Walk")]), <TripPhotosView activities={[card("Walk")]} jump={null} />)
    expect(text()).toContain("No photos on this trip yet.")
  })

  it("Map counts the days' cards", () => {
    const cards = [card("Tea"), card("Walk", { day: 2 }), card("Someday", { day: null })]
    draw(tripPage(cards), <TripMapView activities={[cards[0]]} day={null} onDay={() => {}} onShowAll={() => {}} />)
    expect(text()).toContain("1 hidden by the filter")
    draw(tripPage(cards), <TripMapView activities={[cards[0]]} day={1} onDay={() => {}} onShowAll={() => {}} />)
    expect(text()).not.toContain("hidden by the filter")
    draw(tripPage(cards), <TripMapView activities={cards} day={null} onDay={() => {}} onShowAll={() => {}} />)
    expect(text()).not.toContain("hidden by the filter")
  })
})

describe("Move to day (part 14) and the must do line (part 19)", () => {
  it("ticks the card's own day, greys nothing, and does nothing when that day is clicked", async () => {
    const tea = card("Tea", { day: 2, mustDo: true })
    const moveTo = vi.fn(async () => true)
    draw(tripPage([tea]), board([tea], { moveTo, halvesOf: () => null }))
    const open = () => rightClick(host.querySelector('[data-activity-id="Tea"]')!)
    await open()
    expect(row("Must do")!.querySelector('[aria-label="Ticked"]')).not.toBeNull()
    await act(async () => row("Days")!.click())
    await act(async () => row("Move to day")!.click())
    expect(row("Day 2")!.querySelector('[aria-label="Picked"]')).not.toBeNull()
    expect(row("Day 1")!.querySelector('[aria-label="Picked"]')).toBeNull()
    expect(document.body.querySelector('[role="menuitem"][data-disabled]')).toBeNull()
    await act(async () => row("Day 2")!.click())
    expect(moveTo).not.toHaveBeenCalled()
  })
})

describe("Start time's Clear (part 16)", () => {
  it("shows only with a time set", async () => {
    const onChange = vi.fn()
    draw(tripPage([]), <StartTimeField id="t" value="" onChange={onChange} />)
    expect(button("Clear the start time")).toBeUndefined()
    draw(tripPage([]), <StartTimeField id="t" value="09:00" onChange={onChange} />)
    await click("Clear the start time")
    expect(onChange).toHaveBeenCalledWith("")
  })

  it("saves once from an activity's Time box", async () => {
    draw(tripPage([card("Tea", { startTime: "09:00" })]), <ActivityPanel activityId="Tea" />)
    await act(async () => [...host.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
    const box = field("activity-Tea-time")
    act(() => box.focus())
    await click("Clear the start time")
    await leave(box)
    expect(vi.mocked(saveActivity).mock.calls).toEqual([[{ activityId: "Tea", startTime: null }]])
  })
})

describe("opening hours typed by hand (parts 25 and 26)", () => {
  const nine = { open: "09:00", close: "17:00" }
  async function open() {
    const week = [null, [nine], null, [{ open: "10:00", close: "12:00" }], null, null, null]
    const tea = card("Tea", { openingHours: week })
    draw(tripPage([tea]), <ActivityPlaceFields activity={tea} />)
    await click("Edit")
  }
  const time = (name: string) => [...document.body.querySelectorAll("label")].find((each) => each.textContent === name)!.control as HTMLInputElement

  it("puts an emptied time back, says why, and sends nothing", async () => {
    await open()
    for (const [name, was] of [["Monday opens", "9:00 AM"], ["Monday closes", "5:00 PM"]]) {
      typeInto(time(name), "")
      await leave(time(name))
      expect(time(name).value).toBe(was)
      expect(said()).toBe("Type both times, or untick the day if it's closed.")
    }
    expect(saveActivity).not.toHaveBeenCalled()
  })

  it("copies one day to all seven in one save, and saves a day alone without it", async () => {
    await open()
    typeInto(time("Monday opens"), "08:00")
    await leave(time("Monday opens"))
    expect(vi.mocked(saveActivity).mock.calls[0][0].openingHours?.[2]).toBeNull()
    await click("Copy Monday's hours to every day")
    expect(saveActivity).toHaveBeenCalledTimes(2)
    expect(saveActivity).toHaveBeenLastCalledWith({
      activityId: "Tea",
      openingHours: Array.from({ length: 7 }, () => [{ open: "08:00", close: "17:00" }]),
    })
  })
})

describe("Paste Maps links keeps what it didn't add (part 8)", () => {
  const link = (index: number) => `https://maps.app.goo.gl/link${index}`
  async function paste(count: number) {
    draw(tripPage([]), <PasteLinks onOpenActivity={() => {}} open tripId="trip-1" onClose={() => {}} onLanded={async () => {}} />)
    typeInto(document.getElementById("paste-links-text") as HTMLTextAreaElement, Array.from({ length: count }, (_, i) => link(i + 1)).join("\n"))
    await click("Add to Ideas")
    await settle(20)
  }

  it("puts back the failed one and the ones never tried, not the one already on the trip", async () => {
    vi.mocked(addActivityFromLink)
      .mockResolvedValueOnce({ id: "a", title: "Tea", photo: true } as never)
      .mockRejectedValueOnce(new Error(alreadyOnTripMessage("Fuunji", 2)))
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error(TRAVEL_ERRORS.tooManySearches))
    await paste(5)
    await click("Put 3 links back")
    expect((document.getElementById("paste-links-text") as HTMLTextAreaElement).value).toBe([link(3), link(4), link(5)].join("\n"))
    expect(button("Add to Ideas")).toBeDefined()
  })

  it("shows Done alone when every link was added", async () => {
    vi.mocked(addActivityFromLink).mockResolvedValue({ id: "a", title: "Tea", photo: true } as never)
    await paste(2)
    expect(button("Done")).toBeDefined()
    expect(text()).not.toContain("back")
  })
})

describe("Rate the trip's last step (part 9)", () => {
  it("counts what was rated and skipped, and goes back", async () => {
    const [tea, walk] = [card("Tea", { done: true }), card("Walk", { done: true })]
    draw(tripPage([tea, walk]), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
    await click("Skip")
    draw(tripPage([{ ...tea, rating: 4 }, walk]), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
    await click("Skip")
    expect(text()).toContain("1 rated, 1 skipped")
    await click("Back")
    expect(text()).toContain("Activity 2 of 2")
    draw(tripPage([{ ...tea, rating: 4 }, { ...walk, rating: 5 }]), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
    await click("Next")
    expect(text()).toContain("All 2 rated")
  })
})

describe("Draft a plan and Suggest Ideas (parts 11, 19 and 21)", () => {
  const plan = { items: [{ day: 1, title: "Tea", typeId: null, startTime: "09:00", durationMinutes: 60 }], days: [1] }
  const ideas = { items: [{ title: "Tea", typeId: null, reason: "" }] }
  const windows = {
    "Draft a plan": [draftPlan, plan, DraftPlan],
    "Suggest Ideas": [suggestIdeas, ideas, SuggestIdeas],
  } as const
  function open(name: keyof typeof windows, onClose = vi.fn()) {
    const Window = windows[name][2] as typeof DraftPlan
    draw(tripPage([], { destination: null }), <Window open tripId="trip-1" startDate={null} today={null} types={types} onClose={onClose} onMade={async () => {}} />)
    return onClose
  }

  /** Draft a plan lists its days first (Travel features 9, part 155); this is its button to ask. */
  const askForPlan = () =>
    act(async () => [...document.body.querySelectorAll("button")].find((each) => /^Draft (\d+|1) days?$/.test(each.textContent ?? ""))?.click())

  it.each(["Draft a plan", "Suggest Ideas"] as const)("%s keeps its answer through a click outside, and asks before it is thrown away", async (name) => {
    const [ask, answer] = windows[name]
    let land!: (value: unknown) => void
    vi.mocked(ask).mockReturnValueOnce(new Promise((resolve) => (land = resolve)) as never)
    const early = open(name)
    await askForPlan()
    // Shut while the AI answers, and the answer is there when it opens again.
    const Window = windows[name][2] as typeof DraftPlan
    draw(tripPage([], { destination: null }), <Window open={false} tripId="trip-1" startDate={null} today={null} types={types} onClose={early} onMade={async () => {}} />)
    await act(async () => land(answer))
    const onClose = open(name)
    await settle()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Name"]')!.value).toBe("Tea")
    await click("Cancel")
    expect(onClose).not.toHaveBeenCalled()
    expect(text()).toContain("Discard")
  })

  it("closes without asking after Add", async () => {
    vi.mocked(draftPlan).mockResolvedValueOnce(plan as never)
    const onClose = open("Draft a plan")
    await askForPlan()
    await settle()
    await click("Add 1 activity")
    await settle()
    expect(createPlan).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("Add says activities with nothing ticked, and why it does nothing", async () => {
    vi.mocked(draftPlan).mockResolvedValueOnce(plan as never)
    open("Draft a plan")
    await askForPlan()
    await settle()
    await tick('[aria-label="Add Tea"]')
    await click("Add activities")
    expect(said()).toBe("Tick at least one activity to add.")
    expect(createPlan).not.toHaveBeenCalled()
  })

  it.each(["Draft a plan", "Suggest Ideas"] as const)("%s takes a missing destination, then asks the AI once", async (name) => {
    const [ask, answer] = windows[name]
    vi.mocked(ask).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.draftNeedsDestination)).mockResolvedValueOnce(answer as never)
    open(name)
    await askForPlan()
    await settle()
    await click("Save")
    expect(said()).toBe("Type where the trip is going first.")
    expect(saveTrip).not.toHaveBeenCalled()
    typeInto(document.body.querySelector<HTMLInputElement>('input[placeholder="Kyoto, Japan"]')!, " Osaka ")
    await click("Save")
    await settle()
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "trip-1", destination: "Osaka" })
    expect(ask).toHaveBeenCalledTimes(2)
    expect(document.body.querySelector<HTMLInputElement>('input[aria-label="Name"]')!.value).toBe("Tea")
  })
})

const google = {
  place: { name: "Hotel Kanra", address: "190 Kitamachi, Kyoto", lat: 34.99, lng: 135.76, placeId: "kanra" },
  openingHours: null,
  website: "https://example.com",
  phone: "+81 75",
  photoName: null,
}
/** Types in a place box and picks the only place Google finds. */
async function pickPlace(id: string) {
  vi.mocked(searchPlaces).mockResolvedValueOnce([{ placeId: "kanra", name: "Hotel Kanra", detail: "Kyoto" }] as never)
  vi.mocked(loadPlaceDetails).mockResolvedValueOnce(google as never)
  typeInto(field(id), "kanra")
  await settle(300)
  await act(async () => document.body.querySelector<HTMLElement>('[role="option"]')!.click())
  await settle()
}

describe("Paste a booking's place (part 13)", () => {
  async function read() {
    services.google = true
    vi.mocked(readBooking).mockResolvedValueOnce({
      title: "Stay", typeId: "type-hotel", day: 1, date: null, startTime: null, nights: 2,
      placeName: "Kanra", address: "Somewhere 1", costCents: null, otherPrice: null,
    } as never)
    draw(tripPage([]), <PasteBooking open onClose={() => {}} tripId="trip-1" days={3} startDate={null} today={null} types={types} currency="JPY" onCreated={() => {}} />)
    typeInto(document.getElementById("paste-booking-email") as HTMLTextAreaElement, "Your stay")
    await click("Read email")
    await settle()
  }

  it("looks nothing up and saves as read when it's left alone", async () => {
    await read()
    expect(field("paste-booking-place").value).toBe("Kanra")
    await leave(field("paste-booking-place"))
    await click("Create activity")
    await settle()
    expect(searchPlaces).not.toHaveBeenCalled()
    expect(saveActivity).toHaveBeenCalledWith({
      activityId: "made", nights: 2, place: { name: "Kanra", address: "Somewhere 1", lat: null, lng: null, placeId: null },
    })
  })

  it("saves a picked place with its position, website and phone", async () => {
    await read()
    await pickPlace("paste-booking-place")
    expect(field("paste-booking-address").value).toBe("190 Kitamachi, Kyoto")
    await click("Create activity")
    await settle()
    expect(saveActivity).toHaveBeenCalledWith({
      activityId: "made", nights: 2, place: google.place, openingHours: null, website: "https://example.com", phone: "+81 75",
    })
  })

  it("drops the pick, and its address, when the name is typed over", async () => {
    await read()
    await pickPlace("paste-booking-place")
    typeInto(field("paste-booking-place"), "Another hotel")
    await leave(field("paste-booking-place"))
    expect(field("paste-booking-address").value).toBe("Somewhere 1")
    await click("Create activity")
    await settle()
    expect(vi.mocked(saveActivity).mock.calls[0][0].place).toEqual({ name: "Another hotel", address: "Somewhere 1", lat: null, lng: null, placeId: null })
  })

  it("keeps the nights and the words when the place is already on the trip, and says where it is", async () => {
    await read()
    await pickPlace("paste-booking-place")
    vi.mocked(saveActivity).mockRejectedValueOnce(new Error(alreadyOnTripMessage("Hotel Kanra", 2)))
    await click("Create activity")
    await settle()
    expect(makeActivity).toHaveBeenCalledTimes(1)
    expect(vi.mocked(saveActivity).mock.calls[1][0]).toMatchObject({ nights: 2, place: { name: "Hotel Kanra", placeId: null } })
    expect(said()).toBe("Hotel Kanra is already on Day 2.")
  })
})

describe("New place (part 3)", () => {
  const place = () => field("new-place-name")
  async function open() {
    services.google = true
    draw(tripPage([]), <PlacesSection trips={[]} search={{}} frame={(panels) => <>{panels.middle}</>} onSavedCount={() => {}} />)
    await settle()
    await click("New place")
  }

  it("shows the place it kept, with no red mark, and makes it", async () => {
    await open()
    await click("Create place")
    expect(place().getAttribute("aria-invalid")).toBe("true")
    await pickPlace("new-place-name")
    await click("New place")
    expect(place()).toBeNull()
    await click("New place")
    expect(place().value).toBe("Hotel Kanra")
    expect(place().getAttribute("aria-invalid")).toBeNull()
    await click("Create place")
    await settle()
    expect(makeSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ title: "Hotel Kanra", place: google.place }))
  })

  it("asks for a name once the box is emptied", async () => {
    await open()
    await pickPlace("new-place-name")
    typeInto(place(), "")
    await leave(place())
    await click("Create place")
    expect(said()).toBe("Give the place a name, or paste a Google Maps link.")
    expect(makeSavedPlace).not.toHaveBeenCalled()
  })
})

describe("a note opened from another panel (part 4)", () => {
  const page = tripPage([], {}, { notes: [{ id: "n1", body: "", pinned: false, createdAt: "", updatedAt: "2099-01-01T00:00:00.000Z" }] })
  const panel = (showLeft: () => void, key: string) => (
    <ShowLeftPanelProvider value={showLeft}>
      <TripDetailsPanel key={key} />
    </ShowLeftPanelProvider>
  )

  it("brings the left panel forward once, and the description never does", async () => {
    const showLeft = vi.fn()
    draw(page, panel(showLeft, "a"), { noteRequest: { noteId: null, at: 1 } })
    await settle()
    expect(showLeft).not.toHaveBeenCalled()
    const noteRequest = { noteId: "n1", at: 2 }
    draw(page, panel(showLeft, "a"), { noteRequest })
    await settle()
    expect(showLeft).toHaveBeenCalledTimes(1)
    // Drawn again, as a window made narrow does.
    draw(page, panel(showLeft, "b"), { noteRequest })
    await settle()
    expect(showLeft).toHaveBeenCalledTimes(1)
  })
})

describe("dates on the reader's own clock (part 12)", () => {
  const zone = process.env.TZ
  afterEach(() => {
    process.env.TZ = zone
  })

  it("counts a trip deleted at 9 PM in Toronto from that day, with no mismatch as the page takes over", async () => {
    process.env.TZ = "America/Toronto"
    const complaint = vi.spyOn(console, "error").mockImplementation(() => {})
    const line = <BinGoesLine deletedAt="2099-01-06T02:00:00.000Z" />
    const page = document.createElement("div")
    page.innerHTML = renderToString(line)
    expect(page.textContent).toBe("Goes for good 5 Feb")
    let taken!: ReturnType<typeof hydrateRoot>
    await act(async () => {
      taken = hydrateRoot(page, line)
    })
    expect(page.textContent).toBe("Goes for good 4 Feb")
    expect(complaint).not.toHaveBeenCalled()
    act(() => taken.unmount())
    complaint.mockRestore()
  })
})

describe("the trip's Bin (part 29)", () => {
  it("starts each opening on the loading line", async () => {
    vi.mocked(loadBin).mockResolvedValueOnce({ activities: [], notes: [], repeats: [] } as never).mockReturnValueOnce(new Promise(() => {}))
    const bin = (open: boolean) => draw(tripPage([]), <BinDropdown open={open} onClose={() => {}} onPutBack={() => {}} />)
    bin(true)
    await settle()
    expect(text()).toContain("The Bin is empty.")
    bin(false)
    await settle()
    bin(true)
    expect(text()).not.toContain("The Bin is empty.")
  })
})

describe("Photos from Unsplash (part 30)", () => {
  it("says why a blank search does nothing, and not as the window opens", async () => {
    services.unsplash = true
    draw(tripPage([]), <UnsplashPicker onPick={() => {}} />)
    await click("Unsplash")
    await settle(20)
    expect(toast.error).not.toHaveBeenCalled()
    await act(async () => button("Search")!.closest("form")!.requestSubmit())
    expect(said()).toBe("Type a few words to search for.")
    expect(searchUnsplash).not.toHaveBeenCalled()
  })
})

describe("tags and capital letters (part 27)", () => {
  it("takes the spelling on the other trips: an exact match, then the most used", () => {
    expect(spellTags(["beach"], [], [["Beach"]])).toEqual(["Beach"])
    expect(spellTags(["beach"], [], [["Beach"], ["beach"], ["Beach"]])).toEqual(["beach"])
    expect(spellTags(["BEACH"], [], [["beach"], ["Beach"], ["Beach"]])).toEqual(["Beach"])
  })

  it("leaves a tag no other trip has as typed, and one already here as it is", () => {
    expect(spellTags(["Beach"], ["beach"], [])).toEqual(["Beach"])
    expect(spellTags(["beach", "Food"], ["beach"], [["Beach"]])).toEqual(["beach", "Food"])
  })

  it("never keeps both spellings on one trip", () => {
    expect(onePerTag(["Beach", "Food", "beach"])).toEqual(["Beach", "Food"])
    expect(spellTags(["beach", "BEACH"], [], [["Beach"]])).toEqual(["Beach"])
    expect(hasTag(["beach"], "Beach")).toBe(true)
  })
})

describe("Image, Video and Links blocks (parts 18 and 20)", () => {
  const props = { node: { attrs: {} }, editor: { isEditable: true }, selected: false, updateAttributes: vi.fn(), deleteNode: vi.fn() } as never
  const blocks = { Image: ImageBlockView, Video: VideoBlockView, Links: LinksBlockView } as const

  it.each(["Image", "Video", "Links"] as const)("%s's red mark goes on the next letter", async (name) => {
    const Block = blocks[name] as React.ComponentType
    draw(tripPage([]), <Block {...(props as object)} />)
    const box = [...host.querySelectorAll<HTMLInputElement>("form input")].at(-1)!
    typeInto(box, "ramen")
    await click("Add")
    expect(box.getAttribute("aria-invalid")).toBe("true")
    typeInto(box, "ramen.")
    expect(box.getAttribute("aria-invalid")).toBeNull()
  })

  it("Unsplash starts with the note's words", async () => {
    services.unsplash = true
    const Block = ImageBlockView as unknown as React.ComponentType
    draw(tripPage([]), <NotePhotoWords.Provider value="Kyoto"><Block {...(props as object)} /></NotePhotoWords.Provider>)
    await click("Unsplash")
    await settle(20)
    expect(searchUnsplash).toHaveBeenCalledWith("Kyoto", 1)
  })
})

describe("new ideas bring the Ideas column back (part 5)", () => {
  async function paste() {
    draw(tripPage([card("Tea")]), <SchedulePanel search={{ view: "board" }} onSearch={() => {}} />)
    await settle()
    await click("Hide the Ideas column")
    expect(host.querySelector('[data-day-column="ideas"]')).toBeNull()
    await click("Add")
    await click("Google Maps link")
    typeInto(document.getElementById("paste-links-text") as HTMLTextAreaElement, "https://maps.app.goo.gl/a")
    await click("Add to Ideas")
    await settle(20)
  }

  it("once a card lands there", async () => {
    vi.mocked(addActivityFromLink).mockResolvedValueOnce({ id: "a", title: "Fuunji", photo: true } as never)
    await paste()
    expect(host.querySelector('[data-day-column="ideas"]')).not.toBeNull()
  })

  it("and not after a paste that added nothing", async () => {
    vi.mocked(addActivityFromLink).mockRejectedValueOnce(new Error("offline"))
    await paste()
    expect(host.querySelector('[data-day-column="ideas"]')).toBeNull()
  })
})
