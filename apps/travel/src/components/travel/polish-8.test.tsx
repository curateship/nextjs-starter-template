// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityDetails } from "@/components/travel/activity-details"
import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import { GoogleMap } from "@/components/travel/google-map"
import { NewTrip } from "@/components/travel/new-trip"
import { NoteCardPicker } from "@/components/travel/note-card-picker"
import { PlacesSection } from "@/components/travel/places-section"
import { RateTrip } from "@/components/travel/rate-trip"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { ZoneChoices } from "@/components/travel/time-zone-select"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripMapView } from "@/components/travel/trip-map-view"
import { TripsOverview } from "@/components/travel/trips-overview"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import { typesChanged } from "@/components/travel/use-types-round"
import { addTripDays } from "@/lib/api/travel/days"
import { loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { binTripById, saveTrip, type Activity, type TripListRow, type TripPage } from "@/lib/api/travel/trips"
import { loadTripsOverviewFigures } from "@/lib/api/travel/trips-dashboard"
import { getActivityTypes } from "@/lib/api/travel/types"
import { NO_CITY } from "@/lib/travel/city"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { addDays, formatTripDates, todayIn } from "@/lib/travel/dates"
import type { LandOn } from "@/lib/travel/landing"
import { hiddenPastKey, pinnedIdeasKey } from "@/lib/travel/panel-keys"
import type { TripSearch } from "@/lib/travel/trip-search"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel polish 8 (Tyler's picks of 27 Dec 2026): the parts that change what a screen does. */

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
}))
vi.mock("@/lib/api/travel/booking-email", () => ({ readBooking: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(), replaceCalendarLink: vi.fn() }))
vi.mock("@/lib/api/travel/google-use", () => ({ getGoogleUse: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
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
vi.mock("@/components/travel/use-is-admin", () => ({ useIsAdmin: () => person.admin }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => services.offline }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
const navigate = vi.hoisted(() => vi.fn())
/** What reading the page again does, for a test that holds a list the server would change. */
const reload = vi.hoisted(() => ({ run: async () => {} }))
vi.mock("@/lib/api/travel/activity-photos", () => ({ saveActivityPhotos: vi.fn(async () => undefined) }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children, ...to }: { children?: React.ReactNode }) => <a data-link={JSON.stringify(to)}>{children}</a>,
  createLink: () => ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: () => reload.run() }),
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

/** The next trip's weather, for Overview's Weather and Holidays; null reads it as the app does. */
const read = vi.hoisted(() => ({ weather: null as object | null }))
const retry = vi.hoisted(() => vi.fn())
const person = vi.hoisted(() => ({ admin: false }))
vi.mock("@/components/travel/day-weather", async (original) => {
  const real = await original<typeof import("@/components/travel/day-weather")>()
  return {
    ...real,
    useTripWeatherRead: (trip: Parameters<typeof real.useTripWeatherRead>[0]) => {
      const live = real.useTripWeatherRead(trip)
      return read.weather ? { status: "ready", weather: read.weather, retry } : live
    },
  }
})

/** What the server says is set up. Each test that needs one turns it on before it draws. */
const services = vi.hoisted(() => ({ google: false, unsplash: false, mapsKey: null as string | null, offline: false }))

/** Narrow enough for the Board's one day at a time. */
const screen = { phone: false }

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
const scrollTo = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(services, { google: false, unsplash: false, mapsKey: null, offline: false })
  read.weather = null
  reload.run = async () => {}
  person.admin = false
  screen.phone = false
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: screen.phone && query.includes("max-width"),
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
    if (this.hasAttribute("data-ideas-pinned")) return new DOMRect(0, 0, 280, 400)
    return new DOMRect(0, 0, 900, 600)
  })
}

