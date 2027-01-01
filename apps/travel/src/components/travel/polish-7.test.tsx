// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPanel } from "@/components/travel/activity-panel"
import { BinDropdown } from "@/components/travel/bin-dropdown"
import { LinksBlockView } from "@/components/travel/note-block-views"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { PasteBooking } from "@/components/travel/paste-booking"
import { RecordNotes, SavedPlaceDetails } from "@/components/travel/place-details"
import { PlacesSection } from "@/components/travel/places-section"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripRecord } from "@/components/travel/trip-record"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { TripPhotosView } from "@/components/travel/trip-photos-view"
import { TripsMap } from "@/components/travel/trips-map"
import { TripsOverview } from "@/components/travel/trips-overview"
import { TripsYearView } from "@/components/travel/trips-year-view"
import { showTypes, TypesMenu } from "@/components/travel/types-menu-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import { readBooking } from "@/lib/api/travel/booking-email"
import {
  addGoAgain,
  addSavedPlace,
  changeSavedPlaceList,
  editSavedPlace,
  loadSavedPlaces,
  makeSavedPlace,
  saveManyAsPlaces,
} from "@/lib/api/travel/saved-places"
import { fillPlacePhoto, fillSavedPhoto, loadPlaceDetails, searchPlaces } from "@/lib/api/travel/services"
import { archiveTrip, loadBin, loadPins, loadVisited, restoreActivity } from "@/lib/api/travel/trip-admin"
import {
  binTripById,
  loadTrip,
  makeActivity,
  purgeTripById,
  restoreTripById,
  saveDayInfo,
  saveTrip,
  type Activity,
  type TripListRow,
  type TripPage,
} from "@/lib/api/travel/trips"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import { addActivityType, getActivityTypes } from "@/lib/api/travel/types"
import { NO_CITY } from "@/lib/travel/city"
import { DEFAULT_TYPES, nextTypeColor, TYPE_COLORS, type ActivityType } from "@/lib/travel/activity-types"
import { addDays, todayIn } from "@/lib/travel/dates"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { LandOn } from "@/lib/travel/landing"
import { readTripSearch, type TripSearch } from "@/lib/travel/trip-search"
import { rowAfter } from "@/lib/travel/trips-lists"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel polish 7 (Tyler's picks of 26 Dec 2026): the parts that change what a screen does. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDays: vi.fn(async () => undefined),
  moveTripDay: vi.fn(async () => undefined),
  removeTripDays: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  binTripById: vi.fn(async () => undefined),
  purgeTripById: vi.fn(async () => undefined),
  restoreTripById: vi.fn(async () => undefined),
  copyTrip: vi.fn(async () => ({ id: "copy" })),
  loadTrip: vi.fn(),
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
  archiveTrip: vi.fn(async () => undefined),
  loadBin: vi.fn(),
  loadPins: vi.fn(async () => []),
  loadVisited: vi.fn(async () => []),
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
  fillSavedPlace: vi.fn(),
  makeSavedPlaceFromLink: vi.fn(),
  makeActivityFromLink: vi.fn(),
}))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({
  loadTripPlaces: vi.fn(async () => []),
  loadTripsOverviewFigures: vi.fn(async () => ({ mustDo: [], ideas: [], money: [] })),
  // What the server works out from the same two reads, by the page's own rule.
  loadOverviewPlaces: vi.fn(async () => {
    const [api, places, lists] = await Promise.all([
      import("@/lib/api/travel/trips-dashboard"),
      import("@/lib/api/travel/saved-places"),
      import("@/lib/travel/trips-lists"),
    ])
    return lists.overviewPlacesOf((await api.loadTripPlaces()) as never, (await places.loadSavedPlaces()) as never)
  }),
}))
vi.mock("@/lib/api/travel/booking-email", () => ({ readBooking: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(), replaceCalendarLink: vi.fn() }))
vi.mock("@/lib/api/travel/google-use", () => ({ getGoogleUse: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  loadYourPlaces: vi.fn(async () => ({ saved: [], past: [] })),
  addGoAgain: vi.fn(async () => ({ id: "copy" })),
  addManyPlaces: vi.fn(async () => ({ firstId: "copy", added: 1, already: 0, gone: 0 })),
  addSavedPlace: vi.fn(async () => ({ id: "copy" })),
  changeSavedPlaceList: vi.fn(async (ids: string[]) => ({ done: ids, skipped: [] })),
  loadSavedPlaces: vi.fn(async () => []),
  makeSavedPlace: vi.fn(async () => ({ id: "new-place" })),
  editSavedPlace: vi.fn(async () => undefined),
  saveAsPlace: vi.fn(async () => ({ id: "saved" })),
  saveManyAsPlaces: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/country-marks", () => ({ loadCountryMarks: vi.fn(async () => []), markCountry: vi.fn() }))
vi.mock("@/lib/api/travel/services", () => ({
  fillSavedPhoto: vi.fn(async () => ({ photoUrl: "https://media.example/google.jpg" })),
  fillPlacePhoto: vi.fn(async () => ({ photo: true })),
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
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => services.offline }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
const navigate = vi.hoisted(() => vi.fn())
/** What reading the page again does, for a test that holds a list the server would change. */
const reload = vi.hoisted(() => ({ run: async () => {} }))
vi.mock("@/lib/api/travel/activity-photos", () => ({ saveActivityPhotos: vi.fn(async () => undefined) }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  createLink: () => ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: () => reload.run() }),
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

/** The next trip's weather, for Overview's Holidays; null reads it as the app does. */
const read = vi.hoisted(() => ({ weather: null as object | null }))
vi.mock("@/components/travel/day-weather", async (original) => {
  const real = await original<typeof import("@/components/travel/day-weather")>()
  return {
    ...real,
    useTripWeatherRead: (trip: Parameters<typeof real.useTripWeatherRead>[0]) => {
      const live = real.useTripWeatherRead(trip)
      return read.weather ? { status: "ready", weather: read.weather, retry: () => {} } : live
    },
  }
})

/** What the server says is set up. Each test that needs one turns it on before it draws. */
const services = vi.hoisted(() => ({ google: false, unsplash: false, mapsKey: null as string | null, offline: false }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const scrollTo = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(services, { google: false, unsplash: false, mapsKey: null, offline: false })
  read.weather = null
  reload.run = async () => {}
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
  vi.restoreAllMocks()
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
/** The open form's own button, since the button that opened it has the same words. */
const sendForm = async () => {
  await act(async () => [...document.body.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].at(-1)!.click())
  await settle()
}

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
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const press = (target: EventTarget, key: string) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))
const options = () => [...document.body.querySelectorAll<HTMLElement>('[role="option"]')]
const today = () => todayIn(null)

/** A dashboard section with its address held here, as the router holds it. */
function inAddress<Search extends object>(start: Search, section: (search: Search) => React.ReactNode) {
  let change: React.Dispatch<React.SetStateAction<Search>> = () => {}
  navigate.mockImplementation(({ to, search }: { to: string; search?: (was: Search) => Search }) => {
    if (to === "." && search) change(search)
  })
  function Held() {
    const [search, setSearch] = React.useState(start)
    React.useLayoutEffect(() => {
      change = setSearch
    }, [])
    return <TooltipProvider>{section(search)}</TooltipProvider>
  }
  act(() => root.render(<Held />))
}

const tripRow = (name: string, patch: Partial<TripListRow> = {}) =>
  ({
    id: name, name, destination: null, days: 3, startDate: "2099-01-19", timeZone: null, tags: [], status: "planning", rating: null,
    coverUrl: null, archived: false, deletedAt: null, currency: "JPY", ...patch,
  }) as unknown as TripListRow

const savedPlace = (title: string, patch: object = {}) => ({
  id: title, title, typeId: null, notes: "", photoUrl: null, photoCredit: null, place: null, website: null, phone: null, menuUrl: null,
  createdAt: "2099-01-01T00:00:00.000Z", deletedAt: null, ...patch,
})

/** Columns 276px apart in a box 900px wide, so days 1 and 2 are in view and Day 9 is not. */
function layOut() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const key = this.getAttribute("data-day-column")
    if (key) return new DOMRect(key === "ideas" ? 0 : Number(key.slice(4)) * 276, 0, 256, 400)
    return new DOMRect(0, 0, 900, 600)
  })
}

/** The middle panel as the trip page holds it: its address, and what was clicked open last. */
function middle(cards: Activity[], start: TripSearch, trip: Partial<TripPage["trip"]> = {}, startOn: LandOn = null) {
  const now = { search: start, open: (_id: string) => {}, show: (_patch: Partial<TripSearch>) => {}, set: (_cards: Activity[]) => {} }
  function Held() {
    const [search, setSearch] = React.useState(start)
    const [landOn, setLandOn] = React.useState<LandOn>(startOn)
    const [activities, setActivities] = React.useState(cards)
    const [openId, setOpenId] = React.useState<string>()
    const openActivity = React.useCallback((activityId: string) => {
      setOpenId(activityId)
      setLandOn({ activityId })
    }, [])
    React.useLayoutEffect(() => {
      now.search = search
      now.open = openActivity
      now.show = (patch) => setSearch((was) => ({ ...was, ...patch }))
      now.set = (next) => setActivities(next)
    }, [openActivity, search])
    const page = React.useMemo(() => tripPage(activities, { days: 30, ...trip }), [activities])
    const value: TripContextValue = {
      page,
      typesById: new Map(types.map((type) => [type.id, type])),
      refresh: async () => {},
      openActivity,
      openActivityId: openId,
      landOn,
      readOnly: false,
      weather: { forecast: [], typical: [], holidays: [] },
      openTripNote: () => {},
      noteRequest: null,
    }
    return (
      <TooltipProvider>
        <TripProvider value={value}>
          <SchedulePanel search={search} onSearch={(patch) => now.show(patch)} />
        </TripProvider>
      </TooltipProvider>
    )
  }
  act(() => root.render(<Held />))
  return now
}
const show = (now: ReturnType<typeof middle>, view: TripSearch["view"]) => act(async () => now.show({ view }))

async function pick(id: string, option: string) {
  await act(async () => void field(id).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await act(async () => options().find((each) => each.textContent?.startsWith(option))!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
}

describe("the Board and an activity just added (part 1)", () => {
  async function create(from: string, day?: string) {
    await click(from)
    await click("New activity")
    await settle()
    const id = document.body.querySelector('[id^="new-activity"][id$="-title"]')!.id
    typeInto(field(id), "Tea")
    if (day) await pick(id.replace("-title", "-day"), day)
    scrollTo.mockClear()
    await click("Create activity")
    await settle()
  }

  it("goes to its day when that is out of view", async () => {
    layOut()
    middle([], { view: "board" })
    await create("Add", "Day 9")
    expect(makeActivity).toHaveBeenCalledWith(expect.objectContaining({ day: 9 }))
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo.mock.calls[0][0].left).toBe(9 * 276 - 12)
  })

  it("stays put when the day is in view, or when the day's own + made it", async () => {
    layOut()
    middle([], { view: "board" })
    await create("Add", "Day 2")
    expect(scrollTo).not.toHaveBeenCalled()
    await create("Add to Day 5")
    expect(makeActivity).toHaveBeenLastCalledWith(expect.objectContaining({ day: 5 }))
    expect(scrollTo).not.toHaveBeenCalled()
    // Sent to another day from there, it is somewhere to go.
    await create("Add to Day 5", "Day 7")
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it("leaves another tab where it is, and the Board opens on it when picked", async () => {
    layOut()
    const now = middle([], { view: "list" })
    await create("Add", "Day 9")
    await act(async () => now.set([card("made", { day: 9 })]))
    scrollTo.mockClear()
    await show(now, "board")
    await settle()
    expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([9 * 276 - 12])
  })

  it("never moves for a click on a card", async () => {
    layOut()
    const now = middle([card("Tea"), card("Far", { day: 6 })], { view: "board" })
    scrollTo.mockClear()
    await act(async () => now.open("Far"))
    expect(scrollTo).not.toHaveBeenCalled()
  })
})

describe("Put back (part 2)", () => {
  const binned = (title: string, day: number | null) => ({ ...card(title, { day }), deletedAt: new Date().toISOString() })
  async function open(entries: object, patch: Partial<TripContextValue> = {}) {
    const onPutBack = vi.fn()
    vi.mocked(loadBin).mockResolvedValue({ activities: [], notes: [], repeats: [], ...entries } as never)
    draw(tripPage([]), <BinDropdown open onClose={() => {}} onPutBack={onPutBack} />, patch)
    await settle()
    await click("Put back")
    await settle()
    return onPutBack
  }

  it("says the day a card went back to, and Ideas when its day is gone", async () => {
    const openActivity = vi.fn()
    expect(await open({ activities: [binned("Tea", 2)] }, { openActivity })).toHaveBeenCalledWith(2)
    expect(openActivity).toHaveBeenCalledWith("Tea")
    act(() => root.render(null))
    expect(await open({ activities: [binned("Sake", 14)] })).toHaveBeenCalledWith(null)
  })

  it("opens a note in the left panel, and moves nothing when it is refused", async () => {
    const openTripNote = vi.fn()
    const moved = await open({ notes: [{ id: "n1", body: "Pack", deletedAt: new Date().toISOString() }] }, { openTripNote })
    expect(openTripNote).toHaveBeenCalledWith("n1")
    expect(moved).not.toHaveBeenCalled()
    act(() => root.render(null))
    vi.mocked(restoreActivity).mockRejectedValueOnce(new Error("no"))
    expect(await open({ activities: [binned("Tea", 2)] })).not.toHaveBeenCalled()
  })
})

describe("the Calendar's + (part 3)", () => {
  const calendar = (readOnly: boolean) =>
    draw(
      tripPage([], { days: 3, startDate: "2099-01-19" }),
      <TripCalendarView activities={[]} jump={null} newActivity={Object.assign((key: string, day: number | null, trigger: React.ReactNode) => <span data-new={`${key}:${day}`}>{trigger}</span>, {
        open: () => {},
        quick: async () => "refused" as const,
      })} />,
      { readOnly }
    )

  it("is on the trip's days only, each set to its own, and gone with no signal", () => {
    calendar(false)
    expect([...host.querySelectorAll("[data-new]")].map((each) => each.getAttribute("data-new"))).toEqual(["calendar-1:1", "calendar-2:2", "calendar-3:3"])
    expect(button("Add to Day 2")!.closest("[data-date]")!.getAttribute("data-date")).toBe("2099-01-20")
    calendar(true)
    expect(host.querySelector("[data-new]")).toBeNull()
  })
})

describe("the List's sort (part 4)", () => {
  const names = () => [...host.querySelectorAll("tbody tr")].map((row) => ["Tea", "Sushi"].find((name) => row.textContent?.includes(name))).filter(Boolean)

  it("stays through another tab, in the address, and goes back to the day's order", async () => {
    const now = middle([card("Tea", { costCents: 900 }), card("Sushi", { costCents: 100 })], { view: "list" }, { days: 1 })
    expect(names()).toEqual(["Tea", "Sushi"])
    await click("Cost")
    expect(names()).toEqual(["Sushi", "Tea"])
    expect(now.search.order).toBe("cost")
    await show(now, "photos")
    await show(now, "list")
    expect(names()).toEqual(["Sushi", "Tea"])
    await click("Cost")
    expect(now.search.direction).toBe("desc")
    expect(names()).toEqual(["Tea", "Sushi"])
    await click("Mass select")
    await click("Use the day's order")
    expect(now.search).toMatchObject({ order: undefined, direction: undefined })
  })

  it("is read safely, and is not a filter", () => {
    expect(readTripSearch({ order: "cost", direction: "desc" })).toEqual({ order: "cost", direction: "desc" })
    expect(readTripSearch({ order: "colour", direction: "up" })).toEqual({})
  })
})

describe("the Day tab's day (part 5)", () => {
  const cards = [card("Early", { day: 3 }), card("Late", { day: 9 }), card("Later", { day: 12 }), card("Idea", { day: null })]
  const day = () => host.querySelector("#trip-tab-day")!.textContent
  const showing = async (now: ReturnType<typeof middle>) => {
    await show(now, "board")
    await show(now, "day")
    await settle()
    return day()
  }

  it("opens on the activity clicked, or the day picked there when that came later", async () => {
    const now = middle(cards, { view: "board" })
    expect(await showing(now)).toBe("Day 1")
    await show(now, "board")
    await act(async () => now.open("Late"))
    expect(await showing(now)).toContain("Day 9")
    await click("Next day")
    expect(await showing(now)).toContain("Day 10")
    await show(now, "board")
    await act(async () => now.open("Later"))
    expect(await showing(now)).toContain("Day 12")
    await act(async () => now.open("Idea"))
    expect(await showing(now)).toBe("Day 1")
  })

  it("holds while it shows, whatever opens or moves", async () => {
    const now = middle(cards, { view: "day" }, {}, { activityId: "Late" })
    await settle()
    expect(day()).toContain("Day 9")
    await act(async () => now.open("Later"))
    expect(day()).toContain("Day 9")
    await act(async () => now.set(cards.map((each) => (each.id === "Late" ? { ...each, day: 12 } : each))))
    expect(day()).toContain("Day 9")
  })
})

describe("today in lists of days (parts 6 and 8)", () => {
  /** A list 200px tall whose rows are 28px each. */
  function rowsOf28() {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200)
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(28)
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const day = /^Day (\d+)/.exec(this.textContent ?? "")
      return new DOMRect(0, this.tagName === "SPAN" && day ? Number(day[1]) * 28 : 0, 200, 28)
    })
  }
  // The days scroll in a box of their own, under the one to find a day in.
  const listBox = (row: string) =>
    [...document.body.querySelectorAll<HTMLElement>('[data-slot="popover-content"] [data-slot="scroll-area-viewport"]')].filter((box) => box.textContent?.includes(row)).at(-1)

  it("Jump to a day and Move to day open on it while the trip is on, and at the top before it", async () => {
    rowsOf28()
    middle([card("Tea")], { view: "list" }, { startDate: addDays(today(), -21) })
    await click("Jump to a day")
    await settle()
    expect(listBox("Day 22")!.textContent).toMatch(/Day 22 · [^·]+ · Today/)
    expect(listBox("Day 22")!.scrollTop).toBe(22 * 28 - (200 - 28) / 2)
    await press(document.activeElement!, "Escape")
    await click("Mass select")
    await click("Select Tea")
    await click("1 selected")
    await click("Move to day")
    await settle()
    expect(listBox("Day 22")!.scrollTop).toBe(22 * 28 - (200 - 28) / 2)

    act(() => root.render(null))
    middle([], { view: "list" }, { startDate: addDays(today(), 10) })
    await click("Jump to a day")
    await settle()
    expect(listBox("Day 22")!.scrollTop).toBe(0)
  })

  it("Photos names today and marks every photo of the open activity, never a note's", () => {
    const photo = "https://pictures.example/a.jpg"
    const cards = [card("Tea", { photoUrl: photo }), card("Walk", { photoUrl: photo, day: 2 })]
    draw(
      tripPage(cards, { startDate: today() }, { photos: [{ activityId: "Tea", id: "p2", url: "https://pictures.example/b.jpg", credit: null }] as never }),
      <TripPhotosView activities={cards} jump={null} />,
      { openActivityId: "Tea" }
    )
    expect([...host.querySelectorAll("h3")].map((each) => each.textContent!.includes("Today"))).toEqual([true, false])
    const marked = [...host.querySelectorAll('[aria-current="true"]')].map((each) => each.textContent)
    expect(marked).toEqual(["Tea", "Tea"])
  })
})

describe("Save to Places in the activity's ⋮ (part 9)", () => {
  it("saves an activity nobody has been to, then reads Saved and says why it does nothing", async () => {
    const tea = card("Tea", { day: null })
    draw(tripPage([tea]), <ActivityPanel activityId="Tea" />)
    await click("More for this activity")
    await act(async () => button("Save to Places", document.body.querySelector('[data-slot="popover-content"]')!)!.click())
    expect(saveManyAsPlaces).toHaveBeenCalledWith(["Tea"], expect.anything())
    draw(tripPage([tea], {}, { savedIds: ["Tea"] }), <ActivityPanel key="saved" activityId="Tea" />)
    await click("More for this activity")
    const rows = [...document.body.querySelectorAll('[data-slot="popover-content"] button')].flatMap((row) => row.textContent || [])
    expect(rows).toEqual(["Mark done", "Duplicate", "Saved", "Add tips", "Delete"])
    await click("Saved")
    expect(said()).toBe("This is already in Places.")
  })
})

describe("Budget's By day (part 10)", () => {
  it("names today, and opens on it once, when the block first has a height", async () => {
    const seen: (() => void)[] = []
    vi.stubGlobal("ResizeObserver", class {
      callback: () => void
      constructor(callback: () => void) {
        this.callback = callback
      }
      observe(box: Element) {
        if (box.matches('[data-slot="scroll-area-viewport"]')) seen.push(this.callback)
      }
      unobserve() {}
      disconnect() {
        const at = seen.indexOf(this.callback)
        if (at >= 0) seen.splice(at, 1)
      }
    })
    const height = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0)
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return new DOMRect(0, this.tagName === "DT" ? 616 : 0, 200, 28)
    })
    const start = addDays(today(), -21)
    draw(tripPage([card("Tea", { costCents: 900 })], { days: 30, startDate: start }), <BudgetMoney />)
    const box = host.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!
    const resize = () => act(async () => [...seen].forEach((each) => each()))
    await resize()
    expect(box.scrollTop).toBe(0)
    height.mockReturnValue(200)
    await resize()
    expect(box.scrollTop).toBe(516)
    expect([...host.querySelectorAll("dt")].filter((line) => line.textContent!.endsWith("· Today")).map((line) => line.textContent!.slice(0, 6))).toEqual(["Day 22"])

    // The reader scrolls away and a cost is saved: the list stays.
    box.scrollTop = 40
    draw(tripPage([card("Tea", { costCents: 1200 })], { days: 30, startDate: start }), <BudgetMoney />)
    await resize()
    expect(box.scrollTop).toBe(40)
  })
})

