// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import ActivityTypesSettings from "@/components/travel/activity-types-settings"
import { ActivityPlaceFields } from "@/components/travel/activity-place-fields"
import { AddToTrip } from "@/components/travel/add-to-trip"
import { BinDialog } from "@/components/travel/bin-dialog"
import type { BoardActions } from "@/components/travel/board-actions"
import { DayBoard } from "@/components/travel/day-board"
import { DraftPlanDialog } from "@/components/travel/draft-plan-dialog"
import { NewTripDialog } from "@/components/travel/new-trip-dialog"
import { PasteLinksDialog } from "@/components/travel/paste-links-dialog"
import { PlaceSearchField } from "@/components/travel/place-search-field"
import { PlacesSection } from "@/components/travel/places-section"
import { SavedPlacesDialog } from "@/components/travel/saved-places-dialog"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { SuggestIdeasDialog } from "@/components/travel/suggest-ideas-dialog"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import { TripListView } from "@/components/travel/trip-list-view"
import { TripMapView } from "@/components/travel/trip-map-view"
import { TripRecord } from "@/components/travel/trip-record"
import { TripsMap } from "@/components/travel/trips-map"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { TripsYearView } from "@/components/travel/trips-year-view"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { closedNewActivity, plainLayout } from "@/components/travel/board-test-support"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import { saveActivityPhotos } from "@/lib/api/travel/activity-photos"
import { addActivityFromLink, makeActivityFromLink } from "@/lib/api/travel/maps-link"
import { loadGoAgain, loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { searchPlaces } from "@/lib/api/travel/services"
import { loadBin, loadVisited } from "@/lib/api/travel/trip-admin"
import { draftPlan, suggestIdeas } from "@/lib/api/travel/trip-draft"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import { loadTrip, makeTrip, saveActivity, saveTrip, type Activity, type TripListRow, type TripPage } from "@/lib/api/travel/trips"
import { getActivityTypes } from "@/lib/api/travel/types"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { endsLine } from "@/lib/travel/board"
import { addDays, todayIn } from "@/lib/travel/dates"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { nextOpening } from "@/lib/travel/hours"
import { missingLine } from "@/lib/travel/maps-fill"
import { shareOfYear } from "@/lib/travel/trip-year"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel polish 6 (Tyler's picks of 22 Dec 2026): the parts that change what a screen does. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDays: vi.fn(async () => undefined),
  moveTripDay: vi.fn(async () => undefined),
  removeTripDays: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  archiveTrip: vi.fn(async () => undefined),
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
  loadGoAgain: vi.fn(async () => []),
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
const navigate = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/travel/activity-photos", () => ({ saveActivityPhotos: vi.fn(async () => undefined) }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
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
  Object.assign(services, { google: false, unsplash: false, mapsKey: null })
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
const field = (id: string) => document.getElementById(id) as HTMLInputElement
/** Leaving a field, as React hears it. */
const leave = (input: HTMLElement) => act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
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
    id: name, name, destination: null, days: 3, startDate: "2099-01-19", timeZone: null, countries: [], tags: [], status: "planning", rating: null,
    coverUrl: null, archived: false, deletedAt: null, currency: "JPY", ...patch,
  }) as unknown as TripListRow

const savedPlace = (title: string, patch: object = {}) => ({
  id: title, title, typeId: null, notes: "", photoUrl: null, photoCredit: null, place: null, website: null, phone: null, menuUrl: null,
  createdAt: "2099-01-01T00:00:00.000Z", deletedAt: null, ...patch,
})