/** The middle panel as the trip page holds it: its address, and what was clicked open last. */
function middle(cards: Activity[], start: TripSearch, trip: Partial<TripPage["trip"]> = {}, startOn: LandOn = null, readOnly = false) {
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
      readOnly,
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

/** What each click on the page opened, as the router was asked. */
const opened = () => navigate.mock.calls.at(-1)?.[0]
/** The element, however deep, whose own words these are. */
const row = (words: string) => [...host.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.includes(words))

describe("Overview's Weather and Holidays say what they don't know (part 18)", () => {
  const tokyo = (patch: Partial<TripListRow> = {}) => tripRow("Tokyo", { destination: "Tokyo", days: 5, ...patch })
  const sunny = { day: 2, high: 24, low: 15, rainDays: 3 }
  async function reads(widget: string, weather: object, trip = tokyo()) {
    act(() => root.render(null))
    read.weather = { forecast: [], typical: [], holidays: [], ...weather }
    await overview([trip], widget)
  }

  it("Weather names a failed read, alone or over the days it has, and Try again asks", async () => {
    await reads("weather", { gaps: { weather: true } })
    expect(host.textContent).toContain("The weather for Tokyo didn't load.")
    await click("Try again")
    expect(retry).toHaveBeenCalledTimes(1)
    await reads("weather", { typical: [sunny], gaps: { weather: true } })
    expect(host.textContent).toMatch(/didn't load\..*Day 2/)
    await reads("weather", { gaps: {} })
    expect(host.textContent).toContain("No weather for these dates yet.")
    expect(button("Try again")).toBeUndefined()
  })

  it("Holidays says none only when the lists were read", async () => {
    await reads("holidays", { gaps: { holidays: true } })
    expect(host.textContent).toContain("The public holidays for Tokyo didn't load.")
    expect(host.textContent).not.toContain("No public holidays")
    expect(button("Try again")).toBeDefined()
    await reads("holidays", { gaps: { noHolidayList: ["Thailand"] } })
    expect(host.textContent).toContain("There's no list of public holidays for Thailand.")
    expect(button("Try again")).toBeUndefined()
    await reads("holidays", { gaps: { noHolidayList: [] } })
    expect(host.textContent).toContain("No public holidays during Tokyo.")
  })

  it("Holidays shows the ones it has under what it couldn't read or has no list for", async () => {
    const holidays = [{ day: 3, name: "Culture Day" }]
    await reads("holidays", { holidays, gaps: { holidays: true } })
    expect(host.textContent).toMatch(/didn't load\..*Culture Day/)
    await reads("holidays", { holidays, gaps: { noHolidayList: ["Thailand", "India"] } })
    expect(host.textContent).toMatch(/no list of public holidays for Thailand or India\..*Culture Day/)
  })

  it("Holidays says there is no destination only when there is none", async () => {
    await reads("holidays", { gaps: { noCountry: true } }, tokyo({ destination: null }))
    expect(host.textContent).toContain("Tokyo has no destination, so there are no public holidays to show.")
    await reads("holidays", { gaps: { noCountry: true } }, tokyo({ destination: "Narnia" }))
    expect(host.textContent).toContain("No country found for Narnia, so its public holidays can't be shown.")
  })
})

describe("Overview's rows open the trip (parts 1, 19 and 29)", () => {
  it("a day's weather and a holiday open the Board on their day", async () => {
    read.weather = { forecast: [], typical: [{ day: 2, high: 24, low: 15, rainDays: 3 }], holidays: [{ day: 3, name: "Culture Day" }] }
    await overview([tripRow("Tokyo", { destination: "Tokyo", days: 5 })], "weather", "holidays")
    await act(async () => row("Day 2")!.click())
    expect(opened()).toEqual({ to: "/trips/$tripId", params: { tripId: "Tokyo" }, search: { day: 2, view: "board" } })
    await act(async () => row("Culture Day")!.click())
    expect(opened()).toEqual({ to: "/trips/$tripId", params: { tripId: "Tokyo" }, search: { day: 3, view: "board" } })
  })

  it("the next trip's money opens the trip, and an idea's row names its trip alone", async () => {
    vi.mocked(loadTripsOverviewFigures).mockResolvedValue({
      mustDo: [],
      ideas: [{ activityId: "tea", title: "Tea house", tripId: "Tokyo", tripName: "Tokyo", day: null }],
      money: [],
    } as never)
    await overview([tripRow("Tokyo", { budgetCents: 5000 } as never)], "next-money", "ideas")
    await act(async () => host.querySelector<HTMLElement>("button .tabular-nums")!.closest("button")!.click())
    expect(opened()).toEqual({ to: "/trips/$tripId", params: { tripId: "Tokyo" }, search: {} })
    expect(row("Tea house")!.textContent).toBe("Tea houseTokyo")
  })

  it("the trip that is on opens on the Board, where today is, and one to come as it was left", async () => {
    await overview([tripRow("Tokyo", { days: 5, startDate: addDays(today(), -1) })], "next-trip")
    await click("Open today")
    expect(opened()).toMatchObject({ search: { view: "board" } })
    await overview([tripRow("Tokyo", { days: 5 })], "next-trip")
    await click("Open trip")
    expect(opened()).toMatchObject({ search: {} })
  })
})

it("Overview's widgets read again after a type changes in the left ⋮", async () => {
  const figures = (name: string) => ({ mustDo: [{ activityId: "tea", title: name, tripId: "Tokyo", tripName: "Tokyo", day: 1 }], ideas: [], money: [] })
  vi.mocked(loadTripsOverviewFigures).mockResolvedValueOnce(figures("Before") as never)
  await overview([tripRow("Tokyo")], "must-do")
  vi.mocked(loadTripsOverviewFigures).mockResolvedValueOnce(figures("After") as never)
  act(() => typesChanged())
  await settle()
  expect(host.textContent).toContain("After")
})

describe("old figures say they are old (part 20)", () => {
  it("over Overview's widgets, which keep them", async () => {
    const figures = { mustDo: [{ activityId: "tea", title: "Tea house", tripId: "Tokyo", tripName: "Tokyo", day: 1 }], ideas: [], money: [] }
    vi.mocked(loadTripsOverviewFigures).mockResolvedValueOnce(figures as never)
    await overview([tripRow("Tokyo")], "must-do")
    expect(host.textContent).toContain("Tea house")
    expect(button("Try again")).toBeUndefined()
    act(() => root.render(null))
    vi.mocked(loadTripsOverviewFigures).mockRejectedValueOnce(new Error("down"))
    await overview([tripRow("Tokyo")], "must-do")
    expect(host.textContent).toMatch(/Something went wrong\. Try again\..*Tea house/)
    vi.mocked(loadTripsOverviewFigures).mockResolvedValueOnce(figures as never)
    await click("Try again")
    await settle()
    expect(host.textContent).toContain("Tea house")
    expect(host.textContent).not.toContain("Something went wrong")
  })

  it("over Places' list, once, and never beside the list's own error", async () => {
    const draw = async () => {
      act(() => root.render(null))
      placesOn()
      await settle()
    }
    vi.mocked(loadSavedPlaces).mockResolvedValue([savedPlace("Aoi")] as never)
    await draw()
    expect(host.textContent).toContain("Aoi")
    vi.mocked(loadSavedPlaces).mockRejectedValue(new Error("down"))
    vi.mocked(getActivityTypes).mockRejectedValue(new Error("down"))
    await draw()
    expect(host.textContent).toMatch(/Something went wrong\. Try again\..*Aoi/)
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
  })
})

/** Places' list on this search. */
function placesOn(search: Omit<TripsSearch, "section"> = {}) {
  inAddress<TripsSearch>({ section: "places", ...search }, (address) => (
    <PlacesSection trips={[]} search={address} frame={(panels) => <>{panels.middle}</>} onSavedCount={() => {}} />
  ))
}
const names = () => [...host.querySelectorAll("[data-row-name]")].map((each) => each.textContent)

describe("searches find a country (parts 22 and 23)", () => {
  const abroad = [
    savedPlace("Kinkaku-ji", { place: { name: "金閣寺", address: "京都市北区金閣寺町, 京都市, 日本", lat: 35, lng: 135, placeId: "k" } }),
    savedPlace("Louvre", { place: { name: "Louvre", address: "Rue de Rivoli, 75001 Paris, France", lat: 48, lng: 2, placeId: "l" } }),
  ]

  it("the Trips table by the countries a trip goes to", async () => {
    const trips = [tripRow("Kyoto", { countries: ["JP"] }), tripRow("Two capitals", { countries: ["FR", "GB"] })]
    const found = async (q: string) => {
      act(() => root.render(null))
      inAddress<TripsSearch>({ q }, (search) => <TripsTableSection trips={trips} search={search} frame={(panels) => <>{panels.middle}</>} />)
      await settle()
      return names()
    }
    expect(await found("japan")).toEqual(["Kyoto"])
    expect(await found("united king")).toEqual(["Two capitals"])
    expect(await found("kyo")).toEqual(["Kyoto"])
    expect(await found("peru")).toEqual([])
  })

  it("Places by the country in the address, whatever language it is in", async () => {
    vi.mocked(loadSavedPlaces).mockResolvedValue(abroad as never)
    placesOn({ q: "japan" })
    await settle()
    act(() => root.render(null))
    placesOn({ q: "japan" })
    await settle()
    expect(names()).toEqual(["Kinkaku-ji"])
  })

})

it("the Trips table keeps each tab's folds in this browser (part 24)", async () => {
  const trips = [tripRow("Kyoto"), tripRow("Rome", { startDate: "2021-02-01" }), tripRow("Paris", { startDate: "2020-02-01" })]
  const show = async (search: TripsSearch) => {
    act(() => root.render(null))
    inAddress<TripsSearch>(search, (address) => <TripsTableSection trips={trips} search={address} frame={(panels) => <>{panels.middle}</>} />)
    await settle()
  }
  await show({ show: "past" })
  await click("Fold 2021")
  expect(names()).toEqual(["Paris"])
  await show({})
  expect(names()).toEqual(["Kyoto"])
  await click("Fold Later")
  await show({ show: "past" })
  expect(names()).toEqual(["Paris"])
  await show({})
  expect(names()).toEqual([])
  await click("Open Later")
  expect(names()).toEqual(["Kyoto"])
})

it("the Trips table has the countdown in a column of its own, beside the dates (Misc 2)", async () => {
  const start = addDays(todayIn(null), 12)
  const trips = [tripRow("Kyoto", { startDate: start, days: 3 }), tripRow("Someday", { startDate: null })]
  inAddress<TripsSearch>({}, (address) => <TripsTableSection trips={trips} search={address} frame={(panels) => <>{panels.middle}</>} />)
  await settle()
  const cells = (row: Element) => [...row.children].map((cell) => cell.textContent)
  expect(cells(host.querySelector("thead tr")!)).toEqual(["Trip", "Dates", "Countdown", "Days", "Status", "Rating"])
  const rowOf = (name: string) => [...host.querySelectorAll("tbody tr")].find((row) => row.querySelector("[data-row-name]")?.textContent === name)!
  expect(cells(rowOf("Kyoto")).slice(1, 3)).toEqual([formatTripDates(start, 3), "in 12 days"])
  expect(cells(rowOf("Someday")).slice(1, 3)).toEqual(["None", "None"])
})

describe("picking a card for a note (parts 15 and 25)", () => {
  const spot = { name: "Here", address: "", placeId: null, lat: 1, lng: 1 }
  const cards = [1, 10, 24, 30].map((day) => card(`Stop ${day}`, { day, place: spot }))
  /** Sections 100px apart, by their place in the list, in a box 200px high. */
  function sections() {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const box = this.closest('[data-slot="scroll-area-viewport"]')
      const at = this.matches("section") ? [...this.parentElement!.children].indexOf(this) * 100 : 0
      return new DOMRect(0, at - (this.matches("section") ? box!.scrollTop : 0), 300, 200)
    })
  }
  const box = () => document.getElementById("note-card-search")!.closest(".grid")!.parentElement!.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!
  const picker = (day: number, props: Partial<React.ComponentProps<typeof NoteCardPicker>> = {}) => {
    const onClose = vi.fn()
    const page = tripPage(cards, { days: 30, startDate: addDays(today(), 1 - day) })
    draw(page, <NoteCardPicker open mode="map" onClose={onClose} onPick={() => {}} {...props} />)
    return onClose
  }

  it.each(["place", "map"] as const)("opens at today, or at the next day with cards (%s)", (mode) => {
    sections()
    picker(24, { mode })
    expect(box().scrollTop).toBe(200)
    act(() => root.render(null))
    picker(22, { mode })
    expect(box().scrollTop).toBe(200)
    act(() => root.render(null))
    // Before the trip, after it, and with no day left that has cards.
    for (const day of [-3, 40]) {
      picker(day, { mode })
      expect(box().scrollTop).toBe(0)
      act(() => root.render(null))
    }
  })

  it("stays where it is once something is searched for", () => {
    sections()
    picker(24)
    typeInto(field("note-card-search"), "stop")
    box().scrollTop = 0
    typeInto(field("note-card-search"), "")
    expect(box().scrollTop).toBe(0)
  })

  it("asks before a Map's ticks are lost, and not when they were put back", async () => {
    let closed = picker(1)
    const tick = (title: string) =>
      act(async () => document.getElementById(`note-map-card-${title}`)!.click())
    await click("Cancel")
    expect(closed).toHaveBeenCalledTimes(1)
    await tick("Stop 1")
    await click("Cancel")
    expect(text()).toContain("Discard changes?")
    await click("Keep editing")
    await tick("Stop 1")
    await click("Cancel")
    expect(closed).toHaveBeenCalledTimes(2)
    act(() => root.render(null))
    // Changing a map: its own ticks are where it starts.
    closed = picker(1, { picked: ["Stop 1", "Stop 10"] })
    await click("Cancel")
    expect(closed).toHaveBeenCalledTimes(1)
    await tick("Stop 10")
    await press(document.body.querySelector('[role="dialog"]')!, "Escape")
    expect(text()).toContain("Discard changes?")
    await click("Discard changes")
    expect(closed).toHaveBeenCalledTimes(2)
  })
})

it("New trip keeps what was typed after a click outside (part 25)", async () => {
  act(() => root.render(<TooltipProvider><NewTrip usualCurrency="JPY" /></TooltipProvider>))
  await click("New trip")
  typeInto(document.getElementById("new-trip-days") as HTMLInputElement, "8")
  await act(async () => document.body.querySelector<HTMLElement>('[role="checkbox"]')!.click())
  await press(document.getElementById("new-trip-days")!, "Escape")
  expect(document.getElementById("new-trip-days")).toBeNull()
  await click("New trip")
  expect((document.getElementById("new-trip-days") as HTMLInputElement).value).toBe("8")
  expect(document.body.querySelector('[role="checkbox"]')!.getAttribute("aria-checked")).toBe("true")
})

describe("the time zone list (parts 26 and 27)", () => {
  const zones = ["", "America/Adak", "America/Amman", "America/Toronto", "America/Vancouver", "Asia/Tokyo", "Pacific/Guam"]
  const rows = zones.map((value) => ({ value, label: value.replaceAll("_", " ") || "Where I am" }))
  const search = () => document.body.querySelector<HTMLInputElement>('[aria-label="Search time zones"]')!
  const marked = () => document.getElementById(search().getAttribute("aria-activedescendant")!)
  const list = (value = "") => {
    const onPick = vi.fn()
    act(() => root.render(<ZoneChoices rows={rows} value={value} onPick={onPick} />))
    return onPick
  }

  it("steps through the matches with the arrow keys, and Enter takes the marked one", async () => {
    const onPick = list()
    typeInto(search(), "ameri")
    expect(marked()!.textContent).toContain("America/Adak")
    await press(search(), "ArrowDown")
    await press(search(), "ArrowDown")
    expect(marked()!.textContent).toContain("America/Toronto")
    expect(marked()!.className).toContain("bg-accent")
    await press(search(), "Enter")
    expect(onPick).toHaveBeenCalledExactlyOnceWith("America/Toronto")
    // Typing starts again from the first match, and the ends meet.
    typeInto(search(), "ame")
    expect(marked()!.textContent).toContain("America/Adak")
    await press(search(), "ArrowUp")
    expect(marked()!.textContent).toContain("America/Vancouver")
    expect(options().filter((each) => each.className.includes("bg-accent"))).toHaveLength(1)
  })

  it("opens with its ticked row marked, and marks the row pointed at", async () => {
    const onPick = list("Asia/Tokyo")
    expect(marked()!.textContent).toContain("Asia/Tokyo")
    await act(async () => void options()[1].dispatchEvent(new MouseEvent("pointermove", { bubbles: true })))
    expect(marked()!.textContent).toContain("America/Adak")
    await press(search(), "Enter")
    expect(onPick).toHaveBeenCalledExactlyOnceWith("America/Adak")
  })

  it("moves only its own box to keep the marked row in view", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const box = this.closest('[data-slot="scroll-area-viewport"]')
      const at = this.matches('[role="option"]') ? [...this.parentElement!.children].indexOf(this) * 30 - box!.scrollTop : 0
      return new DOMRect(0, at, 200, this.matches('[role="option"]') ? 30 : 90)
    })
    list()
    const box = host.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!
    box.scrollTop = 0
    await press(search(), "ArrowDown")
    await press(search(), "ArrowDown")
    expect(box.scrollTop).toBe(0)
    await press(search(), "ArrowDown")
    expect(box.scrollTop).toBe(30)
    await press(search(), "ArrowUp")
    expect(box.scrollTop).toBe(30)
  })

  it("finds a country's zones, after the zones with the words in their own name", async () => {
    const onPick = list()
    const shown = () => options().map((each) => each.querySelector("span")!.textContent)
    typeInto(search(), "japan")
    expect(shown()).toEqual(["Asia/Tokyo"])
    typeInto(search(), "canada")
    expect(shown()).toEqual(["America/Toronto", "America/Vancouver"])
    typeInto(search(), "guam")
    expect(shown()).toEqual(["Pacific/Guam"])
    typeInto(search(), "tok")
    await press(search(), "Enter")
    expect(onPick).toHaveBeenCalledExactlyOnceWith("Asia/Tokyo")
    typeInto(search(), "zzz")
    await press(search(), "Enter")
    await press(search(), "ArrowDown")
    expect(onPick).toHaveBeenCalledTimes(1)
  })
})