describe("changing a link (part 11)", () => {
  const saved = [
    { label: "Ryokan bookng", url: "https://example.com/ryokan" },
    { label: "Map", url: "https://example.com/map" },
  ]
  const View = LinksBlockView as unknown as React.ComponentType<Record<string, unknown>>
  function Block({ start, onLinks, isEditable = true }: { start: typeof saved; onLinks: (links: typeof saved) => void; isEditable?: boolean }) {
    const [attrs, setAttrs] = React.useState({ links: start })
    const updateAttributes = (next: { links: typeof saved }) => {
      setAttrs(next)
      onLinks(next.links)
    }
    return <View node={{ attrs }} editor={{ isEditable }} selected={false} updateAttributes={updateAttributes} deleteNode={() => {}} />
  }
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>("form input")]
  const submit = () => act(async () => host.querySelector("form")!.requestSubmit())
  async function open(start = saved) {
    const onLinks = vi.fn()
    draw(tripPage([]), <Block start={start} onLinks={onLinks} />)
    await click("Change the links")
    return onLinks
  }

  it("keeps the link's place and its address", async () => {
    const onLinks = await open()
    await click("Change Ryokan bookng")
    expect(boxes().map((box) => box.value)).toEqual(["Ryokan bookng", "https://example.com/ryokan"])
    typeInto(boxes()[0], "Ryokan booking")
    expect(button("Save")).toBeDefined()
    await submit()
    expect(onLinks).toHaveBeenLastCalledWith([{ label: "Ryokan booking", url: "https://example.com/ryokan" }, saved[1]])
    expect(boxes().map((box) => box.value)).toEqual(["", ""])
    expect(button("Add")).toBeDefined()
  })

  it("refuses a wrong address and keeps the old link, and a full block can still be changed", async () => {
    const full = Array.from({ length: 30 }, (_, index) => ({ label: `Link ${index}`, url: `https://example.com/${index}` }))
    const onLinks = await open(full)
    await click("Change Link 4")
    typeInto(boxes()[1], "ramen")
    await submit()
    expect(said()).toBe(TRAVEL_ERRORS.linkNotAddress)
    expect(boxes()[1].getAttribute("aria-invalid")).toBe("true")
    expect(onLinks).not.toHaveBeenCalled()
    typeInto(boxes()[1], "example.com/new")
    await submit()
    expect(onLinks.mock.lastCall![0]).toHaveLength(30)
    expect(onLinks.mock.lastCall![0][4]).toEqual({ label: "Link 4", url: "https://example.com/new" })
  })

  it("empties the boxes on a second click, on Done, and when the link goes", async () => {
    const onLinks = await open()
    await click("Change Map")
    await click("Change Map")
    expect(boxes()[0].value).toBe("")
    await click("Change Map")
    await click("Done")
    await click("Change the links")
    expect(boxes()[0].value).toBe("")
    expect(onLinks).not.toHaveBeenCalled()
    // One above it goes: the boxes still hold Map, and save it where it now is.
    await click("Change Map")
    await click("Remove Ryokan bookng")
    typeInto(boxes()[0], "The map")
    await submit()
    expect(onLinks).toHaveBeenLastCalledWith([{ label: "The map", url: "https://example.com/map" }])
    await click("Change The map")
    await click("Remove The map")
    expect(boxes()[0].value).toBe("")
  })

  it("shows plain links in a note that can't be written in", () => {
    draw(tripPage([]), <Block start={saved} onLinks={() => {}} isEditable={false} />)
    expect([...host.querySelectorAll("a")].map((link) => link.textContent)).toEqual(["Ryokan bookng", "Map"])
    expect(host.querySelector("button")).toBeNull()
  })
})

