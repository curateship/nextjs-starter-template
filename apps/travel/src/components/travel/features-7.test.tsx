// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PlacesSection } from "@/components/travel/places-section"
import { TripsMap } from "@/components/travel/trips-map"
import { TripsOverview } from "@/components/travel/trips-overview"
import { TooltipProvider } from "@/components/ui/tooltip"
import { fillSavedPlace, makeSavedPlaceFromLink } from "@/lib/api/travel/maps-link"
import { addManyPlaces, editSavedPlace, loadSavedPlaces, makeSavedPlace } from "@/lib/api/travel/saved-places"
import { loadVisited } from "@/lib/api/travel/trip-admin"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import type { TripListRow } from "@/lib/api/travel/trips"
import { getActivityTypes } from "@/lib/api/travel/types"
import { DEFAULT_TYPES } from "@/lib/travel/activity-types"
import { alreadySavedMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel features 7 (Tyler's picks of 23 Dec 2026): the Places section and Overview, with the server answered here. */

vi.mock("@/lib/api/travel/country-marks", () => ({ loadCountryMarks: vi.fn(async () => []), markCountry: vi.fn() }))
vi.mock("@/lib/api/travel/maps-link", () => ({ fillSavedPlace: vi.fn(), makeSavedPlaceFromLink: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  addGoAgain: vi.fn(),
  addManyPlaces: vi.fn(),
  addSavedPlace: vi.fn(),
  changeSavedPlaceList: vi.fn(),
  editSavedPlace: vi.fn(async () => undefined),
  loadSavedPlaces: vi.fn(),
  makeSavedPlace: vi.fn(async () => ({ id: "made" })),
}))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({
  loadTripPlaces: vi.fn(),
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
vi.mock("@/lib/api/travel/trip-admin", () => ({ loadPins: vi.fn(async () => []), loadVisited: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/trips", () => ({ saveActivity: vi.fn() }))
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

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
/** What the server holds; a test changes it before it draws or saves. */
let saved: ReturnType<typeof place>[]
let cards: ReturnType<typeof visit>[]

const LINKS = ["a", "b", "c", "d", "e"].map((name) => `https://maps.app.goo.gl/${name}`)
const at = (name: string, address: string, lat = 35, placeId: string | null = `g-${name}`) => ({ name, address, lat, lng: 139, placeId })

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
  delete window.google
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const field = (id: string) => document.getElementById(id) as HTMLInputElement
const text = () => document.body.textContent ?? ""
const said = () => vi.mocked(toast.error).mock.calls.at(-1)?.[0]
const button = (name: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
const click = async (name: string) => {
  await act(async () => button(name)!.click())
  await settle()
}
/** The open form's own button, since the button that opened it has the same words. */
const sendForm = async () => {
  await act(async () => [...document.body.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].at(-1)!.click())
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
async function paste(input: HTMLElement, words: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true })
  Object.assign(event, { clipboardData: { getData: () => words } })
  await act(async () => void input.dispatchEvent(event))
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

/** The server making a place from each link: its name is the link's last letter in capitals. */
function linksMakePlaces() {
  vi.mocked(makeSavedPlaceFromLink).mockImplementation(async ({ link, title }) => {
    const name = title || link.slice(-1).toUpperCase()
    saved = [place(name), ...saved]
    return { id: name, missing: [] } as never
  })
}

describe("New place from a Google Maps link (part 1)", () => {
  beforeEach(linksMakePlaces)

  it("makes one place from one link, keeping the name typed, and opens it", async () => {
    saved = [place("Okutan")]
    await draw()
    await click("New place")
    typeInto(field("new-place-name"), "Best ramen")
    await leave(field("new-place-name"))
    typeInto(field("new-place-links"), LINKS[0])
    await click("Create place")
    expect(makeSavedPlaceFromLink).toHaveBeenCalledWith({ link: LINKS[0], title: "Best ramen", typeId: null })
    expect(makeSavedPlace).not.toHaveBeenCalled()
    expect(field("new-place-links")).toBeNull()
    expect(where.open).toBe("Best ramen")
    expect(toast.error).not.toHaveBeenCalled()
  })

  it("says what a link couldn't give only once the place is open", async () => {
    vi.mocked(makeSavedPlaceFromLink).mockResolvedValue({ id: "A", missing: ["website", "phone"] } as never)
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS[0])
    let arrive = () => {}
    navigate.mockImplementationOnce(() => new Promise<void>((resolve) => { arrive = resolve }))
    await click("Create place")
    expect(toast.error).not.toHaveBeenCalled()
    await act(async () => arrive())
    expect(said()).toContain("need a Google Maps key")
  })

  it("moves a link pasted or typed into Place to the link box, and still makes a plain name", async () => {
    await draw()
    await click("New place")
    await paste(field("new-place-name"), LINKS[0])
    expect(field("new-place-name").value).toBe("")
    expect(field("new-place-links").value).toBe(LINKS[0])
    typeInto(field("new-place-name"), LINKS[1])
    await leave(field("new-place-name"))
    expect(field("new-place-links").value).toBe(`${LINKS[0]}\n${LINKS[1]}`)
    typeInto(field("new-place-links"), "")
    typeInto(field("new-place-name"), "Tea house")
    await leave(field("new-place-name"))
    await click("Create place")
    expect(makeSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ title: "Tea house", place: null }))
  })

  it("Create and add another empties the form and opens nothing (match the 3 panel design, part 25)", async () => {
    saved = [place("Okutan")]
    await draw()
    await click("New place")
    typeInto(field("new-place-name"), "Tea house")
    await leave(field("new-place-name"))
    vi.mocked(makeSavedPlace).mockResolvedValue({ id: "Tea house" } as never)
    const open = where.open
    await click("Create and add another")
    expect(makeSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ title: "Tea house" }))
    expect(field("new-place-name").value).toBe("")
    expect(where.open).toBe(open)
  })

  it("keeps the form and says why when one link makes nothing", async () => {
    vi.mocked(makeSavedPlaceFromLink).mockRejectedValue(new Error(alreadySavedMessage("Fuunji")))
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS[0])
    await click("Create place")
    expect(said()).toBe("Fuunji is already in Places.")
    expect(field("new-place-links").value).toBe(LINKS[0])
    typeInto(field("new-place-links"), "https://example.com/ramen")
    await click("Create place")
    expect(said()).toBe(TRAVEL_ERRORS.notMapsLink)
    expect(field("new-place-links").getAttribute("aria-invalid")).toBe("true")
  })

  it("fills several one at a time, counting them, and opens the first", async () => {
    const answers: (() => void)[] = []
    const make = vi.mocked(makeSavedPlaceFromLink).getMockImplementation()!
    vi.mocked(makeSavedPlaceFromLink).mockImplementation(async (input) => {
      await new Promise<void>((resolve) => answers.push(resolve))
      return make(input)
    })
    await draw()
    await click("New place")
    typeInto(field("new-place-name"), "Ignored")
    await leave(field("new-place-name"))
    typeInto(field("new-place-links"), `Kyoto: ${LINKS.join("\nand ")}.`)
    await click("Create place")
    for (let done = 1; done <= 5; done += 1) {
      expect(text()).toContain(`${done} of 5`)
      expect(answers).toHaveLength(done)
      await act(async () => answers[done - 1]())
      await settle()
    }
    expect(vi.mocked(makeSavedPlaceFromLink).mock.calls.map(([input]) => input)).toEqual(
      LINKS.map((link) => ({ link, title: "", typeId: null }))
    )
    expect(field("new-place-links")).toBeNull()
    expect(where.open).toBe("A")
    expect(list()).toHaveLength(5)
  })

  it("lists the ones already saved and the ones that can't be read, then opens the first made on Done", async () => {
    const make = vi.mocked(makeSavedPlaceFromLink).getMockImplementation()!
    vi.mocked(makeSavedPlaceFromLink).mockImplementation(async (input) => {
      if (input.link === LINKS[0]) throw new Error(alreadySavedMessage("Fuunji"))
      if (input.link === LINKS[1]) throw new Error(TRAVEL_ERRORS.mapsLinkNoPlace)
      return make(input)
    })
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS.slice(0, 3).join(" "))
    await click("Create place")
    expect(text()).toContain("Added 1 of 3")
    expect(text()).toContain("Already in Places: Fuunji.")
    expect(text()).toContain(`${LINKS[1]}${TRAVEL_ERRORS.mapsLinkNoPlace}`)
    await click("Done")
    expect(where.open).toBe("C")
    await click("New place")
    // The one that couldn't be read waits in the box.
    expect(field("new-place-links").value).toBe(LINKS[1])
  })

  it("stops at Google's limit and says how many are left", async () => {
    const make = vi.mocked(makeSavedPlaceFromLink).getMockImplementation()!
    vi.mocked(makeSavedPlaceFromLink).mockImplementation(async (input) => {
      if (input.link === LINKS[2]) throw new Error(TRAVEL_ERRORS.googleLimit)
      return make(input)
    })
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS.join("\n"))
    await click("Create place")
    expect(makeSavedPlaceFromLink).toHaveBeenCalledTimes(3)
    expect(text()).toContain("Added 2 of 5")
    expect(text()).toContain("3 links are left.")
  })

  it("closing stops the rest, keeps what was made and opens the first", async () => {
    const answers: (() => void)[] = []
    const make = vi.mocked(makeSavedPlaceFromLink).getMockImplementation()!
    vi.mocked(makeSavedPlaceFromLink).mockImplementation(async (input) => {
      await new Promise<void>((resolve) => answers.push(resolve))
      return make(input)
    })
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS.join("\n"))
    await click("Create place")
    await act(async () => answers[0]())
    await settle()
    await click("New place")
    expect(where.open).toBe("A")
    await act(async () => answers[1]())
    await settle()
    expect(makeSavedPlaceFromLink).toHaveBeenCalledTimes(2)
    // The one it was on still landed, and is listed without taking over the right panel.
    expect(list()).toEqual(["B", "A"])
    expect(where.open).toBe("A")
    await click("New place")
    expect(field("new-place-links").value).toBe(LINKS.slice(2).join("\n"))
  })

  it("says why when the link being read as it closed makes nothing", async () => {
    let refuse = () => {}
    vi.mocked(makeSavedPlaceFromLink).mockImplementation(
      () => new Promise((_, reject) => { refuse = () => reject(new Error(TRAVEL_ERRORS.mapsLinkNoPlace)) })
    )
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), LINKS.join("\n"))
    await click("Create place")
    await click("New place")
    await act(async () => refuse())
    await settle()
    expect(said()).toBe(TRAVEL_ERRORS.mapsLinkNoPlace)
    expect(makeSavedPlaceFromLink).toHaveBeenCalledTimes(1)
  })

  it("takes no more than 20 links", async () => {
    await draw()
    await click("New place")
    typeInto(field("new-place-links"), Array.from({ length: 21 }, (_, index) => `https://maps.app.goo.gl/x${index}`).join("\n"))
    await click("Create place")
    expect(said()).toBe("New place takes at most 20 links at once. This has 21.")
    expect(makeSavedPlaceFromLink).not.toHaveBeenCalled()
  })
})