it("a map with no key tells a member there is none yet, and an admin which key to add (part 28)", () => {
  const map = () => act(() => root.render(<GoogleMap pins={[]} onPick={() => {}} emptyText="" />))
  map()
  expect(host.textContent).toBe("Maps aren't available yet.")
  act(() => root.render(null))
  person.admin = true
  map()
  expect(host.textContent).toContain("GOOGLE_MAPS_BROWSER_KEY")
})

describe("Address with no signal (part 11)", () => {
  const spot = { name: "Tea house", address: "1 Road, Kyoto", placeId: null, lat: 1, lng: 1, rating: 4.6, ratingCount: 1200 } as never
  const place = () => [...host.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.textContent?.startsWith("Address"))!

  it("opens to read, with nothing to type in, save or move", async () => {
    const tea = card("Tea", { place: spot, phone: "+81 75-123 4567", website: "https://tea.example" })
    draw(tripPage([tea]), <ActivityDetails activity={tea} done={false} onDone={() => {}} />, { readOnly: true })
    await act(async () => place().click())
    await settle()
    const box = document.body.querySelector('[data-slot="popover-content"]')!
    expect(box.textContent).toContain("1 Road, Kyoto")
    expect(box.querySelector('a[href="tel:+81751234567"]')).not.toBeNull()
    expect(box.querySelector('a[href="https://tea.example"]')).not.toBeNull()
    expect(box.querySelectorAll("input, textarea, button")).toHaveLength(0)
  })

  it("stays shut with nothing to read, and holds the fields with signal", async () => {
    const bare = card("Bare")
    draw(tripPage([bare]), <ActivityDetails activity={bare} done={false} onDone={() => {}} />, { readOnly: true })
    expect(place()).toBeUndefined()
    draw(tripPage([bare]), <ActivityDetails activity={bare} done={false} onDone={() => {}} />)
    await act(async () => place().click())
    await settle()
    expect(document.body.querySelectorAll('[data-slot="popover-content"] input').length).toBeGreaterThan(0)
  })
})