/** Overview with only these widgets on it. */
async function overview(trips: TripListRow[], ...spots: string[]) {
  act(() =>
    root.render(
      <TooltipProvider>
        <TripsOverview
          trips={trips}
          layout={{ top: { columns: spots.length, spots }, bottom: { columns: 0, spots: [] } } as never}
          onChange={() => {}}
        />
      </TooltipProvider>
    )
  )
  await settle()
}

describe("Overview with no dated trip (part 12)", () => {
  const about = ["next-trip", "must-do", "weather", "holidays", "next-money"]
  const times = (words: string) => text().split(words).length - 1

  it("names the first trip that needs a start date in all five widgets, and asks for no weather", async () => {
    const asked = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no"))
    const undated = [tripRow("Lisbon", { startDate: null, destination: "Lisbon" }), tripRow("Athens", { startDate: null })]
    await overview([...undated, tripRow("Rome", { startDate: "2001-01-01" })], ...about)
    expect(times("Athens needs a start date")).toBe(5)
    expect(text()).not.toContain("No trip coming up")
    expect(asked).not.toHaveBeenCalled()
    await click("Open trip")
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips/$tripId", params: { tripId: "Athens" } })
  })

  it("offers New trip when none is to come, but not with no signal", async () => {
    await overview([tripRow("Rome", { startDate: "2001-01-01" })], ...about)
    expect(times("No trip coming up.")).toBe(5)
    await click("New trip")
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain("Dates are optional")
    act(() => root.render(null))
    services.offline = true
    await overview([], ...about)
    expect(times("No trip coming up.")).toBe(5)
    expect(button("New trip")).toBeUndefined()
  })
})

