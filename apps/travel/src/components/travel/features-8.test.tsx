// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TripTagQuestions, type TagAsked } from "@/components/travel/trip-tag-questions"
import { TagsBlock, TripsBlocksProvider, type TripsBlocks } from "@/components/travel/trips-blocks"
import { TripsOverview } from "@/components/travel/trips-overview"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import { loadCountryMarks, markCountry } from "@/lib/api/travel/country-marks"
import { loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { deleteTripTag, renameTripTag } from "@/lib/api/travel/trip-tags"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import { binTripById, type TripListRow } from "@/lib/api/travel/trips"
import type { CountryMark } from "@/lib/travel/countries"
import type { TripsSearch } from "@/lib/travel/trips-search"
import { DEFAULT_TRIPS_WIDGETS } from "@/lib/travel/trips-widgets"

/** Travel features 8 (Tyler's picks of 26 Dec 2026): the parts that change what a screen does, with the server answered here. */

vi.mock("@/lib/api/travel/trips", () => ({
  binTripById: vi.fn(async () => undefined),
  purgeTripById: vi.fn(async () => undefined),
  restoreTripById: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-admin", () => ({ archiveTrip: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/country-marks", () => ({ loadCountryMarks: vi.fn(async () => []), markCountry: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trip-tags", () => ({
  deleteTripTag: vi.fn(async () => undefined),
  renameTripTag: vi.fn(async (_from: string, to: string) => ({ tag: to })),
}))
vi.mock("@/lib/api/travel/saved-places", () => ({ loadSavedPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({
  loadTripPlaces: vi.fn(async () => []),
  loadTripsOverviewFigures: vi.fn(),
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
const offline = vi.hoisted(() => ({ now: false }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => offline.now }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@/components/travel/trip-record", () => ({ TripRecord: () => null }))
const navigate = vi.hoisted(() => vi.fn())
/** What reading the page again does, for a test that holds what the server would change. */
const reload = vi.hoisted(() => ({ run: async () => {} }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  createLink: () => ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: () => reload.run() }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  offline.now = false
  reload.run = async () => {}
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} })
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
/** The button, in the page or in a window over it, whose name or words are `name`. */
const button = (name: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
const press = async (target: Element, key: string) => {
  await act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))
  await settle()
}
/** What the red error toast last said. */
const said = () => vi.mocked(toast.error).mock.calls.at(-1)?.[0]
/** Picks a row of a dropdown, by the dropdown's id. */
async function choose(id: string, option: string) {
  await press(document.getElementById(id)!, "Enter")
  const row = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent === option)!
  await act(async () => row.focus())
  await press(row, "Enter")
}

/** A section with its address held here, so what it puts there comes back as it would from the router. */
function inAddress<Search extends object>(start: Search, section: (search: Search) => React.ReactNode) {
  let now = start
  let change: React.Dispatch<React.SetStateAction<Search>> = () => {}
  navigate.mockImplementation(async ({ to, search }: { to: string; search?: (was: Search) => Search }) => {
    if (to === "." && search) change((was) => (now = search(was)))
  })
  function Held() {
    const [search, setSearch] = React.useState(start)
    React.useLayoutEffect(() => {
      change = setSearch
    }, [])
    return <TooltipProvider>{section(search)}</TooltipProvider>
  }
  act(() => root.render(<Held />))
  return () => now
}

const tripRow = (name: string, patch: Partial<TripListRow> = {}) =>
  ({
    id: name, name, destination: null, country: null, countries: [], days: 3, startDate: "2020-01-19", timeZone: null, tags: [],
    status: "done", rating: null, coverUrl: null, archived: false, deletedAt: null, currency: "JPY", ...patch,
  }) as unknown as TripListRow

describe("the Trips table's flags and Past by country (parts 1 and 2)", () => {
  /** The table with its trips held here, so Delete takes one away as the server would. */
  function table(start: TripListRow[], search: TripsSearch = {}) {
    let trips = start
    let show: React.Dispatch<React.SetStateAction<TripListRow[]>> = () => {}
    vi.mocked(binTripById).mockImplementation((async (id: string) => {
      trips = trips.map((trip) => (trip.id === id ? { ...trip, deletedAt: "2099-01-01T00:00:00.000Z" } : trip))
    }) as never)
    reload.run = async () => show(trips)
    function Held({ search }: { search: TripsSearch }) {
      const [held, setHeld] = React.useState(start)
      React.useLayoutEffect(() => {
        show = setHeld
      }, [])
      return <TripsTableSection trips={held} search={search} frame={(panels) => <>{panels.middle}{panels.windows}</>} />
    }
    return inAddress(search, (now) => <Held search={now} />)
  }
  /** Every heading and row, as read down the table. */
  const lines = () => [...host.querySelectorAll("tbody tr")].map((row) => row.querySelector("[data-row-name]")?.textContent ?? row.textContent)
  const past = () => [
    tripRow("Two capitals", { countries: ["FR", "GB"], startDate: "2020-03-01" }),
    tripRow("Tokyo", { countries: ["JP"], startDate: "2021-03-01" }),
    tripRow("Paris", { countries: ["FR"], startDate: "2022-03-01" }),
    tripRow("Somewhere", { startDate: "2019-03-01" }),
  ]

  it("has the destination's flag, named for a screen reader, and none for a trip with no country", async () => {
    table([tripRow("Tokyo", { destination: "Tokyo, Japan", country: "JP" }), tripRow("Two towns", { destination: "Paris and London" })], { show: "past" })
    await settle()
    const flags = [...host.querySelectorAll('[role="img"]')]
    expect(flags.map((flag) => [flag.getAttribute("aria-label"), flag.textContent])).toEqual([["Japan", "🇯🇵"]])
  })

  it("Filter's Group folds Past by country, a trip through two under both, kept in the address", async () => {
    const address = table(past(), { show: "past" })
    await settle()
    expect(lines()).toEqual(["20221", "Paris", "20211", "Tokyo", "20201", "Two capitals", "20191", "Somewhere"])
    await click("Filter")
    await choose("trips-group", "By country")
    expect(address().group).toBe("country")
    expect(lines()).toEqual(["🇫🇷 France2", "Paris", "Two capitals", "🇯🇵 Japan1", "Tokyo", "🇬🇧 United Kingdom1", "Two capitals", "No country1", "Somewhere"])
    expect(button("Filter, 1 on") ?? button("Filter1")).toBeTruthy()
    await click("Clear")
    expect(address().group).toBeUndefined()
    expect(lines()[0]).toBe("20221")
  })

  it("is on Past alone", async () => {
    table([tripRow("Soon", { startDate: "2099-01-01", countries: ["JP"] })], { group: "country" })
    await settle()
    expect(lines()).toEqual(["Later1", "Soon"])
    await click("Filter")
    expect(document.getElementById("trips-group")).toBeNull()
  })

  it("ticks and counts a trip with two rows once", async () => {
    table(past(), { show: "past", group: "country" })
    await settle()
    await click("Select")
    const ticks = () => [...host.querySelectorAll<HTMLElement>('tbody [role="checkbox"]')]
    const ticked = () => ticks().map((tick) => tick.getAttribute("aria-checked") === "true")
    await act(async () => ticks()[1].click())
    expect(ticked()).toEqual([false, true, false, true, false])
    expect(host.textContent).toContain("1 selected")
    await act(async () => host.querySelector<HTMLElement>('thead [role="checkbox"]')!.click())
    expect(host.textContent).toContain("4 selected")
  })

  it("takes both rows away on Delete and opens the next trip", async () => {
    const address = table(past(), { show: "past", group: "country", open: "Two capitals" })
    await settle()
    const row = [...host.querySelectorAll("tr")].filter((each) => each.textContent?.includes("Two capitals"))[1]
    await act(async () => void row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 4, clientY: 6 })))
    await settle()
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === "Delete")!.click())
    await settle()
    expect(binTripById).toHaveBeenCalledExactlyOnceWith("Two capitals")
    expect(lines()).toEqual(["🇫🇷 France1", "Paris", "🇯🇵 Japan1", "Tokyo", "No country1", "Somewhere"])
    expect(address().open).toBe("Tokyo")
    expect(said()).toBeUndefined()
  })
})