/** One finger from one place to another, or two when `fingers` says so. */
function swipe(element: Element, from: [number, number], to: [number, number], fingers = 1) {
  const send = (type: string, points: [number, number][], left: number) => {
    const at = points.map(([clientX, clientY]) => ({ clientX, clientY }))
    const event = new Event(type, { bubbles: true })
    Object.assign(event, { touches: at.slice(0, left), changedTouches: at })
    act(() => void element.dispatchEvent(event))
  }
  send("touchstart", Array.from({ length: fingers }, () => from), fingers)
  send("touchend", [to], 0)
}

it("an activity's large photo steps on a sideways swipe, and stops at each end (part 12)", async () => {
  const tea = card("Tea", { photoUrl: "https://media.example/0.jpg" })
  const photos = [1, 2].map((each) => ({ activityId: "Tea", url: `https://media.example/${each}.jpg`, credit: null }))
  draw(tripPage([tea], {}, { photos } as never), <ActivityPhotosRow activity={tea} />)
  await act(async () => host.querySelector<HTMLElement>('button[aria-label^="Open"]')!.click())
  await settle()
  const photo = () => document.body.querySelector('[role="dialog"] figure')!
  const at = () => /Photo (\d) of 3/.exec(text())?.[1]
  expect(at()).toBe("1")
  swipe(photo(), [50, 200], [200, 200])
  expect(at()).toBe("1")
  swipe(photo(), [200, 200], [50, 200])
  swipe(photo(), [200, 200], [100, 400])
  swipe(photo(), [200, 200], [50, 200], 2)
  expect(at()).toBe("2")
  swipe(photo(), [200, 200], [50, 200])
  swipe(photo(), [200, 200], [50, 200])
  expect(at()).toBe("3")
  await click("Delete")
  swipe(photo(), [50, 200], [200, 200])
  expect(at()).toBe("3")
})