describe("Year's months (part 13)", () => {
  /** Months 60px wide in a box that shows `wide` of them, moved by what the box has scrolled. */
  function months(wide: number) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      if (this.matches("[data-radix-scroll-area-viewport]")) return new DOMRect(0, 0, wide * 60, 200)
      const at = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(this.textContent ?? "")
      const box = this.closest("[data-radix-scroll-area-viewport]")
      return new DOMRect(at * 60 - (box?.scrollLeft ?? 0), 0, 60, 24)
    })
  }
  const drawYear = () => {
    act(() => root.render(<TooltipProvider><TripsYearView trips={[]} onOpen={() => {}} /></TooltipProvider>))
    return host.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
  }

  it("opens on this month, at January in any other year, and on this month again on the way back", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 12), toFake: ["Date"] })
    try {
      months(6)
      const box = drawYear()
      expect(box.scrollLeft).toBe(660)
      await click("Next year")
      expect(box.scrollLeft).toBe(0)
      await click("2027, back to 2026")
      expect(box.scrollLeft).toBe(660)
    } finally {
      vi.useRealTimers()
    }
  })

  it("moves nothing when every month fits", () => {
    months(12)
    expect(drawYear().scrollLeft).toBe(0)
  })
})

describe("Overview's map between visits (part 14)", () => {
  const map = () => act(() => root.render(<TooltipProvider><TripsMap /></TooltipProvider>))
  const tab = (name: string) =>
    act(async () => {
      const found = [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find((each) => each.textContent === name)!
      found.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
    })
  const pin = (name: string) => ({ tripId: name, name, destination: name, lat: 1, lng: 2 }) as never
  const been = (title: string) => ({ activityId: title, tripId: "t", tripName: "Tokyo", title, lat: 1, lng: 2, rating: null }) as never

  it("starts from the last visit's pins on both tabs, and keeps them over a failed read", async () => {
    services.mapsKey = "key"
    const pins: string[] = []
    window.google = {
      maps: {
        Map: vi.fn(function () { return { fitBounds: () => {}, setCenter: () => {}, setZoom: () => {} } }),
        Marker: vi.fn(function ({ title }: { title: string }) {
          pins.push(title)
          return { addListener: () => {}, setMap: () => pins.splice(pins.indexOf(title), 1), setIcon: () => {}, setZIndex: () => {} }
        }),
        LatLngBounds: vi.fn(function () { return { extend: () => {} } }),
        SymbolPath: { CIRCLE: 0 },
      },
    } as never
    vi.mocked(loadPins).mockRejectedValueOnce(new Error("no"))
    map()
    await settle()
    // Nothing kept yet: the error alone.
    expect(button("Try again")).toBeDefined()
    expect(host.querySelector('[aria-label="Map"]')).toBeNull()
    vi.mocked(loadPins).mockResolvedValueOnce([pin("Rome"), pin("Oslo")])
    await click("Try again")
    await settle()
    expect(pins).toEqual(["Rome, Rome", "Oslo, Oslo"])
    expect(loadVisited).not.toHaveBeenCalled()
    vi.mocked(loadVisited).mockResolvedValueOnce([been("Tea")])
    await tab("Been")
    await settle()
    expect(pins).toEqual(["Tea, Tokyo"])

    // Back on Overview, with both reads still out.
    act(() => root.render(null))
    const second = waiting()
    vi.mocked(loadPins).mockReturnValueOnce(second.promise as never)
    vi.mocked(loadVisited).mockReturnValueOnce(new Promise(() => {}))
    map()
    await settle()
    expect(pins).toEqual(["Tea, Tokyo"])
    await tab("Destinations")
    await settle()
    expect(pins).toEqual(["Rome, Rome", "Oslo, Oslo"])
    expect(text()).not.toContain("Loading")
    await act(async () => second.refuse(new Error("no")))
    expect(pins).toEqual(["Rome, Rome", "Oslo, Oslo"])
    vi.mocked(loadPins).mockResolvedValueOnce([pin("Oslo")])
    await click("Try again")
    await settle()
    expect(pins).toEqual(["Oslo, Oslo"])
    expect(button("Try again")).toBeUndefined()
    delete window.google
  })

  it("shows a small card for a trip's pin, and Open trip on it opens the trip (Travel trips 4, part 14)", async () => {
    services.mapsKey = "key"
    const press = new Map<string, () => void>()
    window.google = {
      maps: {
        Map: vi.fn(function () { return { fitBounds: () => {}, setCenter: () => {}, setZoom: () => {} } }),
        Marker: vi.fn(function ({ title }: { title: string }) {
          return { addListener: (_: string, then: () => void) => press.set(title, then), setMap: () => {}, setIcon: () => {}, setZIndex: () => {} }
        }),
        LatLngBounds: vi.fn(function () { return { extend: () => {} } }),
        SymbolPath: { CIRCLE: 0 },
      },
    } as never
    vi.mocked(loadPins).mockResolvedValueOnce([pin("Rome"), pin("Oslo")])
    map()
    await settle()
    expect(button("Open trip")).toBeUndefined()
    act(() => press.get("Oslo, Oslo")!())
    expect(text()).toContain("Oslo")
    expect(navigate).not.toHaveBeenCalled()
    await click("Open trip")
    expect(navigate).toHaveBeenCalledWith({ to: "/trips/$tripId", params: { tripId: "Oslo" } })
    delete window.google
  })
})

describe("Holidays and Countries (parts 15 and 16)", () => {
  it("drops holidays already past, marks today's, and says when none are left", async () => {
    const holidays = [2, 5, 9].map((day) => ({ day, name: `Holiday ${day}` }))
    const on = async (day: number, list = holidays) => {
      act(() => root.render(null))
      read.weather = { forecast: [], typical: [], holidays: list }
      await overview([tripRow("Tokyo", { days: 12, startDate: addDays(today(), 1 - day) })], "holidays")
    }
    await on(5)
    expect(text()).not.toContain("Holiday 2")
    expect(text()).toMatch(/Holiday 5Day 5 · [^H]*TodayHoliday 9/)
    expect(text().split("Today")).toHaveLength(2)
    await on(10)
    expect(text()).toContain("No more public holidays during Tokyo.")
    await on(-3)
    expect(text()).toMatch(/Holiday 2.*Holiday 5.*Holiday 9/)
    expect(text()).not.toContain("Today")
    await on(5, [])
    expect(text()).toContain("No public holidays during Tokyo.")
  })

  it("lists every city", async () => {
    const cities = Array.from({ length: 20 }, (_, index) => `${String.fromCharCode(65 + index)}ville`)
    vi.mocked(loadTripPlaces).mockResolvedValue(
      cities.map((city) => ({ id: city, tripId: "Tokyo", title: city, done: true, place: { address: `1 Road, ${city}, Japan` } })) as never
    )
    await overview([tripRow("Tokyo")], "countries")
    const line = [...host.querySelectorAll("span")].find((each) => each.textContent === cities.join(", "))!
    expect(line.className).not.toContain("line-clamp")
  })
})

describe("the row after one that leaves (part 18)", () => {
  it("is the one after the last to go, else the one before, never one in a shut fold", () => {
    const order = ["a", "b", "c", "d", "e"]
    const all = new Set(order)
    expect(rowAfter(order, new Set(["b"]), all)).toBe("c")
    expect(rowAfter(order, new Set(["b", "a", "d"]), all)).toBe("e")
    expect(rowAfter(order, new Set(["e"]), all)).toBe("d")
    expect(rowAfter(order, new Set(["b"]), new Set(["a", "b", "e"]))).toBe("e")
    expect(rowAfter(order, new Set(["d", "e"]), new Set(["b", "d", "e"]))).toBe("b")
    expect(rowAfter(order, all, all)).toBeUndefined()
  })
})

/** The Trips table with its trips held here, so a change takes a row away as the server would. */
function tripsTable(start: TripListRow[], search: TripsSearch = {}, shownRight: (id: string | undefined) => void = () => {}) {
  let trips = start
  let now: TripsSearch = search
  let show: React.Dispatch<React.SetStateAction<TripListRow[]>> = () => {}
  const patch = (id: string, change: Partial<TripListRow> | null) => {
    trips = change ? trips.map((trip) => (trip.id === id ? { ...trip, ...change } : trip)) : trips.filter((trip) => trip.id !== id)
  }
  vi.mocked(binTripById).mockImplementation((async (id: string) => patch(id, { deletedAt: "2099-01-01T00:00:00.000Z" })) as never)
  vi.mocked(restoreTripById).mockImplementation((async (id: string) => patch(id, { deletedAt: null })) as never)
  vi.mocked(purgeTripById).mockImplementation((async (id: string) => patch(id, null)) as never)
  vi.mocked(archiveTrip).mockImplementation((async (id: string, archived: boolean) => patch(id, { archived })) as never)
  reload.run = async () => show(trips)
  function Held({ search }: { search: TripsSearch }) {
    const [held, setHeld] = React.useState(start)
    React.useLayoutEffect(() => {
      show = setHeld
    }, [])
    return (
      <TripsTableSection
        trips={held}
        search={search}
        frame={(panels) => {
          shownRight(panels.showRightFor)
          return <>{panels.middle}{panels.windows}</>
        }}
      />
    )
  }
  inAddress(search, (address) => {
    now = address
    return <Held search={address} />
  })
  return { search: () => now }
}
const rowOf = (name: string) =>
  [...host.querySelectorAll("tr")].find((each) => each.querySelector("[data-row-name]")?.textContent?.includes(name))!
const names = () => [...host.querySelectorAll("[data-row-name]")].map((each) => each.textContent)
/** The menu item, under the pointer. */
const item = (name: string) => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === name)
const menu = () => [...document.body.querySelectorAll('[role="menuitem"]')].map((each) => each.textContent)
async function rightClick(name: string, pick?: string) {
  await act(async () => void rowOf(name).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 40, clientY: 60 })))
  await settle()
  if (!pick) return
  await act(async () => item(pick)!.click())
  await settle()
}