describe("+ Add and Jump to a day (parts 2 and 31)", () => {
  const cards = [card("Tea"), card("Walk", { day: 2 })]
  const schedule = (view: "day" | "list" | "calendar" | "photos", startDate: string | null = null) =>
    draw(tripPage(cards, { startDate }), <SchedulePanel search={{ view }} onSearch={() => {}} />)

  it("New activity starts on the day the Day tab shows", async () => {
    schedule("day")
    await settle()
    await click("Day after")
    await click("Add")
    await click("New activity")
    await settle()
    expect(document.body.querySelector('[id^="new-activity"][id$="-day"]')?.textContent).toBe("Day 2")
  })

  it("the picker is on List, on Photos, and on Calendar once the trip has dates", async () => {
    const picker = () => button("Jump to a day")
    schedule("list")
    await settle()
    expect(picker()).toBeDefined()
    schedule("calendar")
    await settle()
    expect(picker()).toBeUndefined()
    schedule("calendar", "2099-01-19")
    await settle()
    expect(picker()).toBeDefined()
    // Photos has it since Travel polish 8, part 8.
    schedule("photos")
    await settle()
    expect(picker()).toBeDefined()
  })

  it("moves the List to the day, and the Calendar clear of its weekday row", async () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const heading = this.getAttribute("data-day-heading")
      const date = this.getAttribute("data-date")
      return new DOMRect(0, heading ? Number(heading.replace("day-", "")) * 100 : date ? 900 : 0, 300, 30)
    })
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(30)
    const list = (jump: { day: number } | null) =>
      draw(
        tripPage(cards, { days: 30 }),
        <TripListView sort="order" direction="asc" onSort={() => {}} jump={jump} activities={cards} newActivity={closedNewActivity} actions={{} as BoardActions} selecting={false} selected={new Set()} onToggleSelected={() => {}} onSelectMany={() => {}} />,
        { landOn: null }
      )
    const box = () => host.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
    list(null)
    await settle(30)
    const before = box().scrollTop
    list({ day: 22 })
    await settle(30)
    expect(box().scrollTop - before).toBe(2200)
    act(() => root.render(null))

    const calendar = (jump: { day: number } | null) =>
      draw(tripPage(cards, { days: 60, startDate: "2099-01-19" }), <TripCalendarView newActivity={() => null} jump={jump} activities={cards} />, { landOn: null })
    calendar(null)
    await settle(30)
    const start = box().scrollTop
    calendar({ day: 50 })
    await settle(30)
    expect(box().scrollTop - start).toBe(870)
    height.mockRestore()
    vi.restoreAllMocks()
  })
})

it("Copy day to moves the Board to the day copied to, and stays put when refused (part 4)", async () => {
  const jumpTo = vi.fn()
  const copyDay = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true)
  const tea = card("Tea")
  draw(tripPage([tea]), board([tea], { copyDay } as never, { ...layout, jumpTo } as BoardLayout))
  async function copy() {
    await click("More for Day 1")
    await click("Copy day to")
    await act(async () => [...document.body.querySelectorAll("label")].find((each) => each.textContent === "Day 3")!.click())
    await click("Copy to 1 day")
    await settle()
  }
  await copy()
  expect(copyDay).toHaveBeenCalledWith(1, [3])
  expect(jumpTo).not.toHaveBeenCalled()
  await copy()
  expect(jumpTo).toHaveBeenCalledWith(3)
})

it("the Calendar says the month on the first square of every week (part 8)", () => {
  draw(tripPage([], { days: 12, startDate: "2099-01-19" }), <TripCalendarView newActivity={() => null} jump={null} activities={[]} />)
  const cells = [...host.querySelectorAll("[data-date]")]
  for (const index of [0, 7]) expect(cells[index].textContent).toMatch(/^\d+ Jan/)
  expect(cells[8].textContent).not.toContain("Jan")
})

describe("the trip's left panel (parts 9 and 15)", () => {
  const cost = card("Tea", { costCents: 124000 })
  it("says the Total only with costs and no budget", () => {
    const money = (cards: Activity[], budgetCents: number | null) => {
      draw(tripPage(cards, { currency: "CAD", budgetCents } as never), <BudgetMoney />)
      return host.textContent
    }
    expect(money([cost], null)).toMatch(/Total(CA)?\$1,240/)
    expect(money([], null)).not.toContain("Total")
    expect(money([cost], 200000)).not.toContain("Total")
  })

  const names = () => [...host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[aria-label="Name"]')]
  it.each([0, 1])("renames the trip in place, header %i of the wide and the narrow one", async (which) => {
    draw(tripPage([]), <TripDetailsPanel />)
    expect(names()).toHaveLength(2)
    const box = names()[which]
    act(() => box.focus())
    typeInto(box, "Osaka")
    await press(box, "Escape")
    expect(box.value).toBe("Kyoto")
    typeInto(box, "  ")
    await act(async () => box.blur())
    expect(box.value).toBe("Kyoto")
    expect(saveTrip).not.toHaveBeenCalled()

    vi.mocked(saveTrip).mockRejectedValueOnce(new Error("offline"))
    act(() => box.focus())
    typeInto(box, "Tokyo  in spring")
    await press(box, "Enter")
    await settle()
    expect(saveTrip).toHaveBeenCalledTimes(1)
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "trip-1", name: "Tokyo in spring" })
    expect(box.value).toBe("Tokyo  in spring")
    expect(toast.error).toHaveBeenCalled()
  })

  it("is read only with no signal", () => {
    draw(tripPage([]), <TripDetailsPanel />, { readOnly: true })
    expect(names().every((box) => box.readOnly)).toBe(true)
  })
})