it("Rate the trip takes what is over as well as what is Done (part 13)", async () => {
  const cards = [
    card("Over", { day: 1 }),
    card("Rated", { day: 1, rating: 4 }),
    card("Done today", { day: 3, done: true }),
    card("To come", { day: 4 }),
    card("Idea", { day: null }),
  ]
  const on = { days: 5, startDate: addDays(today(), -2) }
  draw(tripPage(cards, on), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
  expect(text()).toContain("Activity 1 of 2 with no rating.")
  expect(text()).toContain("Over")
  await click("Skip")
  expect(text()).toContain("Done today")
  act(() => root.render(null))
  draw(tripPage([cards[1]], on), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
  expect(text()).toContain("Every activity that can be rated has a rating.")
  act(() => root.render(null))
  draw(tripPage([cards[3]], on), <RateTrip back={false} onLeave={() => {}} onClose={() => {}} />)
  expect(text()).toContain("Nothing to rate yet. Mark an activity Done, or come back once its day is over.")
})

it("Budget says its amounts under the bar (part 16)", () => {
  const money = (costCents: number | null, budgetCents: number | null) => {
    draw(tripPage([card("Tea", { costCents })], { currency: "USD", budgetCents }), <BudgetMoney />)
    return host.textContent
  }
  expect(money(124000, 200000)).toContain("$1,240 of $2,000, $760 left")
  expect(money(null, 200000)).toContain("$0 of $2,000, $2,000 left")
  expect(money(230000, 200000)).toMatch(/\$2,300 of \$2,000(?!,)/)
  expect(money(230000, null)).not.toContain(" of $")
})

describe("the Board (parts 2, 3, 4 and 7)", () => {
  const twice = (key: string) =>
    act(async () => void host.querySelector(`[data-day-column="${key}"]`)!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })))
  const pinned = () => host.querySelector("[data-ideas-pinned]")

  it("goes to today on a double-click while the trip is on, and to its start before and after", async () => {
    layOut()
    middle([], { view: "board" }, { startDate: addDays(today(), -8) })
    await settle()
    scrollTo.mockClear()
    await twice("day-4")
    expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([9 * 276 - 12])
    for (const startDate of [addDays(today(), 3), addDays(today(), -40)]) {
      act(() => root.render(null))
      middle([], { view: "board" }, { startDate })
      await settle()
      scrollTo.mockClear()
      await twice("day-4")
      expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([-12])
    }
  })

  it("lets a pinned Ideas scroll on a board too narrow for it and a day", async () => {
    let wide = 547
    vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(() => wide)
    window.localStorage.setItem(pinnedIdeasKey("trip-1"), "pinned")
    middle([], { view: "board" })
    await settle()
    expect(button("Unpin Ideas")).toBeDefined()
    expect(pinned()).toBeNull()
    act(() => root.render(null))
    wide = 548
    middle([], { view: "board" })
    await settle()
    expect(pinned()).not.toBeNull()
  })

  it("comes back from another tab with the day beside the pinned Ideas, not under it", async () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1000)
    window.localStorage.setItem(pinnedIdeasKey("trip-1"), "pinned")
    layOut()
    const tea = card("Tea", { day: 20 })
    const now = middle([tea], { view: "board" }, { startDate: addDays(today(), -8) })
    await settle()
    const lands = async () => {
      await show(now, "list")
      scrollTo.mockClear()
      await show(now, "board")
      await settle()
      return scrollTo.mock.calls.map(([to]) => to.left)
    }
    expect(await lands()).toEqual([9 * 276 - 280])
    // The same for an activity opened on the other tab.
    await act(async () => now.open(tea.id))
    expect((await lands()).at(-1)).toBe(20 * 276 - 280)
  })

  it("pins Ideas from its heading, and keeps the pin for this trip in this browser", async () => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1000)
    middle([card("Tea", { day: null })], { view: "board" })
    await settle()
    expect(pinned()).toBeNull()
    await click("Pin Ideas")
    expect(pinned()!.querySelector('[data-day-column="ideas"]')).not.toBeNull()
    act(() => root.render(null))
    middle([], { view: "board" })
    await settle()
    expect(pinned()).not.toBeNull()
    await click("Unpin Ideas")
    expect(pinned()).toBeNull()
    act(() => root.render(null))
    screen.phone = true
    middle([], { view: "board" })
    await settle()
    expect(button("Pin Ideas")).toBeUndefined()
  })

  it("marks the next day as Today when the page is left open overnight, and stays where it is (part 17)", async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 26, 12), toFake: ["Date"] })
    try {
      layOut()
      const trip = { startDate: "2026-12-24" }
      const now = middle([], { view: "board" }, trip)
      await settle()
      expect(host.querySelector("[data-today]")!.closest("[data-day-column]")!.getAttribute("data-day-column")).toBe("day-3")
      scrollTo.mockClear()
      vi.setSystemTime(new Date(2026, 11, 27, 9))
      await act(async () => now.set([]))
      expect(host.querySelector("[data-today]")!.closest("[data-day-column]")!.getAttribute("data-day-column")).toBe("day-4")
      expect(scrollTo).not.toHaveBeenCalled()
      // A new start date does move it: today is another column.
      trip.startDate = "2026-12-20"
      await act(async () => now.set([]))
      expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([8 * 276 - 12])
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(["Move day to", "Swap with", "Copy day to"])("opens %s on the next day, and on the one before the last (part 5)", async (label) => {
    middle([card("Tea", { day: 3 }), card("Last", { day: 6 })], { view: "board" }, { days: 6 })
    await settle()
    // The list's rows, 30px each, in the order they show.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const line = this.closest("label, button, [role=menuitem]")
      const at = line?.parentElement && this.matches("span.truncate, label") ? [...line.parentElement.children].indexOf(line) * 30 : 0
      return new DOMRect(0, at, 200, 30)
    })
    const top = async (day: number) => {
      await click(`More for Day ${day}`)
      await click("Move or copy")
      await click(label)
      const rows = [...document.body.querySelectorAll<HTMLElement>("button span.truncate, label span.truncate")].filter((each) => /^Day \d+/.test(each.textContent ?? ""))
      return rows.at(-1)!.closest<HTMLElement>('[data-slot="scroll-area-viewport"]')!.scrollTop
    }
    // Its own day isn't in the list, so Day 4 is the third row.
    expect(await top(3)).toBe(2 * 30)
    act(() => root.render(null))
    middle([card("Last", { day: 6 })], { view: "board" }, { days: 6 })
    await settle()
    // Day 5, the last row.
    expect(await top(6)).toBe(4 * 30)
  })

  it("shows the day Add a day after made, bringing empty days back", async () => {
    layOut()
    const now = middle([card("Tea"), card("Far", { day: 9 })], { view: "board", empty: "hide" } as TripSearch)
    await settle()
    scrollTo.mockClear()
    await click("More for Day 9")
    await click("Add a day after")
    await settle()
    expect(addTripDays).toHaveBeenCalled()
    expect(now.search.empty).toBeUndefined()
    expect(scrollTo.mock.calls.map(([to]) => to.left)).toEqual([10 * 276 - 12])
  })

  it("moves nothing when Add a day after is refused", async () => {
    layOut()
    vi.mocked(addTripDays).mockRejectedValueOnce(new Error("no"))
    const now = middle([card("Far", { day: 9 })], { view: "board", empty: "hide" } as TripSearch)
    await settle()
    scrollTo.mockClear()
    await click("More for Day 9")
    await click("Add a day after")
    await settle()
    expect(vi.mocked(toast.error)).toHaveBeenCalled()
    expect(now.search.empty).toBe("hide")
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("says how many a filter hides under the cards it leaves, on the Board, the List and Day", async () => {
    const cards = [card("Tea"), card("Sushi"), card("Ramen"), card("Tea again", { day: 2 })]
    const now = middle(cards, { view: "board", q: "tea" } as TripSearch)
    await settle()
    const said = "2 hidden by the filter"
    expect(host.querySelector('[data-day-column="day-1"]')!.textContent).toContain(said)
    expect(host.querySelector('[data-day-column="day-2"]')!.textContent).not.toContain("hidden")
    await show(now, "list")
    expect([...host.querySelectorAll("tr")].filter((each) => each.textContent === said)).toHaveLength(1)
    await show(now, "day")
    expect(host.textContent).toContain(said)
  })

  it("on a phone, a swipe moves a day and a scroll that drifted doesn't (part 6)", async () => {
    screen.phone = true
    middle([card("Tea"), card("Sushi", { day: 2 })], { view: "board" })
    await settle()
    const day = () => host.querySelector("[data-day-column]")!.getAttribute("data-day-column")
    const board = () => host.querySelector("[data-day-column]")!
    expect(day()).toBe("day-1")
    swipe(board(), [200, 500], [120, 300])
    expect(day()).toBe("day-1")
    swipe(board(), [200, 300], [120, 310])
    expect(day()).toBe("day-2")
    swipe(board(), [120, 300], [200, 310])
    expect(day()).toBe("day-1")
  })
})