describe("the World map and marking a country (parts 3 and 4)", () => {
  const visit = (title: string, address: string, patch: object = {}) => ({
    id: title, title, typeId: null, place: { name: title, address, lat: 1, lng: 1, placeId: title }, photoUrl: null, website: null,
    phone: null, menuUrl: null, rating: null, goAgain: false, done: true, tripId: "Tokyo", tripName: "Tokyo", tripStart: null, day: 1,
    flight: false, ...patch,
  })
  /** The shapes come from a file of their own, so the first draw waits for it. */
  async function overview(trips: TripListRow[]) {
    act(() =>
      root.render(
        <TooltipProvider>
          <TripsOverview
            trips={trips}
            layout={{ top: { columns: 2, spots: ["world-map", "countries"] }, bottom: { columns: 0, spots: [] } } as never}
            onChange={() => {}}
          />
        </TooltipProvider>
      )
    )
    await vi.waitFor(async () => {
      await settle()
      if (!host.querySelector("[data-country]")) throw new Error("The map hasn't drawn yet.")
    }, 5000)
  }
  const widget = (name: string) => host.querySelector(`[aria-label="${name}"]`)!
  const country = (code: string) => widget("World map").querySelector<SVGElement>(`[data-country="${code}"]`)!
  const state = (code: string) => country(code).getAttribute("data-state")
  const menu = () => document.body.querySelector('[role="menu"]')?.textContent
  async function mark(code: string, pick?: string) {
    await act(async () => void country(code).dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })))
    await settle()
    if (!pick) return
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === pick)!.click())
    await settle()
  }
  /** The server's marks for this test. */
  const marked = (...marks: CountryMark[]) => vi.mocked(loadCountryMarks).mockResolvedValue(marks)
  const tokyo = tripRow("Tokyo", { startDate: "2099-01-01", countries: ["JP", "FR"] })

  beforeEach(() => {
    marked()
    vi.mocked(loadTripPlaces).mockResolvedValue([])
    vi.mocked(loadSavedPlaces).mockResolvedValue([])
  })

  it("is where Map was on an Overview nobody has changed", () => {
    expect(DEFAULT_TRIPS_WIDGETS.top.spots).toEqual(["next-trip", "world-map", "year"])
  })

  it("colours been and planned, agrees with Countries, and says what it can't draw", async () => {
    vi.mocked(loadTripPlaces).mockResolvedValue([
      visit("Ramen", "Yoyogi, Tokyo, Japan"),
      visit("Bay", "10 Bayfront Ave, Singapore 018956"),
      visit("Lake", "Shore Road, Narnia"),
      visit("Change of planes", "60547 Frankfurt, Germany", { flight: true }),
    ] as never)
    await overview([tokyo])
    expect([state("JP"), state("FR"), state("DE"), state("SG")]).toEqual(["been", "planned", null, "been"])
    expect(country("SG").tagName).toBe("circle")
    expect(widget("World map").textContent).toContain("Been 3Planned 1Want to go 01 not on the map")
    expect(widget("Countries").textContent).toContain("3 countries, 3 cities")
    expect(widget("Countries").textContent).toContain("🇸🇬 Singapore")
    expect(widget("World map").querySelector("svg[role=img]")!.getAttribute("aria-label")).toBe(
      "World map. Been: Japan, Narnia, Singapore. Planned: France. Want to go: none."
    )
  })

  it("marks a country Been from the map, in both widgets, and clears it", async () => {
    await overview([tokyo])
    await mark("BR")
    expect(menu()).toBe("🇧🇷 BrazilBeenWant to go")
    await mark("BR", "Been")
    expect(markCountry).toHaveBeenLastCalledWith("BR", "been")
    expect(state("BR")).toBe("been")
    expect(widget("Countries").textContent).toContain("1 country, 0 cities🇧🇷 BrazilMarked by you")
    await mark("BR", "Clear")
    expect(markCountry).toHaveBeenLastCalledWith("BR", null)
    expect(state("BR")).toBeNull()
  })

  it("shows Want to go under planned and been, and has nothing to clear where places say Been", async () => {
    marked({ country: "PE", mark: "want" }, { country: "FR", mark: "want" })
    vi.mocked(loadTripPlaces).mockResolvedValue([visit("Ramen", "Tokyo, Japan"), visit("Tofu", "Kyoto, Japan")] as never)
    await overview([tokyo])
    expect([state("PE"), state("FR")]).toEqual(["want", "planned"])
    await mark("JP")
    expect(menu()).toBe("🇯🇵 JapanBeen, from 2 placesTokyo")
    // The trip there opens, and there is nothing to mark or clear.
    expect([...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual(["Tokyo"])
  })

  it("puts the colour back and says so when the save fails", async () => {
    marked({ country: "PE", mark: "want" })
    vi.mocked(markCountry).mockRejectedValueOnce(new Error("no"))
    await overview([tokyo])
    await mark("PE", "Been")
    expect(state("PE")).toBe("want")
    expect(said()).toBeTruthy()
  })

  it("marks Singapore from Find a country with the keyboard alone", async () => {
    await overview([tokyo])
    await click("Find a country")
    const search = document.body.querySelector<HTMLInputElement>('[aria-label="Search countries"]')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "singa")
      search.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await press(search, "Enter")
    await settle(20)
    expect(menu()).toBe("🇸🇬 SingaporeBeenWant to go")
    const item = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')][1]
    await act(async () => item.focus())
    await press(item, "Enter")
    await settle(20)
    expect(markCountry).toHaveBeenLastCalledWith("SG", "want")
    expect(state("SG")).toBe("want")
    expect(document.activeElement?.textContent).toBe("Find a country")
  })

  it("only shows with no signal", async () => {
    offline.now = true
    await overview([tokyo])
    await mark("BR")
    expect(menu()).toBeUndefined()
    expect(button("Find a country")).toBeUndefined()
  })
})