describe("the Trips table opens the next trip (part 18)", () => {
  const four = (patch: (index: number) => Partial<TripListRow> = () => ({})) =>
    ["Ankara", "Bergen", "Cadiz", "Delhi"].map((name, index) => tripRow(name, { startDate: `2099-01-1${index}`, ...patch(index) }))

  it("after Delete and Archive, and the one before when the last goes", async () => {
    const right: (string | undefined)[] = []
    const at = tripsTable(four(), { open: "Bergen" }, (id) => right.push(id))
    await rightClick("Bergen", "Delete")
    expect(at.search().open).toBe("Cadiz")
    expect(names()).toEqual(["Ankara", "Cadiz", "Delhi"])
    // On a phone the list stays in front.
    expect(new Set(right)).toEqual(new Set([undefined]))
    await rightClick("Cadiz", "Archive")
    expect(at.search().open).toBe("Delhi")
    await rightClick("Delhi", "Delete")
    expect(at.search().open).toBe("Ankara")
  })

  it("after Put back and Delete for good in the Bin, and Bring back in Archived", async () => {
    const at = tripsTable(four((index) => ({ deletedAt: `2099-02-0${9 - index}T00:00:00.000Z` })), { show: "bin", open: "Bergen" })
    await rightClick("Bergen", "Put back")
    expect(at.search().open).toBe("Cadiz")
    await rightClick("Cadiz", "Delete for good")
    await click("Delete for good")
    await settle()
    expect(at.search().open).toBe("Delhi")
    act(() => root.render(null))
    const archived = tripsTable(four(() => ({ archived: true })), { show: "archived", open: "Ankara" })
    await rightClick("Ankara", "Bring back")
    expect(archived.search().open).toBe("Bergen")
  })

  it("after the last of the ticked ones, only when the open one is among them, and not at all when refused", async () => {
    const at = tripsTable(four(), { open: "Ankara" })
    await click("Mass select")
    const tick = (name: string) => act(async () => rowOf(name).querySelector<HTMLElement>('[role="checkbox"]')!.click())
    await tick("Ankara")
    await tick("Cadiz")
    await press(button("2 selected")!, "Enter")
    await click("2 selected")
    await click("Delete")
    await settle()
    expect(at.search().open).toBe("Delhi")
    await rightClick("Bergen", "Delete")
    expect(at.search().open).toBe("Delhi")
    act(() => root.render(null))
    const refused = tripsTable(four(), { open: "Bergen" })
    vi.mocked(binTripById).mockRejectedValue(new Error("no"))
    await rightClick("Bergen", "Delete")
    expect(refused.search().open).toBe("Bergen")
    expect(said()).toBeDefined()
  })
})

describe("the order Trips' tabs start in (part 20)", () => {
  const trips = [
    tripRow("Old", { startDate: "2020-03-01" }),
    tripRow("New", { startDate: "2020-09-01" }),
    tripRow("Older", { startDate: "2019-05-01" }),
    tripRow("First gone", { deletedAt: "2099-01-01T00:00:00.000Z", startDate: "2099-01-01" }),
    tripRow("Just gone", { deletedAt: "2099-01-05T00:00:00.000Z", startDate: "2099-06-01" }),
    tripRow("Soon", { startDate: "2099-01-02" }),
    tripRow("Later", { startDate: "2099-03-02" }),
  ]
  const heading = (label: string) => [...host.querySelectorAll("th")].find((each) => each.textContent?.includes(label))!
  const sortBy = (label: string) => act(async () => heading(label).querySelector("button")!.click())

  it("is the latest trip on Past, the last deleted in the Bin, and the soonest on Upcoming", async () => {
    tripsTable(trips, { show: "past" })
    expect(names()).toEqual(["New", "Old", "Older"])
    act(() => root.render(null))
    tripsTable(trips)
    expect(names()).toEqual(["Soon", "Later"])
    act(() => root.render(null))
    const bin = tripsTable(trips, { show: "bin" })
    expect(names()).toEqual(["Just gone", "First gone"])
    expect(host.querySelector('th[aria-sort="ascending"], th[aria-sort="descending"]')).toBeNull()
    await sortBy("Dates")
    expect(names()).toEqual(["First gone", "Just gone"])
    expect(bin.search()).toMatchObject({ order: "start", direction: "asc" })
    await sortBy("Dates")
    expect(names()).toEqual(["Just gone", "First gone"])
    expect(bin.search()).toMatchObject({ order: "start", direction: "desc" })
  })

  it("sorts Past both ways", async () => {
    tripsTable(trips, { show: "past" })
    await sortBy("Dates")
    expect(names()).toEqual(["Old", "New", "Older"])
    await sortBy("Dates")
    expect(names()).toEqual(["New", "Old", "Older"])
  })
})