describe("place search (parts 3 and 13)", () => {
  const onPick = vi.fn()
  const box = () => document.getElementById("place") as HTMLInputElement
  function open(onOpenChange = vi.fn()) {
    services.google = true
    draw(
      tripPage([]),
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Place</DialogTitle>
          <DialogDescription>Pick one</DialogDescription>
          <PlaceSearchField id="place" defaultValue="Hotel Kanra" onPick={onPick} />
        </DialogContent>
      </Dialog>
    )
    return onOpenChange
  }

  it("says it's looking, then that it found nothing", async () => {
    let land!: (rows: never[]) => void
    vi.mocked(searchPlaces).mockReturnValueOnce(new Promise((resolve) => (land = resolve)) as never)
    open()
    typeInto(box(), "zzzz")
    expect(box().getAttribute("aria-busy")).toBe("true")
    await settle(300)
    await act(async () => land([]))
    expect(box().getAttribute("aria-busy")).toBeNull()
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe("No places found")
  })

  it("Escape puts the saved place back and leaves the window open; a second one closes it", async () => {
    const close = open()
    act(() => box().focus())
    typeInto(box(), "Hotel Kanrax")
    await press(box(), "Escape")
    expect(box().value).toBe("Hotel Kanra")
    expect(close).not.toHaveBeenCalled()
    await act(async () => box().blur())
    expect(onPick).not.toHaveBeenCalled()
    act(() => box().focus())
    await press(box(), "Escape")
    expect(close).toHaveBeenCalledWith(false)
  })
})

describe("the photo window (parts 5 and 19)", () => {
  const url = (index: number) => `https://x.example/${index}.jpg`
  const photos = (count: number) => Array.from({ length: count - 1 }, (_, index) => ({ activityId: "Tea", url: url(index + 2), credit: null }))
  function open(count: number) {
    services.unsplash = true
    const tea = card("Tea", { photoUrl: url(1) })
    draw(tripPage([tea], {}, { photos: photos(count) } as never), <ActivityPhotosRow activity={tea} />)
  }

  it("steps with the arrow keys and makes a photo the card's picture", async () => {
    open(3)
    await act(async () => button("Open the card's picture")!.click())
    expect(button("Use as the card's picture")).toBeUndefined()
    await press(window, "ArrowLeft")
    expect(text()).toContain("Photo 1 of 3")
    for (let step = 0; step < 4; step += 1) await press(window, "ArrowRight")
    expect(text()).toContain("Photo 3 of 3")
    await click("Use as the card's picture")
    await settle()
    expect(vi.mocked(saveActivityPhotos).mock.calls[0][1].map((photo) => photo.url)).toEqual([url(3), url(1), url(2)])
    expect(text()).toContain("Photo 1 of 3")
  })

  it("keeps + and Unsplash at 30 photos, and each says why it can't", async () => {
    open(30)
    for (const name of ["Add a photo", "Unsplash"]) {
      vi.mocked(toast.error).mockClear()
      await click(name)
      expect(said()).toBe("An activity can have at most 30 photos. Remove one to add another.")
    }
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })
})