describe("Rename and Delete on a tag (part 9)", () => {
  const trips = [
    tripRow("Goa", { tags: ["Beach", "Seaside"] }),
    tripRow("Bali", { tags: ["Beach"], archived: true }),
    tripRow("Old", { tags: ["Beach"], deletedAt: "2099-01-01T00:00:00.000Z" }),
    tripRow("Rome", { tags: ["Food"] }),
  ]
  const onTag = vi.fn()
  const refresh = vi.fn(async () => undefined)
  /** The Tags block and its windows, as the dashboard holds them. */
  function block(patch: Partial<TripsBlocks> = {}) {
    function Held() {
      const [asked, setAsked] = React.useState<TagAsked | null>(null)
      const blocks = {
        section: "trips", tags: [{ tag: "Beach", count: 2 }, { tag: "Food", count: 1 }, { tag: "Seaside", count: 1 }],
        activeTag: "Beach", onTag, onAskTag: setAsked, ...patch,
      } as unknown as TripsBlocks
      return (
        <TooltipProvider>
          <TripsBlocksProvider value={blocks}>
            <TagsBlock />
          </TripsBlocksProvider>
          <TripTagQuestions trips={trips} asked={asked} activeTag={blocks.activeTag} onTag={onTag} refresh={refresh} onClose={() => setAsked(null)} />
        </TooltipProvider>
      )
    }
    act(() => root.render(<Held />))
  }
  const rowOf = (name: string) => [...host.querySelectorAll("[data-row-name]")].find((each) => each.textContent === name)!
  const items = () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  const pickItem = async (name: string) => {
    await act(async () => items().find((each) => each.textContent === name)!.click())
    await settle()
  }
  async function rightClick(name: string) {
    const event = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })
    await act(async () => void rowOf(name).dispatchEvent(event))
    await settle()
    return event
  }
  const windowText = () => [...document.body.querySelectorAll('[role="dialog"]')].at(-1)?.textContent ?? ""
  const box = () => document.getElementById("rename-tag") as HTMLInputElement
  /** Enter in the box sends the form it is in. The browser does that itself, and a made-up key press doesn't. */
  const enter = async () => {
    await act(async () => box().form!.requestSubmit())
    await settle()
  }
  async function rename(to: string) {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(), to)
      box().dispatchEvent(new Event("input", { bubbles: true }))
    })
    await enter()
  }

  it("opens from a right-click and from the row's \u22ee, and Enter saves the new name", async () => {
    block()
    expect((await rightClick("Food")).defaultPrevented).toBe(true)
    expect(items().map((item) => item.textContent)).toEqual(["Rename", "Delete"])
    await pickItem("Rename")
    expect(box().value).toBe("Food")
    await rename("Eating")
    expect(renameTripTag).toHaveBeenCalledWith("Food", "Eating")
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    // The table was narrowed to another tag, so it stays there.
    expect(onTag).not.toHaveBeenCalled()
    // The row's ⋮ is the shell's menu of actions, whose rows are buttons.
    await click("More for Beach")
    expect([...document.body.querySelectorAll('[aria-label="More for Beach"][data-slot="popover-content"] button')].map((each) => each.textContent)).toEqual(["Rename", "Delete"])
    await click("Rename")
    expect(windowText()).toContain("every trip with this tag: 3 trips (1 in the Bin).")
    await rename("Sand")
    expect(renameTripTag).toHaveBeenLastCalledWith("Beach", "Sand")
    expect(onTag).toHaveBeenLastCalledWith("Sand")
    // The trips are read again before the address changes, which would cancel the reload.
    expect(refresh).toHaveBeenCalledTimes(2)
    expect(refresh.mock.invocationCallOrder[1]).toBeLessThan(onTag.mock.invocationCallOrder[0])
  })

  it("asks before joining two tags, whatever the capitals, and saves nothing on Cancel", async () => {
    block()
    await rightClick("Beach")
    await pickItem("Rename")
    await rename("seaside")
    expect(renameTripTag).not.toHaveBeenCalled()
    expect(windowText()).toContain("Join Beach with Seaside?")
    expect(windowText()).toContain("3 trips (1 in the Bin) will change from Beach to Seaside.")
    await act(async () => button("Cancel", [...document.body.querySelectorAll('[role="dialog"]')].at(-1)!)!.click())
    expect(renameTripTag).not.toHaveBeenCalled()
    expect(box().value).toBe("seaside")
    await enter()
    await click("Join tags")
    expect(renameTripTag).toHaveBeenCalledWith("Beach", "Seaside")
  })

  it("doesn't ask for a change of capitals, refuses an empty name, and keeps the window when the save fails", async () => {
    block()
    await rightClick("Beach")
    await pickItem("Rename")
    await rename("  ")
    expect(said()).toBe("Type a name for the tag.")
    vi.mocked(renameTripTag).mockRejectedValueOnce(new Error("offline"))
    await rename("BEACH")
    expect(renameTripTag).toHaveBeenCalledWith("Beach", "BEACH")
    expect(box().value).toBe("BEACH")
    expect(onTag).not.toHaveBeenCalled()
    await enter()
    expect(onTag).toHaveBeenCalledWith("BEACH")
    expect(box()).toBeNull()
  })

  it("Delete says how many trips lose the tag, then lets the table's filter go", async () => {
    block()
    await rightClick("Beach")
    await pickItem("Delete")
    expect(windowText()).toContain("Delete the tag Beach?")
    expect(windowText()).toContain("3 trips (1 in the Bin) will lose this tag. No trip is deleted. This can't be undone.")
    expect(deleteTripTag).not.toHaveBeenCalled()
    await click("Delete tag")
    expect(deleteTripTag).toHaveBeenCalledWith("Beach")
    expect(onTag).toHaveBeenCalledWith("")
  })

  it("has neither with no signal", async () => {
    block({ onAskTag: null })
    expect(button("More for Beach")).toBeUndefined()
    expect((await rightClick("Beach")).defaultPrevented).toBe(false)
    expect(items()).toEqual([])
  })
})