describe("the trip in the right panel (parts 19 and 21)", () => {
  const pageOf = (name: string, title = `${name} tea`) =>
    ({ ...tripPage([card(title)], { id: name, name }) }) as TripPage
  const show = (row: TripListRow) =>
    act(async () => root.render(<TooltipProvider><TripRecord key={row.id} trip={row} actions={[]} /></TooltipProvider>))
  const nameBox = () => host.querySelector<HTMLInputElement>('h2 input[aria-label="Name"]')

  it("shows a trip opened before at once, and the new read once it lands", async () => {
    vi.mocked(loadTrip).mockImplementation((async (id: string) => pageOf(id)) as never)
    await show(tripRow("Tokyo"))
    await show(tripRow("Paris"))
    let land!: (page: TripPage) => void
    vi.mocked(loadTrip).mockReturnValueOnce(new Promise((resolve) => (land = resolve)) as never)
    await show(tripRow("Tokyo"))
    expect(text()).not.toContain("Loading the trip")
    expect(text()).toContain("Itinerary")
    await act(async () => land(pageOf("Tokyo Two")))
    expect(nameBox()!.value).toBe("Tokyo Two")
    // A failed read says so, over what is already there.
    vi.mocked(loadTrip).mockRejectedValueOnce(new Error("no"))
    await show(tripRow("Paris"))
    expect(button("Try again")).toBeDefined()
    expect(text()).toContain("Itinerary")
  })

  it("shows only Details in the Bin, and the cards again once put back", async () => {
    vi.mocked(loadTrip).mockImplementation((async (id: string) => pageOf(id)) as never)
    await show(tripRow("Rome"))
    await show(tripRow("Rome", { deletedAt: "2099-01-01T00:00:00.000Z" }))
    expect(text()).not.toContain("Itinerary")
    expect(nameBox()).toBeNull()
    act(() => root.render(null))
    await show(tripRow("Rome", { deletedAt: "2099-01-01T00:00:00.000Z" }))
    expect(text()).not.toContain("Itinerary")
    await show(tripRow("Rome"))
    expect(text()).toContain("Itinerary")
  })

  it("renames the trip in its header, keeps a refused name, and is plain text with no signal or until it is read", async () => {
    let name = "Lima"
    vi.mocked(loadTrip).mockImplementation((async () => ({ ...pageOf("Lima"), trip: { ...pageOf("Lima").trip, name } })) as never)
    vi.mocked(saveTrip).mockImplementation((async (patch: { name: string }) => void (name = patch.name)) as never)
    await show(tripRow("Lima"))
    const type = async (words: string) => {
      act(() => nameBox()!.focus())
      typeInto(nameBox()!, words)
      await act(async () => nameBox()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
      await settle()
    }
    await type("Cusco")
    expect(saveTrip).toHaveBeenLastCalledWith({ tripId: "Lima", name: "Cusco" })
    expect(nameBox()!.value).toBe("Cusco")
    await type("")
    expect(nameBox()!.value).toBe("Cusco")
    expect(saveTrip).toHaveBeenCalledTimes(1)
    vi.mocked(saveTrip).mockRejectedValueOnce(new Error("no"))
    await type("Quito")
    expect(nameBox()!.value).toBe("Quito")
    expect(said()).toBeDefined()
    act(() => root.render(null))
    services.offline = true
    await show(tripRow("Lima"))
    expect(nameBox()).toBeNull()
    services.offline = false
    act(() => root.render(null))
    vi.mocked(loadTrip).mockReturnValueOnce(new Promise(() => {}) as never)
    await show(tripRow("Unread"))
    expect(nameBox()).toBeNull()
    expect(host.querySelector("h2")!.textContent).toBe("Unread")
  })
})

/** Places with its lists held here, so a change takes a row away as the server would. */
async function placesSection(
  start: { saved?: object[]; cards?: object[]; trips?: TripListRow[] },
  search: Omit<TripsSearch, "section"> = {}
) {
  let saved = (start.saved ?? []) as { id: string; deletedAt: string | null }[]
  vi.mocked(loadSavedPlaces).mockImplementation((async (input?: { inBin?: boolean }) =>
    saved.filter((place) => Boolean(place.deletedAt) === Boolean(input?.inBin))) as never)
  vi.mocked(loadTripPlaces).mockResolvedValue((start.cards ?? []) as never)
  vi.mocked(changeSavedPlaceList).mockImplementation((async (ids: string[], how: string) => {
    saved =
      how === "purge"
        ? saved.filter((place) => !ids.includes(place.id))
        : saved.map((place) => (ids.includes(place.id) ? { ...place, deletedAt: how === "bin" ? "2099-01-01T00:00:00.000Z" : null } : place))
    return { done: ids, skipped: [] }
  }) as never)
  let now: TripsSearch = {}
  // Drawn twice, since Places starts from the lists it last read and those are the test before's.
  for (const _visit of [1, 2]) {
    act(() => root.render(null))
    inAddress<TripsSearch>({ section: "places", ...search }, (address) => {
      now = address
      return (
        <PlacesSection
          trips={start.trips ?? []}
          search={address}
          frame={(panels) => <>{panels.middle}<aside>{panels.right?.content}</aside>{panels.windows}</>}
          onSavedCount={() => {}}
        />
      )
    })
    await settle()
  }
  return { search: () => now }
}
const spot = { name: "Ichiran", address: "Shibuya, Tokyo, Japan", lat: 35, lng: 139, placeId: "ichiran" }
const visit = (title: string, patch: object = {}) => ({
  ...savedPlace(title), tripId: "t", tripName: "Tokyo", tripStart: null, day: 1, done: true, goAgain: false, rating: null, ...patch,
})
beforeEach(() => void vi.mocked(getActivityTypes).mockResolvedValue(types))

describe("Places opens the next place (part 18)", () => {
  const three = (patch: object = {}) => ["Aoi", "Banya", "Chano"].map((title) => savedPlace(title, patch))

  it("after Delete, and after Put back and Delete for good in the Bin", async () => {
    const at = await placesSection({ saved: three() }, { open: "Banya" })
    await rightClick("Banya", "Delete")
    expect(at.search().open).toBe("Chano")
    expect(names()).toEqual(["Aoi", "Chano"])
    await rightClick("Chano", "Delete")
    expect(at.search().open).toBe("Aoi")
    act(() => root.render(null))
    const bin = await placesSection({ saved: three({ deletedAt: "2099-01-01T00:00:00.000Z" }) }, { tab: "bin", open: "Aoi" })
    await rightClick("Aoi", "Put back")
    expect(bin.search().open).toBe("Banya")
    await rightClick("Banya", "Delete for good")
    await act(async () => button("Delete for good", document.body.querySelector('[role="alertdialog"], [role="dialog"]')!)!.click())
    await settle()
    expect(bin.search().open).toBe("Chano")
  })

  it("after unticking Been here on Been and Would go again on Go again, and not on a tab that keeps the place", async () => {
    const been = await placesSection({ saved: three({ been: true }) }, { tab: "been", open: "Banya" })
    const untick = (id: string) => act(async () => document.getElementById(id)!.click())
    await untick("saved-Banya-been")
    expect(been.search().open).toBe("Chano")
    act(() => root.render(null))
    const saved = await placesSection({ saved: three({ been: true }) }, { open: "Banya" })
    await untick("saved-Banya-been")
    expect(saved.search().open).toBe("Banya")
    act(() => root.render(null))
    const cards = [visit("Dango", { goAgain: true }), visit("Edo", { goAgain: true }), visit("Fugu", { goAgain: true })]
    const again = await placesSection({ cards }, { tab: "again", open: "Edo" })
    await untick("go-again-Edo")
    expect(names()).toEqual(["Dango", "Fugu"])
    expect(again.search().open).toBe("Fugu")
  })
})

/** Opens a line of the picked place's details, or shuts it. */
const openLine = async (name: string) => {
  const lines = [...host.querySelectorAll<HTMLElement>('[class*="@container/details"] > *')]
  const found = lines.find((each) => each.textContent?.startsWith(name))!
  await act(async () => (found.querySelector("button") ?? found).click())
  await settle()
}

describe("a place's one photo (Travel features 11, part 1)", () => {
  const photo = "https://images.unsplash.com/a.jpg"
  const credit = { name: "Ana", profileUrl: "https://unsplash.com/@ana", photoPageUrl: "https://unsplash.com/photos/a" }
  const openMenu = async () => {
    await press(button("Change the photo") ?? button("Add a photo")!, "Enter")
    await settle()
  }

  it("offers Upload, Unsplash and Delete, and shows whose it is", async () => {
    services.unsplash = true
    await placesSection({ saved: [savedPlace("Tea", { photoUrl: photo, photoCredit: credit })] })
    // Once, with no copy behind the header.
    expect(host.querySelectorAll(`aside img[src="${photo}"]`)).toHaveLength(1)
    expect(host.querySelector("aside")!.textContent).toContain("Photo by Ana on Unsplash")
    await openMenu()
    expect(menu()).toEqual(["Upload", "Unsplash", "Delete"])
    await act(async () => item("Delete")!.click())
    await settle()
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Tea", photoUrl: null, photoCredit: null })
    expect(host.querySelector("aside")!.textContent).not.toContain("Photo by Ana")
    await openMenu()
    expect(menu()).toEqual(["Upload", "Unsplash"])
  })

  it("leaves Unsplash out with no key, and only shows the photo of a place from a trip", async () => {
    await placesSection({ saved: [savedPlace("Tea", { photoUrl: photo })] })
    await openMenu()
    expect(menu()).toEqual(["Upload", "Delete"])
    act(() => root.render(null))
    await placesSection({ saved: [savedPlace("Tea")] })
    await openMenu()
    expect(menu()).toEqual([])
    act(() => root.render(null))
    await placesSection({ cards: [visit("Dango", { photoUrl: photo, photoCredit: credit })] }, { tab: "been" })
    expect(host.querySelector(`aside img[src="${photo}"]`)).not.toBeNull()
    expect(host.querySelector("aside")!.textContent).toContain("Photo by Ana on Unsplash")
    expect(button("Change the photo")).toBeUndefined()
  })
})

describe("a saved place's name in its header (part 22)", () => {
  const box = () => host.querySelector<HTMLInputElement>('aside input[aria-label="Name"]')

  it("renames the place and its row, and Escape and a refusal keep the old one", async () => {
    await placesSection({ saved: [savedPlace("Ichiran")] })
    expect(field("saved-Ichiran-name")).toBeNull()
    await click("Rename Ichiran")
    typeInto(box()!, "Ichiran Shibuya")
    await press(box()!, "Escape")
    expect(editSavedPlace).not.toHaveBeenCalled()
    vi.mocked(editSavedPlace).mockRejectedValueOnce(new Error("no"))
    await click("Rename Ichiran")
    typeInto(box()!, "Ichiran Shibuya")
    await press(box()!, "Enter")
    await settle()
    expect(said()).toBeDefined()
    expect(box()!.value).toBe("Ichiran Shibuya")
    expect(names()).toEqual(["Ichiran"])
    await press(box()!, "Enter")
    await settle()
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Ichiran", title: "Ichiran Shibuya" })
    expect(names()).toEqual(["Ichiran Shibuya"])
    expect(button("Rename Ichiran Shibuya")).toBeDefined()
  })

  it("is plain text in the Bin, with no signal and for a place from a trip", async () => {
    await placesSection({ saved: [savedPlace("Gone", { deletedAt: "2099-01-01T00:00:00.000Z" })] }, { tab: "bin" })
    expect(host.querySelector("aside h2")!.textContent).toBe("Gone")
    expect(button("Rename Gone")).toBeUndefined()
    act(() => root.render(null))
    await placesSection({ cards: [visit("Tea")] }, { tab: "been" })
    expect(button("Rename Tea")).toBeUndefined()
    act(() => root.render(null))
    services.offline = true
    await placesSection({ saved: [savedPlace("Ichiran")] })
    expect(host.querySelector("aside h2")!.textContent).toBe("Ichiran")
    expect(button("Rename Ichiran")).toBeUndefined()
  })

})

describe("right-click in Places (part 23)", () => {
  const trips = [tripRow("Paris", { startDate: "2099-01-10" }), tripRow("Rome", { startDate: "2099-02-10" })]

  it("offers what each place's right panel does", async () => {
    const opened = vi.spyOn(window, "open").mockReturnValue(null)
    const cards = [visit("Again", { place: spot, goAgain: true }), visit("Once", { place: { ...spot, name: "Once", placeId: "once" } }), visit("Bare")]
    const saved = [savedPlace("Louvre", { place: { ...spot, name: "Louvre", placeId: "louvre" }, been: true }), savedPlace("Typed")]
    await placesSection({ cards, saved, trips }, { tab: "been" })
    await rightClick("Again")
    expect(menu()).toEqual(["Google Maps", "Copy address", "Add to a trip"])
    await act(async () => item("Google Maps")!.click())
    expect(opened.mock.calls[0][0]).toContain("query_place_id=ichiran")
    await rightClick("Once")
    expect(menu()).toEqual(["Google Maps", "Copy address"])
    await press(item("Google Maps")!, "Escape")
    await rightClick("Louvre")
    expect(menu()).toEqual(["Google Maps", "Copy address", "Add to a trip", "Delete"])
    await press(item("Delete")!, "Escape")
    // Nothing to offer opens no empty menu.
    await rightClick("Bare")
    expect(menu()).toEqual([])
    act(() => root.render(null))
    await placesSection({ cards, saved, trips })
    await rightClick("Typed")
    expect(menu()).toEqual(["Mass select", "Add to a trip", "Delete"])
    act(() => root.render(null))
    services.offline = true
    await placesSection({ cards, saved, trips })
    await rightClick("Louvre")
    expect(menu()).toEqual(["Google Maps", "Copy address"])
    await press(item("Google Maps")!, "Escape")
    await rightClick("Typed")
    expect(menu()).toEqual([])
  })

  it("Add to a trip opens the panel's own box, and adds the place clicked", async () => {
    await placesSection({ cards: [visit("Tea", { goAgain: true }), visit("Sake", { goAgain: true })], trips }, { tab: "again", open: "Tea" })
    await rightClick("Sake", "Add to a trip")
    // The menu goes as the box comes. Left behind, it took the focus back in a real browser and shut the box.
    expect(menu()).toEqual([])
    expect(field("add-to-trip-trip").textContent).toBe("Paris")
    await sendForm()
    expect(addGoAgain).toHaveBeenLastCalledWith("Paris", "Sake", { day: null, startTime: null, nights: null, mustDo: false, city: null })
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips/$tripId", params: { tripId: "Paris" }, search: { open: "copy" } })
    expect(field("add-to-trip-trip")).toBeNull()
  })
})

describe("Add to a trip starts on the last trip added to (part 25)", () => {
  const trips = [tripRow("Paris", { startDate: "2099-01-10" }), tripRow("Rome", { startDate: "2099-02-10" })]
  const startsOn = async (list = trips) => {
    act(() => root.render(null))
    await placesSection({ saved: [savedPlace("Tea"), savedPlace("Sake")], trips: list })
    await click("Add to a trip")
    return field("add-to-trip-trip").textContent
  }
  const pickTrip = async (name: string) => {
    await press(field("add-to-trip-trip"), "Enter")
    await settle()
    const option = options().find((each) => each.textContent!.startsWith(name))!
    act(() => option.focus())
    await press(option, "Enter")
    await settle()
  }

  it("only once an add has worked, and never on a trip that is over or gone", async () => {
    expect(await startsOn()).toBe("Paris")
    await pickTrip("Rome")
    expect(await startsOn()).toBe("Paris")
    await pickTrip("Rome")
    vi.mocked(addSavedPlace).mockRejectedValueOnce(new Error("no"))
    await sendForm()
    expect(await startsOn()).toBe("Paris")
    await pickTrip("Rome")
    await sendForm()
    expect(await startsOn()).toBe("Rome")
    expect(field("add-to-trip-day").textContent).toBe("Ideas")
    expect(await startsOn([trips[0], tripRow("Rome", { startDate: "2001-01-01" })])).toBe("Paris")
    expect(await startsOn([trips[0], tripRow("Rome", { archived: true })])).toBe("Paris")
    expect(await startsOn([trips[0]])).toBe("Paris")
  })

  it("opens the trip all the same when the browser's storage is full", async () => {
    await placesSection({ saved: [savedPlace("Tea")], trips })
    await click("Add to a trip")
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full")
    })
    await sendForm()
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips/$tripId", params: { tripId: "Paris" }, search: { open: "copy" } })
    expect(field("add-to-trip-trip")).toBeNull()
  })

  it("the same for the ones ticked", async () => {
    window.localStorage.setItem("travel-add-to-trip", "Rome")
    await placesSection({ saved: [savedPlace("Tea"), savedPlace("Sake")], trips })
    await click("Mass select")
    await act(async () => rowOf("Tea").querySelector<HTMLElement>('[role="checkbox"]')!.click())
    await click("1 selected")
    await act(async () => button("Add to a trip", document.body.querySelector('[data-slot="popover-content"]')!)!.click())
    expect(field("add-many-to-trip-trip").textContent).toBe("Rome")
    await sendForm()
    expect(addSavedPlace).toHaveBeenCalledWith("Rome", "Tea", { day: null, startTime: null, nights: null, mustDo: false, city: null })
  })
})