describe("the other tabs (parts 8, 9 and 10)", () => {
  it("Photos opens on today's, or the next day's with any, and Jump to a day moves it", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const day = /^day-(\d+)$/.exec(this.getAttribute("data-photos-heading") ?? "")
      const box = this.closest("[data-radix-scroll-area-viewport]")
      return new DOMRect(0, day ? Number(day[1]) * 100 - (box?.scrollTop ?? 0) : 0, 300, 40)
    })
    const photo = (day: number) => card(`Stop ${day}`, { day, photoUrl: `https://media.example/${day}.jpg` })
    const now = middle([photo(1), photo(7), photo(12)], { view: "photos" }, { startDate: addDays(today(), -4) })
    await settle()
    const box = () => host.querySelector('[data-photos-heading="day-7"]')!.closest("[data-radix-scroll-area-viewport]")!
    // Day 5 has none.
    expect(box().scrollTop).toBe(688)
    await click("Jump to a day")
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[data-slot="popover-content"] button')].find((each) => each.textContent?.startsWith("Day 12"))!.click())
    expect(box().scrollTop).toBe(1188)
    await act(async () => now.open("Stop 1"))
    expect(box().scrollTop).toBe(1188)
  })

  it("the Map's activities with no place say their day", async () => {
    const cards = [card("Tea", { day: 4 }), card("Someday", { day: null })]
    const map = (day: "ideas" | null) => draw(tripPage(cards, { days: 5 }), <TripMapView activities={cards} day={day} onDay={() => {}} />)
    map(null)
    expect(row("Tea")!.textContent).toBe("TeaDay 4")
    map("ideas")
    expect(row("Someday")!.textContent).toBe("SomedayIdeas")
  })

  it("the List's sort puts no cost and no type last, both ways", async () => {
    const cards = [card("None", { costCents: null }), card("Free", { costCents: 0, typeId: null }), card("Dear", { costCents: 900 })]
    const now = middle(cards, { view: "list" })
    const order = async (sort: string, direction: string) => {
      await act(async () => now.show({ order: sort, direction } as TripSearch))
      return [...host.querySelectorAll("tbody tr")].map((each) => /None|Free|Dear/.exec(each.textContent ?? "")?.[0]).filter(Boolean)
    }
    expect(await order("cost", "asc")).toEqual(["Free", "Dear", "None"])
    expect(await order("cost", "desc")).toEqual(["Dear", "Free", "None"])
    expect((await order("type", "asc")).at(-1)).toBe("Free")
    expect((await order("type", "desc")).at(-1)).toBe("Free")
  })
})