describe("adding several to a trip (part 2)", () => {
  async function pickAll(sort?: "name") {
    saved = [place("Tofu"), place("Ramen"), place("Sushi")]
    await draw({ sort }, [trip("Tokyo")])
    await click("Mass select")
    for (const name of ["Tofu", "Ramen", "Sushi"]) {
      await act(async () => host.querySelector<HTMLElement>(`[aria-label="Tick ${name}"]`)!.click())
    }
    await click("3 selected")
    // The place open on the right has its own Add to a trip.
    await act(async () => document.body.querySelector<HTMLElement>('[data-page="trip"]')!.click())
  }

  it("copies them in the order listed and opens the trip on the first, saying nothing", async () => {
    vi.mocked(addManyPlaces).mockResolvedValue({ firstId: "copy-1", added: 3, already: 0, gone: 0 })
    await pickAll("name")
    expect(field("add-many-to-trip-trip").textContent).toBe("Tokyo")
    await sendForm()
    expect(addManyPlaces).toHaveBeenCalledWith(
      "tokyo",
      ["Ramen", "Sushi", "Tofu"].map((id) => ({ id, from: "saved", startTime: null, nights: null })),
      { day: null, mustDo: false, city: null }
    )
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips/$tripId", params: { tripId: "tokyo" }, search: { open: "copy-1" } })
    expect(toast.error).not.toHaveBeenCalled()
    expect(button("3 selected")).toBeUndefined()
  })

  it("says how many were skipped, and stays with the ticks when every one was", async () => {
    vi.mocked(addManyPlaces).mockResolvedValueOnce({ firstId: null, added: 0, already: 3, gone: 0 })
    await pickAll()
    await sendForm()
    expect(said()).toBe("All 3 are already on Tokyo.")
    expect(navigate).not.toHaveBeenCalledWith(expect.objectContaining({ to: "/trips/$tripId" }))
    expect(button("3 selected")).toBeDefined()
    vi.mocked(addManyPlaces).mockResolvedValueOnce({ firstId: "copy-1", added: 1, already: 2, gone: 0 })
    await sendForm()
    expect(said()).toBe("1 added. 2 were already on Tokyo.")
    expect(navigate).toHaveBeenLastCalledWith(expect.objectContaining({ search: { open: "copy-1" } }))
  })

  it("says it only once the trip is open, since a change of address clears an error toast", async () => {
    vi.mocked(addManyPlaces).mockResolvedValueOnce({ firstId: "copy-1", added: 1, already: 2, gone: 0 })
    await pickAll()
    let arrive = () => {}
    navigate.mockImplementationOnce(() => new Promise<void>((resolve) => { arrive = resolve }))
    await sendForm()
    expect(toast.error).not.toHaveBeenCalled()
    await act(async () => arrive())
    expect(said()).toBe("1 added. 2 were already on Tokyo.")
  })

  it("is not offered in the Bin", async () => {
    saved = [place("Tofu", { deletedAt: new Date().toISOString() })]
    await draw({ tab: "bin" }, [trip("Tokyo")])
    await click("Mass select")
    await act(async () => host.querySelector<HTMLElement>('[aria-label="Tick Tofu"]')!.click())
    await click("1 selected")
    expect(button("Delete for good")).toBeDefined()
    expect(document.body.querySelector('[data-page="trip"]')).toBeNull()
  })
})