describe("Places' types (part 26)", () => {
  const saved = () => [
    savedPlace("Tea", { typeId: types[2].id }), savedPlace("Gone type", { typeId: "removed" }), savedPlace("Bare"),
  ]
  const typeOf = (name: string) => rowOf(name).querySelectorAll("td")[2].textContent
  const folds = () => [...host.querySelectorAll('tbody tr[class*="group/table-group"] td[colspan]')].map((cell) => cell.textContent)

  it("are blank and ungrouped when the read fails, which says so, and right once it lands", async () => {
    // Read once per tab of the browser, so this starts from none kept.
    vi.resetModules()
    vi.mocked(getActivityTypes).mockRejectedValueOnce(new Error("no"))
    const { PlacesSection: Fresh } = await import("@/components/travel/places-section")
    vi.mocked(loadSavedPlaces).mockImplementation((async (input?: { inBin?: boolean }) => (input?.inBin ? [] : saved())) as never)
    inAddress<TripsSearch>({ section: "places", group: "type" }, (now) => (
      <Fresh trips={[]} search={now} frame={(panels) => <>{panels.middle}</>} onSavedCount={() => {}} />
    ))
    await settle()
    expect(names()).toEqual(["Tea", "Gone type", "Bare"])
    expect(folds()).toEqual([])
    expect(["Tea", "Gone type", "Bare"].map(typeOf)).toEqual(["", "", ""])
    await click("Try again")
    await settle()
    expect(button("Try again")).toBeUndefined()
    expect(["Tea", "Gone type", "Bare"].map(typeOf)).toEqual([types[2].name, "Other", "None"])
    expect(folds()).toHaveLength(3)
  })
})