describe("Hide past days, in the header's ⋮ (Tyler, 27 Dec 2026)", () => {
  // Today is Day 9 of 30.
  const onNow = { startDate: addDays(today(), -8) }
  const columns = () => [...host.querySelectorAll("[data-day-column]")].map((each) => each.getAttribute("data-day-column"))
  const headings = () => [...host.querySelectorAll("[data-day-heading]")].map((each) => each.getAttribute("data-day-heading"))
  const line = (kind: "past" | "empty") => button(`Show ${kind} days`)?.parentElement?.textContent
  async function pick(row: string) {
    await click("More for this trip")
    await click(row)
    await settle(30)
  }

  it("leaves today and later on the Board, stays on today, and is kept for this trip in this browser", async () => {
    layOut()
    middle([card("Tea", { day: 3 })], { view: "board" }, onNow)
    await settle()
    expect(columns().slice(0, 2)).toEqual(["ideas", "day-1"])
    scrollTo.mockClear()
    await pick("Hide past days")
    expect(columns().slice(0, 3)).toEqual(["ideas", "day-9", "day-10"])
    // Nothing under the header says so; the ⋮ has the number (Travel features 9, part 3).
    expect(line("past")).toBeUndefined()
    expect(host.textContent).not.toContain("hidden")
    expect(scrollTo.mock.calls.map(([to]) => [to.left, to.behavior])).toEqual([[9 * 276 - 12, "auto"]])
    act(() => root.render(null))
    middle([], { view: "board" }, onNow)
    await settle()
    expect(columns()[1]).toBe("day-9")
    await pick("Show 8 past days")
    expect(columns()[1]).toBe("day-1")
    act(() => root.render(null))
    middle([], { view: "board" }, { startDate: addDays(today(), -1) })
    await pick("Hide past days")
    await click("More for this trip")
    expect(button("Show 1 past day")).toBeDefined()
  })

  it("does the same on the List and a phone, counts empty days apart, and leaves the other tabs alone", async () => {
    window.localStorage.setItem(hiddenPastKey("trip-1"), "hidden")
    const cards = [card("Tea", { day: 3 }), card("Shrine", { day: 12 })]
    const now = middle(cards, { view: "list", empty: "hide" }, onNow)
    await settle()
    expect(headings()).toEqual(["day-9", "day-12", "ideas"])
    expect([line("past"), line("empty")]).toEqual([undefined, "20 empty days hiddenShow"])
    await show(now, "photos")
    expect(line("past")).toBeUndefined()
    await click("More for this trip")
    expect(button("Hide past days") ?? button("Show past days")).toBeUndefined()
    act(() => root.render(null))
    screen.phone = true
    middle(cards, { view: "board" }, onNow, { activityId: cards[0].id })
    await settle()
    expect(columns()).toEqual(["day-9"])
  })

  it("can be set before the trip, and is gone with every day showing once the trip is over", async () => {
    middle([], { view: "board" }, { startDate: addDays(today(), 3) })
    await settle()
    await pick("Hide past days")
    expect(columns()[1]).toBe("day-1")
    expect(line("past")).toBeUndefined()
    act(() => root.render(null))
    middle([], { view: "board" }, { startDate: addDays(today(), -40) })
    await settle()
    expect(columns()[1]).toBe("day-1")
    await click("More for this trip")
    expect(button("Hide past days") ?? button("Show past days")).toBeUndefined()
  })

  it("shows them for one visit when a past day is opened, and for good when something goes to one", async () => {
    window.localStorage.setItem(hiddenPastKey("trip-1"), "hidden")
    middle([], { view: "board" }, onNow, { day: 3 })
    await settle()
    expect(columns()[1]).toBe("day-1")
    expect(window.localStorage.getItem(hiddenPastKey("trip-1"))).toBe("hidden")
    act(() => root.render(null))
    middle([card("Tea", { day: 10 })], { view: "board" }, onNow)
    await settle()
    expect(columns()[1]).toBe("day-9")
    await click("More for Day 10")
    await click("Move or copy")
    await click("Move day to")
    await act(async () => [...document.body.querySelectorAll<HTMLElement>("button")].find((each) => each.textContent?.startsWith("Day 3 "))!.click())
    await settle()
    expect(columns()[1]).toBe("day-1")
    expect(window.localStorage.getItem(hiddenPastKey("trip-1"))).toBe("shown")
  })

  it("lets go of ticked cards on the days it hides", async () => {
    middle([card("Tea", { day: 3 }), card("Shrine", { day: 12 })], { view: "list" }, onNow)
    await settle()
    await click("Mass select")
    for (const name of ["Select Tea", "Select Shrine"]) await click(name)
    expect(host.textContent).toContain("2 selected")
    await pick("Hide past days")
    expect(headings()[0]).toBe("day-9")
    expect(host.textContent).toContain("1 selected")
  })

  it("works with no signal, when it is the only thing in the ⋮", async () => {
    middle([], { view: "board" }, onNow, null, true)
    await settle()
    await click("More for this trip")
    expect(button("Bin")).toBeUndefined()
    await click("Hide past days")
    expect(columns()[1]).toBe("day-9")
  })
})

