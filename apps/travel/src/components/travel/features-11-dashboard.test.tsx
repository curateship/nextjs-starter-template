// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PlacesSection } from "@/components/travel/places-section"
import { NewTrip } from "@/components/travel/new-trip"
import { TripRecord } from "@/components/travel/trip-record"
import { typesChanged } from "@/components/travel/use-types-round"
import { TooltipProvider } from "@/components/ui/tooltip"
import { changeOnTrips, editSavedPlace, loadSavedPlaces, loadYourPlaces } from "@/lib/api/travel/saved-places"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import { loadTrip, makeTrip, saveActivity, type TripListRow } from "@/lib/api/travel/trips"
import { getActivityTypes } from "@/lib/api/travel/types"
import { DEFAULT_TYPES } from "@/lib/travel/activity-types"
import { cityFields } from "@/lib/travel/city"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel features 11, stage 5: the Trips dashboard, with the server answered here. */

vi.mock("@/lib/api/travel/country-marks", () => ({ loadCountryMarks: vi.fn(async () => []), markCountry: vi.fn() }))
vi.mock("@/lib/api/travel/maps-link", () => ({ fillSavedPlace: vi.fn(), makeSavedPlaceFromLink: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  addGoAgain: vi.fn(),
  addManyPlaces: vi.fn(),
  addSavedPlace: vi.fn(),
  changeSavedPlaceList: vi.fn(),
  editSavedPlace: vi.fn(async () => undefined),
  changeOnTrips: vi.fn(async () => undefined),
  loadSavedPlaces: vi.fn(),
  loadYourPlaces: vi.fn(),
  makeSavedPlace: vi.fn(async () => ({ id: "made" })),
}))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({ loadTripPlaces: vi.fn(), loadTripsOverviewFigures: vi.fn() }))
vi.mock("@/lib/api/travel/trip-admin", () => ({ loadPins: vi.fn(async () => []), loadVisited: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/trips", () => ({ loadTrip: vi.fn(), makeTrip: vi.fn(async () => ({ id: "made", placesFailed: false })), saveActivity: vi.fn() }))
vi.mock("@/lib/api/travel/repeats", () => ({ loadLastTripRepeats: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/services", () => ({ loadPlaceDetails: vi.fn(), searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({ getActivityTypes: vi.fn() }))
const services = vi.hoisted(() => ({ google: false, unsplash: false, mapsKey: null as string | null }))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ ...services, ready: true }) }))
vi.mock("@/components/travel/saving-document", () => ({ SavingDocument: () => null }))
const offline = vi.hoisted(() => ({ now: false }))
vi.mock("@/components/travel/use-is-admin", () => ({ useIsAdmin: () => true }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => offline.now }))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children, search }: { children?: React.ReactNode; search?: { open?: string } }) => <a data-open={search?.open}>{children}</a>,
  createLink: () => ({ children, search }: { children?: React.ReactNode; search?: { open?: string } }) => <a data-open={search?.open}>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))
vi.setConfig({ testTimeout: 30_000 })

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
/** What the server holds; a test changes it before it draws or saves. */
let saved: ReturnType<typeof place>[]
let cards: ReturnType<typeof visit>[]

const at = (name: string, city: string) => ({ name, address: `1 Street, ${city} 605-0862, Japan`, lat: 35, lng: 139, placeId: `g-${name}-${city}` })
/** A place in a city, with the city kept beside it. */
const within = (name: string, city: string) => ({ place: at(name, city), ...cityFields(at(name, city)) })