describe("opening hours (parts 7 and 14)", () => {
  const week = [null, [{ open: "09:00", close: "12:00" }], [{ open: "09:00", close: "12:00" }], null, null, null, null]
  it("marks the activity's own weekday, and none in Ideas or with no dates", () => {
    // 19 Jan 2099 is a Monday.
    const marked = (day: number | null, startDate: string | null) => {
      const tea = card("Tea", { day, openingHours: week })
      draw(tripPage([tea], { startDate }), <ActivityPlaceFields activity={tea} />)
      return [...host.querySelectorAll('[aria-current="date"]')].map((each) => each.textContent)
    }
    expect(marked(1, "2099-01-19")).toEqual(["Monday"])
    expect(marked(2, "2099-01-19")).toEqual(["Tuesday"])
    expect(marked(1, null)).toEqual([])
    expect(marked(null, "2099-01-19")).toEqual([])
  })

  it("adds a second opening after the first and takes it away again", async () => {
    const tea = card("Tea", { openingHours: week })
    draw(tripPage([tea]), <ActivityPlaceFields activity={tea} />)
    await click("Edit")
    await click("Add hours to Monday")
    expect(vi.mocked(saveActivity).mock.lastCall![0].openingHours![1]).toEqual([
      { open: "09:00", close: "12:00" },
      { open: "13:00", close: "16:00" },
    ])
    await settle()
    await click("Remove Monday's opening 2")
    expect(vi.mocked(saveActivity).mock.lastCall![0].openingHours![1]).toEqual([{ open: "09:00", close: "12:00" }])
  })

  it("keeps a late opening inside the day", () => {
    expect(nextOpening("22:30")).toEqual({ open: "23:00", close: "23:59" })
    expect(nextOpening("14:00")).toEqual({ open: "15:00", close: "18:00" })
  })
})

it("says when an activity ends, over midnight too (part 26)", () => {
  expect(endsLine("10:00", 90)).toBe("Ends 11:30 AM")
  expect(endsLine("23:30", 105)).toBe("Ends 1:15 AM the next day")
  expect(endsLine("23:00", 60)).toBe("Ends 12:00 AM the next day")
  expect(endsLine(null, 90)).toBeNull()
  expect(endsLine("10:00", null)).toBeNull()
})

describe("a Maps link in New activity (parts 22 and 24)", () => {
  const link = "https://maps.app.goo.gl/abc"
  const box = (name: string) => document.body.querySelector<HTMLInputElement>(`[id^="new-activity"][id$="-${name}"]`)!
  async function open() {
    draw(tripPage([]), <SchedulePanel search={{ view: "board" }} onSearch={() => {}} />)
    await settle()
    await click("Add")
    await click("New activity")
    await settle()
  }

  it("moves from Name to the link box, and says it's being read", async () => {
    await open()
    typeInto(box("title"), link)
    await leave(box("title"))
    expect(box("title").value).toBe("")
    expect(box("link").value).toBe(link)
    const save = waiting()
    vi.mocked(makeActivityFromLink).mockReturnValueOnce(save.promise as never)
    await click("Create activity")
    expect(text()).toContain("Reading the Maps link. This takes a few seconds.")
    expect(makeActivityFromLink).toHaveBeenCalledWith(expect.objectContaining({ link, title: "" }))
    await act(async () => save.refuse(new Error("offline")))
    expect(text()).not.toContain("Reading the Maps link.")
  })

  it("leaves a name with a link in it alone", async () => {
    await open()
    typeInto(box("title"), `Lunch ${link}`)
    await leave(box("title"))
    expect(box("title").value).toBe(`Lunch ${link}`)
    expect(box("link").value).toBe("")
  })
})

it("Paste Maps links shows the stop landed, and an added place opens (parts 17 and 28)", async () => {
  const onOpenActivity = vi.fn()
  const onClose = vi.fn()
  const first = waiting()
  vi.mocked(addActivityFromLink).mockReturnValueOnce(first.promise.then(() => ({ id: "a", title: "Fuunji", photo: true })) as never)
  draw(tripPage([]), <PasteLinksDialog open tripId="trip-1" onClose={onClose} onLanded={async () => {}} onOpenActivity={onOpenActivity} />)
  typeInto(document.getElementById("paste-links-text") as HTMLTextAreaElement, "https://maps.app.goo.gl/a\nhttps://maps.app.goo.gl/b")
  await click("Add places")
  await click("Stop after this one")
  expect(button("Stopping after this one")!.disabled).toBe(true)
  await act(async () => first.answer())
  await settle(20)
  expect(addActivityFromLink).toHaveBeenCalledTimes(1)
  await click("Fuunji")
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onOpenActivity).toHaveBeenCalledWith("a")
})