describe("changing a saved place (part 3)", () => {
  it("saves its phone, website and menu when each is left", async () => {
    saved = [place("Tofu", { typeId: "type-food" })]
    await draw()
    for (const [name, typed, patch, shown] of [
      ["Website", "tofu.example", { website: "https://tofu.example" }, "tofu.example"],
      ["Menu", "https://www.tofu.example/menu/", { menuUrl: "https://www.tofu.example/menu/" }, "tofu.example/menu"],
      ["Phone", "+81 3", { phone: "+81 3" }, "+81 3"],
    ] as const) {
      expect(line(name)!.textContent).toBe(`${name}None`)
      await openLine(name)
      const id = `saved-Tofu-${name.toLowerCase()}`
      typeInto(field(id), typed)
      await leave(field(id))
      expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Tofu", ...patch })
      expect(line(name)!.textContent).toBe(`${name}${shown}`)
      await openLine(name)
      expect(field(id)).toBeNull()
    }
  })

  it("saves what is typed in a line's box when the box is shut", async () => {
    saved = [place("Tofu")]
    await draw()
    await openLine("Phone")
    act(() => field("saved-Tofu-phone").focus())
    typeInto(field("saved-Tofu-phone"), "+81 3")
    await openLine("Phone")
    expect(field("saved-Tofu-phone")).toBeNull()
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Tofu", phone: "+81 3" })
    expect(line("Phone")!.textContent).toBe("Phone+81 3")
  })

  it("has a line for each detail, with Menu only on a food place or one that has a menu", async () => {
    saved = [
      place("Tofu", { typeId: "type-food" }),
      place("Temple", { typeId: "type-sight", place: { ...at("Kiyomizu-dera", "Kyoto, Japan"), rating: 4.6, ratingCount: 2300 } }),
      place("Museum", { typeId: "type-sight", menuUrl: "https://museum.example/cafe" }),
    ]
    const lines = () => [...host.querySelectorAll('aside [class*="@container/details"] > *')].map((each) => each.textContent)
    await draw({ open: "Tofu" })
    expect(lines()).toEqual(["TypeRestaurant", "Been here", "PhotoAdd a photo", "AddressNone", "CityNone", "WebsiteNone", "MenuNone", "PhoneNone", "Google Maps linkPaste to fill in"])
    act(() => root.render(null))
    await draw({ open: "Temple" })
    expect(lines()).toEqual([
      "TypeSight", "Been here", "Google ratingGoogle 4.6 (2,300)", "PhotoAdd a photo", "AddressKyoto, Japan", "CityKyoto", "WebsiteNone", "PhoneNone", "Google Maps linkPaste to fill in",
    ])
    // The header has the name alone, since the address is a line.
    expect(host.querySelector("aside h2")!.parentElement!.textContent).toBe("Temple")
    act(() => root.render(null))
    await draw({ open: "Museum" })
    expect(line("Menu")!.textContent).toBe("Menumuseum.example/cafe")
  })

  it("changes the type from its line", async () => {
    saved = [place("Tofu")]
    await draw()
    await act(async () => void line("Type")!.querySelector("button")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await settle()
    const food = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === "Restaurant")!
    await act(async () => food.click())
    await settle()
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Tofu", typeId: "type-food" })
    expect(line("Type")!.textContent).toBe("TypeRestaurant")
  })

  it("clears the place when it is emptied, and goes back to it when the new one is refused", async () => {
    saved = [place("Tofu", { place: at("Okutan", "Kyoto, Japan") })]
    await draw()
    await openLine("Address")
    vi.mocked(editSavedPlace).mockRejectedValueOnce(new Error(alreadySavedMessage("Fuunji")))
    typeInto(field("saved-Tofu-place"), "Fuunji")
    await leave(field("saved-Tofu-place"))
    expect(said()).toBe("Fuunji is already in Places.")
    expect(field("saved-Tofu-place").value).toBe("Okutan")
    expect(line("Address")!.textContent).toBe("AddressKyoto, Japan")
    typeInto(field("saved-Tofu-place"), "")
    await leave(field("saved-Tofu-place"))
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Tofu", place: null })
    expect(line("Address")!.textContent).toBe("AddressNone")
  })

  it("a Maps link replaces the name in the header, and the place", async () => {
    saved = [place("Ramen place")]
    vi.mocked(fillSavedPlace).mockResolvedValue({
      place: place("Fuunji", { id: "Ramen place", place: at("Fuunji", "Yoyogi, Tokyo, Japan"), phone: "+81 3" }) as never,
      missing: ["website", "phone"],
      onTrips: null,
    })
    await draw()
    await openLine("Google Maps link")
    typeInto(field("saved-Ramen place-maps-link"), LINKS[0])
    await click("Fill")
    // What it filled is on the lines, so its box shuts.
    expect(field("saved-Ramen place-maps-link")).toBeNull()
    expect(fillSavedPlace).toHaveBeenCalledWith("Ramen place", LINKS[0])
    // The name is written in the header, so there is no Name box (Travel polish 7, part 22).
    expect(field("saved-Ramen place-name")).toBeNull()
    expect(button("Rename Fuunji")!.textContent).toBe("Fuunji")
    expect(line("Address")!.textContent).toBe("AddressYoyogi, Tokyo, Japan")
    expect(line("Phone")!.textContent).toBe("Phone+81 3")
    expect(list()).toEqual(["Fuunji"])
    expect(said()).toBe("Filled the name and place. Website and phone need a Google Maps key.")
    expect(editSavedPlace).not.toHaveBeenCalled()
  })

  it.each(["with no signal", "in the Bin"])("only reads %s, and its website still opens", async (where) => {
    offline.now = where === "with no signal"
    const deletedAt = where === "in the Bin" ? new Date().toISOString() : null
    saved = [place("Tofu", { place: at("Okutan", "Kyoto, Japan"), website: "https://tofu.example", been: true, deletedAt })]
    await draw(deletedAt ? { tab: "bin" } : {})
    expect(line("Address")!.textContent).toBe("AddressKyoto, Japan")
    expect(line("Website")!.querySelector("a")!.getAttribute("href")).toBe("https://tofu.example")
    expect(field("saved-Tofu-been").matches(":disabled")).toBe(true)
    // Nothing saved, so nothing to read, and no Add where nothing can be added.
    expect(line("Phone")).toBeUndefined()
    expect(line("Google Maps link")).toBeUndefined()
    expect(button("Add a photo")).toBeUndefined()
    for (const name of ["Type", "Address", "Website"]) await openLine(name)
    expect(document.body.querySelector("[data-slot=popover-content], [role=menu]")).toBeNull()
    expect(button("New place")).toBeUndefined()
  })
})