describe("a Google place's photo (part 24)", () => {
  const details = {
    place: { ...spot }, openingHours: null, website: null, phone: null, photoName: "places/ichiran/photos/1",
  }
  async function pickPlace(id: string) {
    vi.mocked(searchPlaces).mockResolvedValue([{ placeId: "ichiran", name: "Ichiran", address: "Shibuya" }] as never)
    vi.mocked(loadPlaceDetails).mockResolvedValue(details as never)
    act(() => field(id).focus())
    typeInto(field(id), "Ichiran")
    await settle(400)
    await act(async () => options()[0].dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true })))
    await act(async () => options()[0]?.click())
    await settle()
  }

  it("fills a new place once it is made, and a typed name asks for none", async () => {
    services.google = true
    await placesSection({ saved: [savedPlace("Tea")] })
    await click("New place")
    await pickPlace("new-place-name")
    await click("Create place")
    await settle()
    expect(makeSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ title: "Ichiran" }))
    expect(fillSavedPhoto).toHaveBeenCalledWith("new-place", "places/ichiran/photos/1")
    vi.mocked(fillSavedPhoto).mockClear()
    await click("New place")
    typeInto(field("new-place-name"), "Corner cafe")
    await act(async () => void field("new-place-name").dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    await click("Create place")
    await settle()
    expect(makeSavedPlace).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Corner cafe" }))
    expect(fillSavedPhoto).not.toHaveBeenCalled()
  })

  it("fills a saved place when its place is changed, and never over a picture it has", async () => {
    services.google = true
    const saved = [savedPlace("Tea"), savedPlace("Mine", { photoUrl: "https://media.example/mine.jpg" })]
    await placesSection({ saved }, { open: "Tea" })
    const picture = () => host.querySelector<HTMLImageElement>('aside img[src*="media.example"]')?.getAttribute("src")
    await openLine("Address")
    await pickPlace("saved-Tea-place")
    expect(editSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ savedPlaceId: "Tea", place: spot }))
    expect(fillSavedPhoto).toHaveBeenCalledWith("Tea", "places/ichiran/photos/1")
    expect(picture()).toBe("https://media.example/google.jpg")
    vi.mocked(fillSavedPhoto).mockClear()
    await placesSection({ saved }, { open: "Mine" })
    await openLine("Address")
    await pickPlace("saved-Mine-place")
    expect(editSavedPlace).toHaveBeenLastCalledWith(expect.objectContaining({ savedPlaceId: "Mine", place: spot }))
    expect(fillSavedPhoto).not.toHaveBeenCalled()
    expect(picture()).toBe("https://media.example/mine.jpg")
  })

  it("lands on the place in the panel after its Address box is shut", async () => {
    services.google = true
    let land = (_: { photoUrl: string | null }) => {}
    vi.mocked(fillSavedPhoto).mockImplementationOnce(() => new Promise((done) => { land = done as never }))
    await placesSection({ saved: [savedPlace("Tea")] })
    await openLine("Address")
    await pickPlace("saved-Tea-place")
    await openLine("Address")
    expect(field("saved-Tea-place")).toBeNull()
    expect(button("Add a photo")).toBeDefined()
    await act(async () => land({ photoUrl: "https://media.example/google.jpg" }))
    expect(host.querySelector('aside img[src="https://media.example/google.jpg"]')).not.toBeNull()
  })

  it("lands on its own place once another is open, and never over a picture added while it came", async () => {
    services.google = true
    let land = (_: { photoUrl: string | null }) => {}
    const slow = () => vi.mocked(fillSavedPhoto).mockImplementationOnce(() => new Promise((done) => { land = done as never }))
    const changes: unknown[] = []
    const place = savedPlace("Tea") as never
    slow()
    draw(tripPage([]), <SavedPlaceDetails place={place} types={types} onChange={(id, change) => changes.push([id, change])} />)
    await openLine("Address")
    await pickPlace("saved-Tea-place")
    changes.length = 0
    act(() => root.render(null))
    await act(async () => land({ photoUrl: "https://media.example/google.jpg" }))
    // The picture alone, so whatever else changed since then stays.
    expect(changes).toEqual([["Tea", { photoUrl: "https://media.example/google.jpg", photoCredit: null }]])
    changes.length = 0
    slow()
    draw(tripPage([]), <SavedPlaceDetails place={place} types={types} onChange={(id, change) => changes.push([id, change])} />)
    await openLine("Address")
    await pickPlace("saved-Tea-place")
    changes.length = 0
    draw(tripPage([]), <SavedPlaceDetails place={{ ...(place as object), photoUrl: "https://media.example/mine.jpg" } as never} types={types} onChange={(id, change) => changes.push([id, change])} />)
    await act(async () => land({ photoUrl: "https://media.example/google.jpg" }))
    expect(changes).toEqual([])
  })

  it("fills a pasted booking's activity, says nothing when it won't come, and skips a place already on the trip", async () => {
    services.google = true
    vi.mocked(readBooking).mockResolvedValue({
      title: "Dinner", typeId: null, day: 1, startTime: null, nights: null, placeName: "Ramen", address: "Tokyo", cost: null, costCents: null, notes: [],
    } as never)
    const refresh = vi.fn(async () => {})
    const book = async () => {
      act(() => root.render(null))
      draw(
        tripPage([]),
        <PasteBooking open onClose={() => {}} tripId="trip-1" days={3} startDate={null} today={null} types={types} currency="JPY" onCreated={() => {}} />,
        { refresh }
      )
      typeInto(field("paste-booking-email"), "Your table")
      await click("Read email")
      await settle()
      const place = [...document.body.querySelectorAll<HTMLInputElement>('input[id*="place"]')][0]
      await pickPlace(place.id)
      await click("Create activity")
      await settle()
    }
    await book()
    expect(fillPlacePhoto).toHaveBeenCalledWith("made", "places/ichiran/photos/1")
    expect(refresh).toHaveBeenCalledTimes(1)
    vi.mocked(fillPlacePhoto).mockRejectedValueOnce(new Error("no"))
    vi.mocked(toast.error).mockClear()
    await book()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(toast.error).not.toHaveBeenCalled()
    vi.mocked(fillPlacePhoto).mockClear()
    const { saveActivity } = await import("@/lib/api/travel/trips")
    vi.mocked(saveActivity).mockRejectedValueOnce(new Error("Ichiran is already on Day 2."))
    await book()
    expect(said()).toBe("Ichiran is already on Day 2.")
    expect(fillPlacePhoto).not.toHaveBeenCalled()
  })
})

it("Quick notes is a card that folds, and Add tips opens it", async () => {
  const notes = (writing: boolean) => act(() => root.render(<TooltipProvider><RecordNotes writing={writing}>Bring cash</RecordNotes></TooltipProvider>))
  notes(false)
  expect(text()).toContain("Bring cash")
  await click("Quick notes")
  expect(text()).not.toContain("Bring cash")
  notes(true)
  await settle()
  expect(text()).toContain("Bring cash")
})

describe("a new type's colour (part 28)", () => {
  it("is one no type has, then the one used least", () => {
    let held = DEFAULT_TYPES.map(({ color }) => ({ color: color as string }))
    const made = [0, 1, 2].map(() => {
      const color = nextTypeColor(held)
      held = [...held, { color }]
      return color
    })
    expect(new Set([...DEFAULT_TYPES.map((type) => type.color), ...made]).size).toBe(TYPE_COLORS.length)
    expect(nextTypeColor([...TYPE_COLORS.map((color) => ({ color })), { color: "slate" }])).toBe("red")
  })

  it("is what Add type asks for", async () => {
    vi.mocked(addActivityType).mockResolvedValue({ ...types[0], id: "new", name: "New type", builtin: null } as never)
    act(() => root.render(<TypesMenu />))
    await showTypes()
    await settle()
    await click("Add type")
    expect(addActivityType).toHaveBeenCalledWith({ name: "New type", icon: "star", color: nextTypeColor(DEFAULT_TYPES) })
  })
})

describe("the trip's tabs in Travel trips 4", () => {
  const photo = "https://pictures.example/a.jpg"
  const withPhotos = ["Tea", "Walk", "Temple"].map((title, index) => card(title, { photoUrl: photo, day: index < 2 ? 1 : 2 }))

  it("the arrow keys go from photo to photo, through every day", () => {
    draw(tripPage(withPhotos), <TripPhotosView activities={withPhotos} jump={null} />)
    const pictures = [...host.querySelectorAll<HTMLElement>("[data-picture]")]
    act(() => pictures[1].focus())
    act(() => void pictures[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
    expect(document.activeElement).toBe(pictures[2])
    act(() => void pictures[2].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
    expect(document.activeElement).toBe(pictures[2])
  })

  it("Show beside what the filter hides clears the filter, on Day, Map and Photos", async () => {
    const cards = [card("Tea", { photoUrl: photo }), card("Walk", { photoUrl: photo })]
    for (const view of ["day", "map", "photos"] as const) {
      act(() => root.render(null))
      const now = middle(cards, { view, q: "tea" }, { days: 1 })
      await settle()
      expect(text()).toContain("1 hidden by the filter")
      await click("Show everything the filter hides")
      expect(now.search.q).toBeUndefined()
      expect(text()).not.toContain("hidden by the filter")
    }
  })

  it("a day on the List has the Board's +, and a description written there saves", async () => {
    middle([card("Tea")], { view: "list" }, { days: 1 })
    await click("Add to Day 1")
    await click("Add a description")
    const box = document.body.querySelector<HTMLInputElement>('input[aria-label="Day 1\'s description"]')!
    typeInto(box, "Old town")
    await click("Save")
    await settle()
    expect(saveDayInfo).toHaveBeenCalledWith({ tripId: "trip-1", day: 1, note: "Old town" })
  })
})