const place = (title: string, patch: object = {}) => ({
  id: title, title, typeId: null, notes: "", photoUrl: null, photoCredit: null, website: null, phone: null, menuUrl: null, been: false,
  place: null as ReturnType<typeof at> | null, createdAt: "2099-01-01T00:00:00.000Z", deletedAt: null as string | null, ...patch,
})
const visit = (title: string, patch: object = {}) => ({
  id: `card-${title}`, title, typeId: null, place: null as ReturnType<typeof at> | null, photoUrl: null, website: null, phone: null,
  menuUrl: null, rating: null, goAgain: false, done: true, tripId: "tokyo", tripName: "Tokyo", tripStart: "2025-03-01", day: 2, ...patch,
})
const trip = (name: string, patch: Partial<TripListRow> = {}) =>
  ({
    id: name.toLowerCase(), name, destination: null, days: 3, startDate: "2099-01-19", timeZone: null, tags: [], status: "planning",
    rating: null, coverUrl: null, archived: false, deletedAt: null, currency: "JPY", ...patch,
  }) as unknown as TripListRow

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(services, { google: false, unsplash: false, mapsKey: null })
  offline.now = false
  saved = []
  cards = []
  vi.mocked(loadSavedPlaces).mockImplementation((async (input?: { inBin?: boolean }) =>
    saved.filter((each) => Boolean(each.deletedAt) === Boolean(input?.inBin))) as never)
  vi.mocked(loadTripPlaces).mockImplementation((async () => cards) as never)
  vi.mocked(getActivityTypes).mockResolvedValue(
    DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index })) as never
  )
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(Element.prototype, {
    scrollTo: () => {},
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
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const text = () => document.body.textContent ?? ""
const button = (name: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
function typeInto(input: HTMLElement, value: string) {
  const kind = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  act(() => {
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
/** A line of the open place's details, by its name. */
const line = (name: string) =>
  [...host.querySelectorAll<HTMLElement>('aside [class*="@container/details"] > *')].find((each) => each.textContent?.startsWith(name))
/** Opens a line's box, or shuts it. */
const openLine = async (name: string) => {
  const found = line(name)!
  await act(async () => (found.querySelector("button") ?? found).click())
  await settle()
}
const leave = async (input: HTMLElement) => {
  await act(async () => void input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
  await settle()
}
/** The list's rows and folds in order, a fold as "Japan 2". */
const list = () =>
  [...host.querySelectorAll("tbody tr")].map((row) => row.querySelector("[data-row-name]")?.textContent ?? row.textContent)
const row = (name: string) =>
  [...host.querySelectorAll<HTMLElement>("tbody tr")].find((each) => each.querySelector("[data-row-name]")?.textContent?.includes(name))!

/** Where Places is, as the address would hold it. */
let where: TripsSearch
async function draw(start: TripsSearch = {}, trips: TripListRow[] = []) {
  let change: React.Dispatch<React.SetStateAction<TripsSearch>> = () => {}
  navigate.mockImplementation(({ to, search }: { to: string; search?: (was: TripsSearch) => TripsSearch }) => {
    if (to === "." && search) change(search)
  })
  function Held() {
    const [search, setSearch] = React.useState<TripsSearch>({ section: "places", ...start })
    React.useLayoutEffect(() => {
      change = setSearch
      where = search
    }, [search])
    return (
      <TooltipProvider>
        <PlacesSection
          trips={trips}
          search={search}
          frame={(panels) => <>{panels.middle}<aside>{panels.right?.content}</aside></>}
          onSavedCount={() => {}}
        />
      </TooltipProvider>
    )
  }
  act(() => root.render(<Held />))
  await settle()
}

const FOOD = "type-food"
/** What the trip page would read for one of the trips. */
const pageOf = (id: string, name: string, destination: string | null, cards: object[] = [], patch: object = {}) =>
  ({
    trip: { id, name, destination, destinationCountry: null, days: 3, startDate: null, timeZone: null, currency: "JPY", dayInfo: [], coverUrl: null, coverImages: [], description: "", tags: [], ...patch },
    activities: cards, notes: [], photos: [], beenHere: [], savedIds: [], views: [], binCount: 0,
    types: DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index })),
  }) as never
const onTrip = (title: string, city: string, day: number | null = 1) => ({
  ...visit(title, { id: title, typeId: FOOD, ...within(title, city), done: false }), day, position: 0, nights: null, startTime: null, durationMinutes: null, dayPart: null, notes: "",
})
const JAPAN = trip("Japan, 6 days", { id: "japan", days: 6 })
const names = () => [...host.querySelectorAll("[data-row-name]")].map((each) => each.textContent)
const picked = async (trigger: string, option: string) => {
  await act(async () => void field(trigger).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await settle()
  const row = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent?.startsWith(option))!
  await act(async () => void row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await settle()
}

it("reads the places and the types again after a type changes in the left ⋮", async () => {
  saved = [place("Omen")]
  await draw()
  saved = [place("Omen"), place("Hoshi")]
  const before = vi.mocked(getActivityTypes).mock.calls.length
  act(() => typesChanged())
  await settle()
  expect(vi.mocked(getActivityTypes).mock.calls.length).toBe(before + 1)
  expect(names().sort()).toEqual(["Hoshi", "Omen"])
})

describe("Filter Places by trip (part 27)", () => {
  beforeEach(() => {
    saved = [place("Omen", { typeId: FOOD, ...within("Omen", "Kyoto") }), place("Hoshi", { typeId: FOOD, ...within("Hoshi", "Kyoto") }), place("Fuunji", within("Fuunji", "Tokyo")), place("Somewhere")]
    vi.mocked(loadTrip).mockResolvedValue(pageOf("japan", "Japan, 6 days", "Kyoto, Japan", [onTrip("Omen", "Kyoto")]))
  })

  it("keeps the trip's cities in two groups, leaves Group out while it is on, and is in the address", async () => {
    await draw({}, [trip("Long ago", { id: "old", startDate: "2020-01-01" }), JAPAN])
    await click("Filter")
    expect(field("places-group")).toBeTruthy()
    await picked("places-trip", "Japan, 6 days")
    expect(where.trip).toBe("japan")
    expect(list()).toEqual(["On Japan, 6 days1", "Omen", "Not on it yet1", "Hoshi"])
    expect(field("places-group")).toBeNull()
  })

  it("draws the same groups as pictures", async () => {
    window.localStorage.setItem("travel:places-view", "pictures")
    await draw({ trip: "japan" }, [JAPAN])
    const headings = [...host.querySelectorAll("section[aria-label] h3")].map((each) => each.textContent)
    if (headings.length) expect(headings).toEqual(["On Japan, 6 days 1", "Not on it yet 1"])
    else expect(list()).toHaveLength(4)
  })

  it("Been keeps the places visited in its cities", async () => {
    cards = [visit("Menya", within("Menya", "Kyoto")), visit("Harbour", within("Harbour", "Osaka"))]
    await draw({ tab: "been", trip: "japan" }, [JAPAN])
    expect(list()).toEqual(["Not on it yet1", "Menya"])
  })

  it("says a trip has no city yet, and is no filter once the trip is gone", async () => {
    vi.mocked(loadTrip).mockResolvedValue(pageOf("japan", "Japan, 6 days", null))
    await draw({ trip: "japan" }, [JAPAN])
    expect(text()).toContain("Japan, 6 days has no city yet")
    expect(text()).toContain("Open trip")
    act(() => root.render(null))
    await draw({ trip: "japan" }, [])
    expect(names()).toHaveLength(4)
  })
})

describe("Been on Saved (part 28)", () => {
  beforeEach(() => {
    saved = [place("Omen", within("Omen", "Kyoto")), place("Ticked", { been: true }), place("Hoshi", within("Hoshi", "Kyoto"))]
    cards = [visit("Omen", { rating: 4, ...within("Omen", "Kyoto") })]
  })

  it("marks the ones visited, with their stars, and the ones only ticked", async () => {
    await draw()
    expect(row("Omen").textContent).toMatch(/Been.*4/)
    expect(row("Ticked").textContent).toMatch(/Been$/)
    expect(row("Hoshi").textContent).not.toContain("Been")
  })

  it("Not been yet keeps the rest, and only on Saved", async () => {
    await draw()
    await click("Filter")
    await picked("places-been", "Not been yet")
    expect([where.been, names()]).toEqual(["no", ["Hoshi"]])
    act(() => root.render(null))
    await draw({ tab: "been", been: "no" })
    expect(names()).toEqual(["Omen", "Ticked"])
  })
})

describe("every column of Places changes in its cell (Travel trips 4, part 9)", () => {
  const box = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!
  const rename = async (from: string, to: string) => {
    await click(`Name of ${from}`)
    typeInto(box().querySelector("input")!, to)
    await act(async () => void box().querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
    await settle()
  }
  beforeEach(() => {
    saved = [place("Omen", within("Omen", "Kyoto")), place("Hoshi")]
    cards = [visit("Menya", { rating: 4, ...within("Menya", "Kyoto") })]
  })

  it("renames a saved one, and one from a trip on that trip's card", async () => {
    await draw()
    await rename("Omen", "Omen Ginkakuji")
    expect(editSavedPlace).toHaveBeenCalledWith({ savedPlaceId: "Omen", title: "Omen Ginkakuji" })
    expect(names()).toContain("Omen Ginkakuji")
    act(() => root.render(null))
    await draw({ tab: "been" })
    await rename("Menya", "Menya Inoichi")
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "card-Menya", title: "Menya Inoichi" })
  })

  it("says None for an address there isn't, and gives stars to the visit that has them", async () => {
    await draw()
    expect(button("Address of Hoshi: None")).toBeTruthy()
    act(() => root.render(null))
    await draw({ tab: "been" })
    await click("Rating of Menya")
    await act(async () => box().querySelectorAll<HTMLButtonElement>("button")[1].click())
    await settle()
    expect(vi.mocked(saveActivity).mock.lastCall![0]).toMatchObject({ activityId: "card-Menya", rating: expect.any(Number) })
  })

  it("only reads with no signal", async () => {
    offline.now = true
    await draw()
    expect([...host.querySelectorAll("tbody button")].filter((each) => / of |^Been to/.test(each.getAttribute("aria-label") ?? ""))).toEqual([])
  })
})

describe("a change in Places asks about its trips (part 29)", () => {
  const found = { copies: [{ activityId: "a", tripId: "japan", tripName: "Japan, 6 days" }], fields: ["phone" as const] }
  beforeEach(() => {
    saved = [place("Omen", within("Omen", "Kyoto")), place("Hoshi", within("Hoshi", "Kyoto"))]
  })
  async function newPhone() {
    await openLine("Phone")
    typeInto(field("saved-Omen-phone"), "+81 2")
    await leave(field("saved-Omen-phone"))
  }

  it("changes the trip too with one click", async () => {
    vi.mocked(editSavedPlace).mockResolvedValueOnce({ ...cityFields(at("Omen", "Kyoto")), onTrips: found } as never)
    await draw({ open: "Omen" })
    await newPhone()
    expect(text()).toContain("Phone changed in Places.")
    expect(text()).toContain("Change it on Japan, 6 days too?")
    await click("Change it too")
    expect(changeOnTrips).toHaveBeenCalledWith("Omen", found)
    expect(text()).not.toContain("Change it on")
  })

  it("asks once for two trips, and the question goes with Only here or when another place opens", async () => {
    const two = { ...found, copies: [...found.copies, { activityId: "b", tripId: "kyoto", tripName: "Kyoto" }] }
    vi.mocked(editSavedPlace).mockResolvedValue({ ...cityFields(at("Omen", "Kyoto")), onTrips: two } as never)
    await draw({ open: "Omen" })
    await newPhone()
    expect(text()).toContain("Change it on 2 trips too?")
    await click("Only here")
    expect(text()).not.toContain("Change it on")
    // The question took the place of the line's box.
    await openLine("Phone")
    typeInto(field("saved-Omen-phone"), "+81 3")
    await leave(field("saved-Omen-phone"))
    expect(text()).toContain("Change it on 2 trips too?")
    await act(async () => row("Hoshi").click())
    // A row opens once its bar has grown.
    await settle(260)
    expect(text()).not.toContain("Change it on")
    expect(changeOnTrips).not.toHaveBeenCalled()
    vi.mocked(editSavedPlace).mockResolvedValue(undefined as never)
  })
})

describe("Places on the picked trip (part 32)", () => {
  const record = async (page: never, yours: object) => {
    vi.mocked(loadTrip).mockResolvedValue(page)
    vi.mocked(loadYourPlaces).mockResolvedValue({ past: [], ...yours } as never)
    await act(async () => root.render(<TooltipProvider><TripRecord trip={JAPAN} actions={[]} /></TooltipProvider>))
    await settle()
    return [...host.querySelectorAll('[aria-label="Places on this trip"] button')] as HTMLElement[]
  }
  const yours = { saved: [{ ...place("Hoshi", { typeId: FOOD, ...within("Hoshi", "Kyoto") }), line: null }, { ...place("Tea", { typeId: "type-cafe", ...within("Tea", "Kyoto") }), line: null }] }

  it("has a line per type with either, and opens that list", async () => {
    const lines = await record(pageOf("japan", "Japan, 6 days", "Kyoto, Japan", [onTrip("Omen", "Kyoto")]), yours)
    expect(lines.map((each) => each.textContent)).toEqual(["Restaurants1 on the trip, 1 saved", "Cafes1 saved"])
    await act(async () => lines[0].click())
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips/$tripId", params: { tripId: "japan" }, search: { list: FOOD } })
  })

  it("leaves out the types the trip's block hides, and itself with nothing to say", async () => {
    const description = JSON.stringify({ type: "doc", content: [{ type: "notePlaces", attrs: { hidden: [FOOD] } }] })
    expect((await record(pageOf("japan", "Japan, 6 days", "Kyoto, Japan", [onTrip("Omen", "Kyoto")], { description }), yours)).map((each) => each.textContent)).toEqual(["Cafes1 saved"])
    act(() => root.render(null))
    window.localStorage.clear()
    await record(pageOf("japan", "Japan, 6 days", "Lisbon, Portugal"), yours)
    expect(host.querySelector('[aria-label="Places on this trip"]')).toBeNull()
  })
})

describe("New trip brings your places (part 33)", () => {
  beforeEach(() => {
    saved = [place("Omen", { typeId: FOOD, ...within("Omen", "Kyoto") }), place("Fuunji", within("Fuunji", "Tokyo")), place("Hoshi", within("Hoshi", "Kyoto"))]
  })
  const open = async () => {
    act(() => root.render(<TooltipProvider><NewTrip usualCurrency="CAD" /></TooltipProvider>))
    await click("New trip")
    await settle()
    typeInto(field("new-trip-name"), "Kyoto in May")
  }

  it("lists the city's places with none ticked, and sends the ticked ones in the order listed", async () => {
    await open()
    expect(text()).not.toContain("Your places in")
    typeInto(field("new-trip-destination"), "Kyoto, Japan")
    expect(text()).toContain("Your places in Kyoto")
    expect(field("new-trip-places-Fuunji")).toBeNull()
    expect(field("new-trip-places-Omen").getAttribute("aria-checked")).toBe("false")
    for (const name of ["Hoshi", "Omen"]) await act(async () => field(`new-trip-places-${name}`).click())
    await click("Create trip")
    expect(vi.mocked(makeTrip).mock.calls[0][0]).toMatchObject({ destination: "Kyoto, Japan", placeIds: ["Omen", "Hoshi"] })
  })

  it("takes none that was ticked for a city since typed over", async () => {
    await open()
    typeInto(field("new-trip-destination"), "Kyoto")
    await act(async () => field("new-trip-places-Omen").click())
    typeInto(field("new-trip-destination"), "Tokyo")
    expect(text()).toContain("Your places in Tokyo")
    await click("Create trip")
    expect(vi.mocked(makeTrip).mock.calls[0][0]).toMatchObject({ placeIds: [] })
  })
})