it("Saved places says where a place already is, on both tabs (part 25)", async () => {
  vi.mocked(loadSavedPlaces).mockResolvedValueOnce(["Tea", "Walk", "New"].map((title) => savedPlace(title)) as never)
  vi.mocked(loadGoAgain).mockResolvedValueOnce([{ ...savedPlace("Tea"), id: "again", tripName: "Osaka", day: 1 }] as never)
  draw(tripPage([card("Tea", { day: 2 }), card("Walk", { day: null })]), <SavedPlacesDialog open tripId="trip-1" onClose={() => {}} />)
  await settle()
  const row = (title: string) => [...document.body.querySelectorAll("li")].find((each) => each.textContent?.startsWith(title))!.textContent
  expect(row("Tea")).toBe("TeaOn Day 2")
  expect(row("Walk")).toBe("WalkIn Ideas")
  expect(row("New")).toBe("NewAdd to trip")
  const again = [...document.body.querySelectorAll<HTMLElement>('[role="tab"]')].find((each) => each.textContent === "Go again")!
  await act(async () => void again.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
  await settle()
  expect(row("Tea")).toContain("On Day 2")
})

describe("Ask again (part 27)", () => {
  /** Draft a plan lists its days first (Travel features 9, part 155); this is its button to ask. */
  const askForPlan = () =>
    act(async () => [...document.body.querySelectorAll("button")].find((each) => /^Draft (\d+|1) days?$/.test(each.textContent ?? ""))?.click())
  const plan = (title: string) => ({ items: [{ day: 1, title, typeId: null, startTime: null, durationMinutes: null }], days: [1] })
  const ideas = (title: string) => ({ items: [{ title, typeId: null, reason: "" }] })
  it.each([
    ["Draft a plan", draftPlan, plan, DraftPlanDialog],
    ["Suggest Ideas", suggestIdeas, ideas, SuggestIdeasDialog],
  ] as const)("%s takes another answer, and keeps the list when it's refused", async (_name, ask, answer, Window) => {
    const Dialog = Window as typeof DraftPlanDialog
    vi.mocked(ask)
      .mockResolvedValueOnce(answer("Tea") as never)
      .mockRejectedValueOnce(new Error(TRAVEL_ERRORS.draftNeedsDestination))
      .mockResolvedValueOnce(answer("Walk") as never)
    draw(tripPage([]), <Dialog open tripId="trip-1" startDate={null} today={null} types={types} onClose={() => {}} onMade={async () => {}} />)
    await askForPlan()
    await settle()
    const name = () => document.body.querySelector<HTMLInputElement>('input[aria-label="Name"]')!
    typeInto(name(), "Tea house")
    await click("Ask again")
    await settle()
    expect(said()).toBe(TRAVEL_ERRORS.draftNeedsDestination)
    expect(name().value).toBe("Tea house")
    await click("Ask again")
    await settle()
    expect(name().value).toBe("Walk")
    expect(ask).toHaveBeenCalledTimes(3)
    // The list is still held while another is on its way, so closing asks first.
    vi.mocked(ask).mockReturnValueOnce(new Promise(() => {}) as never)
    await click("Ask again")
    await click("Cancel")
    expect(text()).toContain("Discard")
  })
})

it("Itinerary opens on today and marks it, and on Day 1 of a trip not on now (part 6)", async () => {
  const show = async (startDate: string) => {
    vi.mocked(loadTrip).mockResolvedValue(tripPage([card("Tea", { day: 3 })], { days: 5, startDate }))
    act(() => root.render(null))
    await act(async () => root.render(<TooltipProvider><TripRecord trip={tripRow("Kyoto", { startDate })} actions={[]} busy={false} /></TooltipProvider>))
    await settle()
    return [...host.querySelectorAll('button[aria-pressed="true"]')].map((each) => each.getAttribute("aria-label"))
  }
  const open = await show(addDays(today(), -2))
  expect(open).toHaveLength(1)
  expect(open[0]).toMatch(/, Day 3, today, 1 activity$/)
  expect(host.textContent).toContain("Today")
  expect((await show(addDays(today(), 9)))[0]).toMatch(/, Day 1, nothing planned$/)
  expect(host.textContent).not.toContain("Today")
})

describe("New trip's End date (part 10)", () => {
  it("sets Days, follows them, and goes with the start date", async () => {
    act(() => root.render(<TooltipProvider><NewTripDialog open usualCurrency="CAD" onClose={() => {}} /></TooltipProvider>))
    const end = () => document.getElementById("new-trip-end")
    expect(end()).toBeNull()
    const pick = async (day: string) => {
      const cell = [...document.body.querySelectorAll<HTMLButtonElement>('[role="gridcell"] button, td button')].find((each) => each.textContent === day)!
      await act(async () => cell.click())
      await settle()
    }
    await act(async () => document.getElementById("new-trip-start")!.click())
    await pick("15")
    const days = field("new-trip-days")
    expect(end()!.textContent).toMatch(/19th/)
    await act(async () => end()!.click())
    expect([...document.body.querySelectorAll<HTMLButtonElement>("td button")].find((each) => each.textContent === "14")!.disabled).toBe(true)
    await pick("21")
    expect(days.value).toBe("7")
    typeInto(days, "3")
    await leave(days)
    expect(end()!.textContent).toMatch(/17th/)
    typeInto(field("new-trip-name"), "Tokyo")
    await click("Create trip")
    expect(makeTrip).toHaveBeenCalledWith(expect.objectContaining({ days: 3, startDate: expect.stringMatching(/-15$/) }))
  })
})

describe("a search that only matches on another tab (part 12)", () => {
  const trips = [tripRow("Seoul"), tripRow("Kyoto", { startDate: "2020-01-05", tags: ["family"] }), tripRow("Oslo", { archived: true, tags: ["family"] })]
  const table = (search: TripsSearch) =>
    inAddress(search, (now) => <TripsTableSection trips={trips} search={now} frame={(panels) => <>{panels.middle}</>} />)

  it("Trips names each tab and opens it with the search kept", async () => {
    table({ q: "Kyoto" })
    await settle()
    expect(host.textContent).toContain("No upcoming trips match. 1 in Past.")
    await click("1 in Past")
    expect(host.querySelector("[data-row-name]")?.textContent).toContain("Kyoto")
    act(() => root.render(null))
    table({ tag: "family" })
    await settle()
    expect(host.textContent).toContain("No upcoming trips match. 1 in Past, 1 in Archived.")
    act(() => root.render(null))
    table({ q: "Nowhere" })
    await settle()
    expect(host.textContent).toContain("No trips match that search.")
  })

  it("Places does the same, in the list and over its map", async () => {
    vi.mocked(loadTripPlaces).mockResolvedValue([
      { ...savedPlace("Fuunji"), tripId: "t", tripName: "Tokyo", tripStart: null, day: 1, done: true, goAgain: true, rating: null },
    ] as never)
    vi.mocked(loadSavedPlaces).mockImplementation((async (input?: { inBin?: boolean }) => (input?.inBin ? [] : [savedPlace("Okutan")])) as never)
    inAddress<TripsSearch>({ q: "Fuunji" }, (now) => (
      <PlacesSection trips={[]} search={now} frame={(panels) => <>{panels.middle}</>} onSavedCount={() => {}} />
    ))
    await settle()
    expect(host.textContent).toContain("No saved places match. 1 in Go again, 1 in Been.")
    await click("1 in Been")
    expect(host.querySelector("[data-row-name]")?.textContent).toContain("Fuunji")
    vi.mocked(loadSavedPlaces).mockImplementation(async () => [])
    vi.mocked(loadTripPlaces).mockResolvedValue([])
  })
})

it("Add to a trip tells two trips of one name apart, and shows the name alone once picked (part 18)", async () => {
  act(() => root.render(<TooltipProvider><AddToTrip trips={[tripRow("Tokyo"), tripRow("Tokyo", { id: "two", startDate: null })]} add={vi.fn()} /></TooltipProvider>))
  await click("Add to a trip")
  const box = document.getElementById("add-to-trip-trip")!
  expect(box.textContent).toBe("Tokyo")
  await press(box, "Enter")
  await settle()
  expect(options().map((each) => each.textContent)).toEqual(["Tokyo19 to 21 Jan 2099", "TokyoNo dates"])
  act(() => options()[1].focus())
  await press(options()[1], "Enter")
  await settle()
  expect(document.getElementById("add-to-trip-trip")!.textContent).toBe("Tokyo")
})

it("the Year widget marks today in this year alone (part 20)", () => {
  expect(shareOfYear("2026-01-01", 2026)).toBe(0)
  expect(shareOfYear("2026-12-22", 2026)).toBeCloseTo(355 / 365)
  expect(shareOfYear("2026-12-22", 2027)).toBeNull()
  act(() => root.render(<TooltipProvider><TripsYearView trips={[]} onOpen={() => {}} /></TooltipProvider>))
  expect(host.querySelector("[data-today]")).not.toBeNull()
  act(() => button("Next year")!.click())
  expect(host.querySelector("[data-today]")).toBeNull()
})

/** Google Maps with nothing behind it, and what was put on it. */
function fakeGoogle() {
  services.mapsKey = "key"
  const Map = vi.fn(function () { return { fitBounds: () => {}, setCenter: () => {}, setZoom: () => {} } })
  const Marker = vi.fn(function (_options: { title: string }) { return { addListener: () => {}, setMap: () => {}, setIcon: () => {}, setZIndex: () => {} } })
  const Polyline = vi.fn(function () { return { setMap: () => {} } })
  window.google = { maps: { Map, Marker, Polyline, LatLngBounds: vi.fn(function () { return { extend: () => {} } }), SymbolPath: { CIRCLE: 0 } } } as never
  return { Map, Marker, Polyline }
}
const at = (lat: number | null) => ({ place: { name: "", address: "", lat, lng: lat, placeId: null } })

it("the Map tab shows Ideas alone, with no line, and leaves them out of every day (part 16)", async () => {
  const { Marker, Polyline } = fakeGoogle()
  const cards = [card("Tea", at(35)), card("Walk", { day: null, ...at(36) }), card("Sake", { day: null, ...at(37) })]
  const map = async (day: "ideas" | null) => {
    Marker.mockClear()
    draw(tripPage(cards), <TripMapView activities={cards} day={day} onDay={() => {}} />)
    await settle()
    return Marker.mock.calls.map(([options]) => options.title)
  }
  expect(await map(null)).toEqual(["Day 1: Tea"])
  Polyline.mockClear()
  expect(await map("ideas")).toEqual(["Ideas: Walk", "Ideas: Sake"])
  expect(Polyline).not.toHaveBeenCalled()
  delete window.google
})

it("a place's small map is one map as you click through Places (part 30)", async () => {
  const { Map, Marker } = fakeGoogle()
  vi.mocked(loadSavedPlaces).mockImplementation((async (input?: { inBin?: boolean }) =>
    input?.inBin ? [] : [savedPlace("Tea", at(35)), savedPlace("Walk", at(null)), savedPlace("Sake", at(36))]) as never)
  inAddress<TripsSearch>({ section: "places" }, (now) => (
    <PlacesSection trips={[]} search={now} frame={(panels) => <>{panels.middle}{panels.right?.content}</>} onSavedCount={() => {}} />
  ))
  await settle()
  const row = (name: string) => [...host.querySelectorAll("tr")].find((each) => each.querySelector("[data-row-name]")?.textContent?.includes(name))!
  for (const name of ["Walk", "Sake", "Tea"]) {
    await act(async () => row(name).click())
    // A row waits a moment for a second click.
    await settle(260)
  }
  expect(Marker).toHaveBeenCalledTimes(3)
  expect(Map).toHaveBeenCalledTimes(1)
  delete window.google
  vi.mocked(loadSavedPlaces).mockImplementation(async () => [])
})

it("a place opened while another's stars save shows its own (part 30)", async () => {
  const been = (title: string, rating: number | null) => ({
    ...savedPlace(title), tripId: "t", tripName: "Tokyo", tripStart: null, day: 1, done: true, goAgain: false, rating,
  })
  vi.mocked(loadTripPlaces).mockResolvedValue([been("Tea", null), been("Sake", 2)] as never)
  vi.mocked(saveActivity).mockReturnValueOnce(waiting().promise as never)
  inAddress<TripsSearch>({ section: "places", tab: "been", open: "Tea" }, (now) => (
    <PlacesSection trips={[]} search={now} frame={(panels) => <>{panels.middle}{panels.right?.content}</>} onSavedCount={() => {}} />
  ))
  await settle()
  const given = () => host.querySelector('[aria-label="Your stars"] [aria-pressed="true"]')?.getAttribute("aria-label")
  await click("5 of 5")
  expect(given()).toBe("5 of 5")
  const sake = [...host.querySelectorAll("tr")].find((each) => each.querySelector("[data-row-name]")?.textContent?.includes("Sake"))!
  await act(async () => sake.click())
  await settle(260)
  expect(given()).toBe("2 of 5")
  vi.mocked(loadTripPlaces).mockResolvedValue([])
})

it("the Been map makes the clicked pin bigger (part 29)", async () => {
  const { Marker } = fakeGoogle()
  const pins: { title: string; press: () => void; setIcon: ReturnType<typeof vi.fn> }[] = []
  Marker.mockImplementation(function ({ title }: { title: string }) {
    const pin = { title, press: () => {}, setIcon: vi.fn() }
    pins.push(pin)
    return { addListener: (_event: string, run: () => void) => (pin.press = run), setMap: () => {}, setIcon: pin.setIcon, setZIndex: () => {} }
  } as never)
  const visited = (title: string, lat: number) => ({ activityId: title, tripId: "t", tripName: "Tokyo", title, lat, lng: 139, rating: null })
  vi.mocked(loadVisited).mockResolvedValueOnce([visited("Tea", 35), visited("Sake", 36)] as never)
  act(() => root.render(<TooltipProvider><TripsMap /></TooltipProvider>))
  const been = [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find((each) => each.textContent === "Been")!
  await act(async () => void been.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
  await settle()
  expect(pins.map((pin) => pin.title)).toEqual(["Tea, Tokyo", "Sake, Tokyo"])
  expect(pins[1].setIcon).not.toHaveBeenCalled()
  await act(async () => pins[1].press())
  expect(pins[1].setIcon).toHaveBeenLastCalledWith(expect.objectContaining({ scale: 17 }))
  expect(pins[0].setIcon).not.toHaveBeenCalled()
  delete window.google
})

describe("icon buttons say their name (part 21)", () => {
  /** What shows when the keyboard reaches a button. */
  async function hint(name: string) {
    await act(async () => {
      // The hint shows on focus only as Tab lands on the button.
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))
      ;(document.activeElement as HTMLElement | null)?.blur()
      button(name)!.focus()
    })
    await settle()
    return document.body.querySelector('[role="tooltip"]')?.textContent
  }

  it("in the Bin and in Saved places", async () => {
    vi.mocked(loadBin).mockResolvedValueOnce({ activities: [{ ...card("Tea"), deletedAt: new Date().toISOString() }], notes: [], repeats: [] } as never)
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />)
    await settle()
    expect(await hint("Delete Tea for good")).toBe("Delete for good")
    act(() => root.render(null))
    vi.mocked(loadSavedPlaces).mockResolvedValueOnce([savedPlace("Walk")] as never)
    draw(tripPage([]), <SavedPlacesDialog open tripId="trip-1" onClose={() => {}} />)
    await settle()
    expect(await hint("Delete Walk")).toBe("Delete. Waits 30 days in the Bin under Places.")
  })

  it("in Activity types", async () => {
    vi.mocked(getActivityTypes).mockResolvedValueOnce(types as never)
    act(() => root.render(<TooltipProvider><ActivityTypesSettings /></TooltipProvider>))
    await settle()
    expect(await hint("Move Hotel up")).toBe("Move up")
    expect(await hint("Move Hotel down")).toBe("Move down")
    expect(await hint("Remove Hotel")).toBe("Remove")
  })
})

it("a kept name isn't said to be filled (part 23)", () => {
  expect(missingLine(["opening hours"], true)).toBe("Filled the place. Opening hours need a Google Maps key.")
  expect(missingLine([], true)).toBeNull()
})