describe("Been here (part 4)", () => {
  const louvre = at("Louvre Museum", "Rue de Rivoli, 75001 Paris, France", 48)

  it("ticks on the click, goes back when refused, and gives the place a row on Been", async () => {
    saved = [place("Louvre Museum", { place: louvre })]
    await draw()
    const tick = () => field("saved-Louvre Museum-been")
    vi.mocked(editSavedPlace).mockRejectedValueOnce(new Error("no"))
    await act(async () => tick().click())
    await settle()
    expect(tick().getAttribute("aria-checked")).toBe("false")
    await act(async () => tick().click())
    await settle()
    expect(editSavedPlace).toHaveBeenLastCalledWith({ savedPlaceId: "Louvre Museum", been: true })
    expect(tick().getAttribute("aria-checked")).toBe("true")
    // Still on Saved, with no mark there.
    expect(row("Louvre Museum").textContent).not.toContain("Before Travel")
    const been = [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find((each) => each.textContent?.startsWith("Been"))!
    expect(been.textContent).toBe("Been1")
    await act(async () => void been.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    await settle()
    expect(row("Louvre Museum").textContent).toContain("Before Travel")
    expect(tick()).not.toBeNull()
    await act(async () => tick().click())
    await settle()
    expect(list()[0]).toContain("No places you've been to yet.")
  })

  it("joins a visit to the same place, last in its visits, and has its own fold by trip", async () => {
    saved = [place("Louvre", { id: "saved-louvre", place: louvre, been: true }), place("Okutan", { been: true })]
    cards = [visit("Louvre Museum", { place: louvre, tripId: "paris", tripName: "Paris" })]
    await draw({ tab: "been" })
    expect(list()).toEqual(["Louvre Museum", "Okutan"])
    expect(row("Louvre Museum").textContent).toContain("2 visits · Paris · Day 2")
    const visits = [...host.querySelectorAll<HTMLElement>('aside li a')]
    expect(visits.map((each) => each.textContent)).toEqual([expect.stringContaining("Paris · Day 2"), "Before Travel"])
    expect(visits[1].getAttribute("data-open")).toBe("saved-louvre")
    act(() => root.render(null))
    await draw({ tab: "been", group: "trip", sort: "name" })
    expect(list()).toEqual(["Paris1", "Louvre Museum", "Before Travel2", "Louvre", "Okutan"])
  })

  it("says Try again when either half of Been can't be read", async () => {
    // A name of its own, so nothing read by an earlier test stands in for it.
    vi.resetModules()
    cards = []
    vi.mocked(loadTripPlaces).mockRejectedValueOnce(new Error("no"))
    const fresh = await import("@/components/travel/places-section")
    const tooltips = await import("@/components/ui/tooltip")
    act(() =>
      root.render(
        <tooltips.TooltipProvider>
          <fresh.PlacesSection trips={[]} search={{ section: "places", tab: "been" }} frame={(panels) => <>{panels.middle}</>} onSavedCount={() => {}} />
        </tooltips.TooltipProvider>
      )
    )
    await settle()
    expect(button("Try again")).toBeDefined()
    await click("Try again")
    expect(host.textContent).toContain("No places you've been to yet.")
  })

  it("has a pin on Overview's map whose card opens it in Places", async () => {
    services.mapsKey = "key"
    const pins: { title: string; press: () => void }[] = []
    window.google = {
      maps: {
        Map: vi.fn(function () { return { fitBounds: () => {}, setCenter: () => {}, setZoom: () => {} } }),
        Marker: vi.fn(function ({ title }: { title: string }) {
          const pin = { title, press: () => {} }
          pins.push(pin)
          return { addListener: (_event: string, run: () => void) => (pin.press = run), setMap: () => {}, setIcon: () => {}, setZIndex: () => {} }
        }),
        LatLngBounds: vi.fn(function () { return { extend: () => {} } }),
        SymbolPath: { CIRCLE: 0 },
      },
    } as never
    window.localStorage.setItem("travel-trips-map-pins", "visited")
    vi.mocked(loadVisited).mockResolvedValue([{ savedPlaceId: "s1", title: "Louvre", lat: 48, lng: 2 }])
    act(() => root.render(<TooltipProvider><TripsMap /></TooltipProvider>))
    await settle()
    expect(pins.map((pin) => pin.title)).toEqual(["Louvre, Before Travel"])
    await act(async () => pins[0].press())
    expect(host.textContent).toContain("LouvreBefore Travel")
    expect(host.textContent).not.toContain("Not rated")
    await click("Open in Places")
    expect(navigate).toHaveBeenLastCalledWith({ to: "/trips", search: { section: "places", open: "s1" } })
  })

  it("counts in Overview's Countries, once with a visit to the same place", async () => {
    const overview = async () => {
      act(() =>
        root.render(
          <TooltipProvider>
            <TripsOverview
              trips={[trip("Tokyo")]}
              layout={{ top: { columns: 1, spots: ["countries"] }, bottom: { columns: 0, spots: [] } } as never}
              onChange={() => {}}
            />
          </TooltipProvider>
        )
      )
      await settle()
    }
    await overview()
    expect(host.textContent).toContain("No countries been to yet.")
    act(() => root.render(null))
    cards = [visit("Fuunji", { place: at("Fuunji", "Yoyogi, Tokyo, Japan") }), visit("Bar", { place: at("Bar", "", 1, null) })]
    saved = [place("Louvre", { place: louvre, been: true }), place("Bar", { place: at("Bar", "", 1, null), been: true }), place("Rome", { place: at("Rome", "Rome, Italy") })]
    await overview()
    expect(host.textContent).toContain("2 countries, 2 cities")
    expect(host.textContent).toContain("France")
    expect(host.textContent).toContain("1 place has no address")
  })
})

describe("By country (part 5)", () => {
  const some = () => [
    place("Tofu", { place: at("Tofu", "Nanzen-ji, Kyoto 606-8435, Japan") }),
    place("Ramen", { place: at("Ramen", "Yoyogi, Tokyo, Japan") }),
    place("Louvre", { place: at("Louvre", "75001 Paris, France") }),
    place("Mine"),
    place("Curry", { place: at("Curry", "Ginza, Tokyo, Japan") }),
  ]

  it("folds by country with the cities inside, and each stays shut after a reload", async () => {
    saved = some()
    await draw({ group: "country", sort: "name" })
    expect(list()).toEqual(["🇫🇷 France1", "Paris1", "Louvre", "🇯🇵 Japan3", "Kyoto1", "Tofu", "Tokyo2", "Curry", "Ramen", "No country1", "Mine"])
    await click("Fold Tokyo")
    await click("Fold 🇫🇷 France")
    const shut = ["🇫🇷 France1", "🇯🇵 Japan3", "Kyoto1", "Tofu", "Tokyo2", "No country1", "Mine"]
    expect(list()).toEqual(shut)
    act(() => root.render(null))
    await draw({ group: "country", sort: "name" })
    expect(list()).toEqual(shut)
    await click("Fold 🇯🇵 Japan")
    expect(list()).toEqual(["🇫🇷 France1", "🇯🇵 Japan3", "No country1", "Mine"])
    await click("Open 🇯🇵 Japan")
    expect(list()).toEqual(shut)
  })

  it("keeps the table's columns in line while places are ticked", async () => {
    saved = some()
    await draw({ group: "country" })
    const spans = () => [...host.querySelectorAll("tbody td[colspan]")].map((cell) => cell.getAttribute("colspan"))
    expect(new Set(spans())).toEqual(new Set(["4"]))
    await click("Mass select")
    expect(new Set(spans())).toEqual(new Set(["5"]))
  })
})