describe("Overview in Travel trips 4", () => {
  const figures = (patch: object) => vi.mocked(loadTripsOverviewFigures).mockResolvedValue({ mustDo: [], ideas: [], money: [], ...patch } as never)
  const museum = { icon: "landmark", color: "blue" } as const
  const mustDo = Array.from({ length: 2 }, (_, index) => ({ activityId: `m${index}`, title: `Temple ${index}`, tripId: "Tokyo", tripName: "Tokyo", day: 1, type: index ? null : museum }))

  it("has See all under Must do, to that list, and each activity's type beside it", async () => {
    figures({ mustDo })
    await overview([tripRow("Tokyo")], "must-do")
    const link = host.querySelector<HTMLElement>("a[data-link]")!
    expect(link.textContent).toBe("See all")
    expect(JSON.parse(link.dataset.link!)).toMatchObject({ to: "/trips/$tripId", params: { tripId: "Tokyo" }, search: { view: "list", must: "yes" } })
    expect(row("Temple 0")!.querySelector("svg")!.getAttribute("class")).toContain("landmark")
    expect(row("Temple 1")!.querySelector("svg")!.getAttribute("class")).toContain("map-pin")
  })

  it("says how many there are once the list is cut short", async () => {
    figures({ mustDo: Array.from({ length: 60 }, (_, index) => ({ ...mustDo[1], activityId: `t${index}` })) })
    await overview([tripRow("Tokyo")], "must-do")
    expect(host.querySelector("a[data-link]")!.textContent).toBe("See all 60")
  })

  it("gives a trip with no dates its start date right there, never with no signal", async () => {
    const undated = tripRow("Lisbon", { startDate: null })
    await overview([undated], "next-trip")
    expect(text()).toContain("Lisbon needs a start date")
    await click("Add a start date")
    await act(async () => [...document.body.querySelectorAll<HTMLButtonElement>("[data-day] button, button[data-day]")].find((each) => !each.disabled && each.textContent === "15")!.click())
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "Lisbon", startDate: expect.stringMatching(/^\d{4}-\d{2}-15$/) })
    act(() => root.render(null))
    services.offline = true
    await overview([undated], "next-trip")
    expect(button("Add a start date")).toBeUndefined()
    expect(button("Open trip")).toBeDefined()
  })

  it("has the Trips table's menu on a trip's bar in Year, without Mass select, and nothing with no signal", async () => {
    const bar = () => host.querySelector<HTMLElement>("button[data-trip-id]")!
    const rightClick = () => act(async () => void bar().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })))
    const items = () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const trip = tripRow("Tokyo", { startDate: today() })
    await overview([trip], "year")
    await rightClick()
    expect(items().map((each) => each.textContent)).toEqual(["Open trip", "Duplicate", "Archive", "Delete"])
    await act(async () => items().at(-1)!.click())
    expect(binTripById).toHaveBeenCalledWith("Tokyo")
    act(() => root.render(null))
    services.offline = true
    await overview([trip], "year")
    await rightClick()
    expect(items()).toEqual([])
  })

  it("turns the money bar red only once the plan is over its budget", async () => {
    const bar = () => host.querySelector<HTMLElement>('[aria-label="Budget planned"]')!
    figures({ money: [{ tripId: "Tokyo", currency: "JPY", plannedCents: 6000, budgetCents: 5000 }] })
    const trip = tripRow("Tokyo", { budgetCents: 5000 } as never)
    await overview([trip], "next-money")
    expect(bar().outerHTML).toContain("destructive")
    act(() => root.render(null))
    figures({ money: [{ tripId: "Tokyo", currency: "JPY", plannedCents: 5000, budgetCents: 5000 }] })
    await overview([trip], "next-money")
    expect(bar().outerHTML).not.toContain("destructive")
  })
})
