// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  button, card, click, openList, openPanel, panel, press, repeat, screenIs, settle, startPanel, stopPanel, type, types, type PanelOptions,
} from "@/components/travel/panel-test-support"
import { ActivityDetails } from "@/components/travel/activity-details"
import { ActivityPanel } from "@/components/travel/activity-panel"
import { CopyQuestions, InPlacesQuestion } from "@/components/travel/copy-question"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import type { TripList } from "@/components/travel/trip-context"
import { addGoAgain, addManyPlaces, addSavedPlace, changeInPlaces, changeSavedPlaceList, copyToTrip, editSavedPlace, loadSavedPlace, makeSavedPlace, saveManyAsPlaces, takeOffTrip } from "@/lib/api/travel/saved-places"
import { loadTrips, placeActivity, saveActivity, saveTrip, type Activity } from "@/lib/api/travel/trips"
import { cityFields } from "@/lib/travel/city"
import type { TripSearch } from "@/lib/travel/trip-search"
import type { YourPlaces } from "@/lib/travel/trip-places"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 11, stage 4: the Places block and a trip's lists of places. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({
  makeActivity: vi.fn(async () => ({ id: "new" })), loadTrip: vi.fn(), saveActivity: vi.fn(async () => undefined), saveTrip: vi.fn(async () => undefined), loadTrips: vi.fn(),
  placeActivity: vi.fn(async () => undefined), binActivityList: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/repeats", () => ({ makeRepeat: vi.fn(async () => ({ id: "new" })), saveRepeat: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({
  loadSavedPlaces: vi.fn(async () => []),
  loadSavedPlace: vi.fn(),
  addSavedPlace: vi.fn(async () => ({ id: "copy" })),
  addGoAgain: vi.fn(async () => ({ id: "copy" })),
  copyToTrip: vi.fn(async () => ({ id: "copy" })),
  addManyPlaces: vi.fn(async () => ({ firstId: "copy", added: 2, already: 0, gone: 0 })),
  makeSavedPlace: vi.fn(async () => ({ id: "made" })),
  saveManyAsPlaces: vi.fn(async () => ({ added: 1 })),
  changeSavedPlaceList: vi.fn(async () => undefined),
  takeOffTrip: vi.fn(async () => undefined),
  changeInPlaces: vi.fn(async () => undefined),
  editSavedPlace: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
const signal = vi.hoisted(() => ({ off: false }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => signal.off }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => async () => undefined,
  useRouter: () => ({ invalidate: async () => {} }),
  useBlocker: () => ({ status: "idle" }),
}))
vi.setConfig({ testTimeout: 30_000 })

const ADDRESS = {
  Tokyo: "1-1 Yoyogi, Shibuya City, Tokyo 151-0053, Japan",
  Kyoto: "Kiyomizu, Higashiyama Ward, Kyoto 605-0862, 日本",
  Osaka: "1-1 Dotonbori, Chuo Ward, Osaka 542-0071, Japan",
}
type CityName = keyof typeof ADDRESS
const at = (name: string, city: CityName) => ({ name, address: ADDRESS[city], lat: null, lng: null, placeId: `${name}-${city}` })
const own = (title: string, typeId: string, city: CityName | null, patch: object = {}) => {
  const place = city && at(title, city)
  return { id: title, title, typeId, place, ...cityFields(place), line: null, been: false, deletedAt: null, photoUrl: null, photoCredit: null, website: null, menuUrl: null, phone: null, ...patch }
}
const visit = (title: string, city: CityName, patch: object = {}) => ({
  ...own(title, "type-food", city), tripId: "old", tripName: "Kyoto again", tripStart: "2025-03-01", day: 4, done: true, goAgain: false, rating: 5, flight: false, ...patch,
})
const on = (title: string, day: number | null, typeId: string, city: CityName, patch: Partial<Activity> = {}) =>
  card(title, day, { typeId, place: at(title, city) as never, ...cityFields(at(title, city)), ...patch })

const CARDS = [
  on("Hotel Shibuya", 1, "type-hotel", "Tokyo", { nights: 1 }),
  on("Temple", 2, "type-sight", "Kyoto", { startTime: "13:00", durationMinutes: 60 }),
  on("Ichiran", 2, "type-food", "Kyoto", { startTime: "12:00", durationMinutes: 60 }),
  card("Lunch", 1, { typeId: "type-food" }),
  on("Omen", null, "type-food", "Kyoto"),
]
const YOURS = {
  saved: [
    own("Fuunji", "type-food", "Tokyo", { line: "Mo says go early", phone: "+81 3-5550-0142", menuUrl: "https://menu.example" }),
    own("Hoshi Ramen", "type-food", "Kyoto"), own("Blue Bottle", "type-cafe", "Kyoto"), own("Hotel Nishi", "type-hotel", "Kyoto"),
    own("Takoyaki", "type-food", "Osaka"), own("Somewhere", "type-food", null),
  ],
  past: [visit("Menya", "Kyoto"), visit("Menya", "Kyoto", { id: "older", tripStart: "2023-03-01", rating: 2 })],
} as unknown as YourPlaces

const list = (search: TripSearch, { value, cards = CARDS, ...options }: PanelOptions & { cards?: Activity[] } = {}) =>
  openList(cards, search, { trip: { destination: "Japan", destinationCountry: "JP" } as never, value: { yours: YOURS, ...value }, ...options })
const FOOD = { list: "type-food" }

const rows = () => [...panel().querySelectorAll<HTMLElement>("tbody tr")].filter((row) => row.querySelector("[data-hold]"))
const names = () => rows().map((row) => row.querySelector("[data-hold]")!.getAttribute("data-hold"))
const rowOf = (id: string) => rows().find((row) => row.querySelector(`[data-hold="${id}"]`))!
const text = () => panel().textContent ?? ""
const popover = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"]')!
const days = () => [...popover().querySelectorAll<HTMLElement>("[data-radix-scroll-area-viewport] button")].map((each) => each.textContent)
/** A row opens once its bar has grown. */
async function open(id: string) {
  await act(async () => rowOf(id).click())
  await settle(260)
}
/** The search waits for a pause in the typing. */
async function search(words: string) {
  await type(panel().querySelector<HTMLInputElement>('input[name="trip-place-search"]')!, words)
  await settle(340)
}
const pick = async (words: string) => {
  await act(async () => [...popover().querySelectorAll("button")].find((each) => each.textContent?.startsWith(words))!.click())
  await settle()
}
async function rightClick(id: string, what?: string) {
  await act(async () => void rowOf(id).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })))
  await settle()
  const items = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')]
  if (what) {
    await act(async () => items.find((each) => each.textContent === what)!.click())
    await settle()
  }
  return items.map((each) => each.textContent)
}
/** A row of the list's own ⋮. */
async function more(row: string) {
  await click("More for restaurants")
  await click(row, popover())
}
async function blockMenu() {
  await act(async () => void button("More for Places")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })))
  await settle()
  return [...document.body.querySelectorAll<HTMLElement>('[role^="menuitem"]')]
}

beforeEach(() => {
  startPanel()
  signal.off = false
  vi.mocked(loadSavedPlace).mockImplementation(async (id) => ({ ...YOURS.saved.find((place) => place.id === id)!, notes: "", createdAt: "2099-01-01T00:00:00.000Z" }) as never)
})
afterEach(stopPanel)

describe("a list of the trip's places (parts 12, 18, 19 and 24)", () => {
  it("has the ones on the trip by day with Ideas last, then his own in the trip's cities, each once", () => {
    list(FOOD)
    expect(names()).toEqual(["Lunch", "Ichiran", "Omen", "Fuunji", "Hoshi Ramen", "Menya"])
    expect(rowOf("Ichiran").textContent).toContain("Day 2 · 12:00 PM")
    expect(rowOf("Omen").textContent).toContain("Ideas")
    expect(rowOf("Fuunji").textContent).toContain("Tokyo · Mo says go early")
    expect(rowOf("Menya").textContent).toContain("Went in March 2025")
    expect(rowOf("Menya").textContent).toContain("5")
    expect(text()).toContain("1 saved restaurant has no city yet")
  })

  it("shows the ones with no city, and what a search finds in other cities, when asked", async () => {
    const now = list(FOOD)
    await click("Show")
    expect(names()).toContain("Somewhere")
    await search("tako")
    expect(now.list.listQ).toBe("tako")
    expect(names()).toEqual([])
    expect(text()).toContain("1 more in other cities")
    await click("Show")
    expect(names()).toEqual(["Takoyaki"])
  })

  it("finds 日本 by typing Japan, and says when nothing matches", () => {
    list({ ...FOOD, listQ: "japan" })
    expect(names()).toContain("Hoshi Ramen")
    stopPanel()
    startPanel()
    const now = list({ ...FOOD, listQ: "zzz" })
    expect(text()).toContain('No restaurants match "zzz".')
    return click("Clear filters").then(() => expect(now.list.listQ).toBeUndefined())
  })

  it("opens its first place without a click, and the one clicked", async () => {
    const now = list(FOOD)
    expect(rowOf("Lunch").getAttribute("aria-current") ?? rowOf("Lunch").querySelector('[aria-current="true"]')).toBeTruthy()
    expect(now.list.listOpen).toBeUndefined()
    await open("Fuunji")
    expect(now.list.listOpen).toBe("Fuunji")
    const right = panel().querySelector("aside")!
    expect(right.querySelector("h2")!.textContent).toBe("Fuunji")
    expect(button("Add to a day", right)).toBeDefined()
  })

  it("opens All places for a type that was removed, and Hotels says which nights have none", () => {
    list({ list: "gone" })
    expect(panel().querySelector("h2")!.textContent).toBe("All places")
    expect(names()).toContain("Temple")
    stopPanel()
    startPanel()
    list({ list: "type-hotel" })
    expect(rowOf("Hotel Shibuya").textContent).toContain("Day 1")
    expect(text()).toContain("No hotel yet for the night of Day 2.")
  })

  it("only reads with no signal", async () => {
    signal.off = true
    list(FOOD, { value: { yours: YOURS, readOnly: true } })
    expect(names()).toEqual(["Lunch", "Ichiran", "Omen", "Fuunji", "Hoshi Ramen", "Menya"])
    for (const name of ["New place", "Mass select", "Add Fuunji to a day"]) expect(button(name)).toBeUndefined()
    await open("Fuunji")
    expect(loadSavedPlace).not.toHaveBeenCalled()
    expect(panel().querySelector("aside")!.textContent).toContain("Mo says go early")
    expect(panel().querySelector("aside")!.textContent).toContain("The rest of its notes needs a signal.")
  })

  it("says his places could not be read, and keeps the trip's own", () => {
    list({ list: "type-cafe" }, { value: { yours: null } })
    expect(text()).toContain("Your saved places could not be read.")
  })
})

describe("adding and moving from a list (parts 12, 13, 14 and 16)", () => {
  it("adds one with a click on a day, at the first free time of its kind, and stays in the list", async () => {
    const now = list(FOOD)
    await click("Add Hoshi Ramen to a day")
    expect(days()).toHaveLength(4)
    expect(popover().textContent).toContain("Ideas")
    await pick("Day 2")
    // 12:00 PM is Ichiran's, so it is dinner.
    expect(addSavedPlace).toHaveBeenCalledWith("trip-1", "Hoshi Ramen", expect.objectContaining({ day: 2, startTime: "18:00", mustDo: false }))
    expect(now.list.list).toBe("type-food")
  })

  it("adds a past one, and a hotel once its nights are said", async () => {
    list(FOOD)
    await click("Add Menya to a day")
    await pick("Ideas")
    expect(addGoAgain).toHaveBeenCalledWith("trip-1", "Menya", expect.objectContaining({ day: null }))
    stopPanel()
    startPanel()
    list({ list: "type-hotel" })
    await click("Add Hotel Nishi to a day")
    await pick("Day 2")
    expect(addSavedPlace).not.toHaveBeenCalled()
    expect(popover().textContent).toContain("night")
  })

  it("keeps a free time when moved, gives a taken one the next, and one from Ideas its own", async () => {
    list(FOOD)
    await click("Ichiran: Day 2 · 12:00 PM")
    await pick("Day 3")
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "Ichiran", day: 3, order: [] })
    stopPanel()
    startPanel()
    list(FOOD)
    await click("Omen: Ideas")
    await pick("Day 2")
    expect(JSON.stringify(vi.mocked(placeActivity).mock.lastCall)).toContain("18:00")
  })

  it("takes a place off the trip and keeps it, and offers a name alone Delete", async () => {
    const refresh = vi.fn(async () => {})
    const refreshTrip = vi.fn(async () => {})
    list(FOOD, { value: { refresh, refreshTrip } })
    await click("Ichiran: Day 2 · 12:00 PM")
    await pick("Take it off the trip")
    expect(takeOffTrip).toHaveBeenCalledWith("Ichiran", expect.anything())
    // It saved the place, so his places are read again and not the trip alone.
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(refreshTrip).not.toHaveBeenCalled()
    await click("Lunch: Day 1")
    expect(popover().textContent).not.toContain("Take it off the trip")
    stopPanel()
    startPanel()
    list(FOOD)
    expect(await rightClick("Lunch")).toEqual(["Delete"])
  })

  it("adds the ticked ones together", async () => {
    list(FOOD)
    await click("Mass select")
    // The trip's own have no tick.
    expect(rowOf("Ichiran").querySelector('[role="checkbox"]')).toBeNull()
    for (const id of ["Fuunji", "Hoshi Ramen"]) await act(async () => rowOf(id).querySelector<HTMLElement>('[role="checkbox"]')!.click())
    await click("2 selected")
    await click("Add to a day", popover())
    await pick("Day 3")
    expect(vi.mocked(addManyPlaces).mock.lastCall).toMatchObject([
      "trip-1", [{ id: "Fuunji", startTime: "12:00" }, { id: "Hoshi Ramen", startTime: "18:00" }], expect.anything(),
    ])
    expect(text()).not.toContain("2 selected")
  })
})

describe("New place, pictures, right-click and saving them all (parts 15, 20, 22 and 23)", () => {
  it("makes a place in the city said, and asks when the trip has several", async () => {
    const now = list({ list: "type-cafe" })
    await click("New place")
    const name = document.querySelector<HTMLInputElement>("#new-place-name")!
    await type(name, "% Arabica")
    await act(async () => void name.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    await click("Create place")
    expect(vi.mocked(showErrorToast).mock.lastCall![0]).toMatch(/^Say which city it is in/)
    expect(makeSavedPlace).not.toHaveBeenCalled()
    await type(document.querySelector<HTMLInputElement>("#new-place-city")!, "kyoto")
    await click("Create place")
    await settle()
    expect(makeSavedPlace).toHaveBeenCalledWith(expect.objectContaining({ title: "% Arabica", typeId: "type-cafe", foundCity: { name: "Kyoto", country: "JP" } }))
    expect(now.list.listOpen).toBe("made")
  })

  it("shows as pictures, two groups, and is remembered in this browser", async () => {
    list(FOOD)
    await click("Show as pictures")
    // The trip has a Map tab of its own.
    expect(button("Show on a map")).toBeUndefined()
    expect(panel().querySelector("table")).toBeNull()
    expect([...panel().querySelectorAll("ul [data-hold]")].map((each) => each.getAttribute("data-hold"))).toEqual(["Lunch", "Ichiran", "Omen", "Fuunji", "Hoshi Ramen", "Menya"])
    expect(button("Mass select")).toBeUndefined()
    expect(window.localStorage.getItem("travel-trip-places-view")).toContain("pictures")
  })

  it("has the menu, the phone and the address of a place on its right-click, and Delete for a saved one", async () => {
    list(FOOD)
    expect(await rightClick("Fuunji")).toEqual(["Mass select", "Google Maps", "Open menu", "Call +81 3-5550-0142", "Copy address", "Add to a day", "Delete"])
    await press(document.body.querySelector('[role="menu"]')!, "Escape")
    await settle()
    await rightClick("Hoshi Ramen", "Delete")
    expect(changeSavedPlaceList).toHaveBeenCalledWith(["Hoshi Ramen"], "bin")
  })

  it("renames a card, a saved place and one from another trip from their rows", async () => {
    list(FOOD)
    for (const [id, now] of [["Ichiran", "Ichiran Gion"], ["Fuunji", "Fuunji Shinjuku"], ["Menya", "Menya Inoichi"]]) {
      await click(`Name of ${id}`)
      const name = popover().querySelector("input")!
      await type(name, now)
      await press(name, "Enter")
      await settle()
    }
    expect(vi.mocked(saveActivity).mock.calls.map(([input]) => input)).toEqual([
      { activityId: "Ichiran", title: "Ichiran Gion" },
      { activityId: "Menya", title: "Menya Inoichi" },
    ])
    expect(vi.mocked(editSavedPlace).mock.calls).toEqual([[{ savedPlaceId: "Fuunji", title: "Fuunji Shinjuku" }]])
  })

  it("says why an address could not be copied", async () => {
    list(FOOD)
    await rightClick("Ichiran", "Copy address")
    expect(vi.mocked(showErrorToast).mock.lastCall![0]).toContain("The address could not be copied.")
  })

  it("saves every place of the list that isn't in Places, never a name alone", async () => {
    list(FOOD)
    await more("Save every place on the trip2")
    expect(vi.mocked(saveManyAsPlaces).mock.lastCall![0]).toEqual(["Ichiran", "Omen"])
  })
})

describe("the Places block (part 12)", () => {
  const block = () => panel().querySelector<HTMLElement>('[data-page-block="notePlaces"]')!
  const blockRows = () => [...block().querySelectorAll("button")].map((each) => each.textContent).filter((words) => /\d$/.test(words ?? ""))
  const shown = vi.fn()
  const held: TripList = { key: null, q: "", city: undefined, open: undefined, show: shown, change: () => {} }
  const page = async (patch: object = {}) => {
    openPanel(CARDS, { trip: { description: "", ...patch } as never, page: { repeats: [repeat("Gym")] } as never, value: { yours: YOURS, list: held } }, <TripDetailsPanel />)
    await settle()
  }

  it("lists his types with how many are on the trip, and opens one, locked or not", async () => {
    await page()
    expect(blockRows()).toEqual(["All places5", "Restaurants3", "Cafes0", "Sights1", "Hotels1"])
    await act(async () => [...block().querySelectorAll("button")].find((each) => each.textContent === "Restaurants3")!.click())
    expect(shown).toHaveBeenLastCalledWith("type-food")
    stopPanel()
    startPanel()
    await page({ descriptionLocked: true })
    expect(blockRows()).toHaveLength(5)
    expect(button("More for Places")).toBeUndefined()
    // Opening a trip saves nothing.
    expect(saveTrip).not.toHaveBeenCalled()
  })

  it("hides a row from its ⋮ and saves that with no words on the page", async () => {
    await page()
    await act(async () => (await blockMenu()).find((each) => each.textContent === "Cafes")!.click())
    await settle(1200)
    expect(blockRows()).toEqual(["All places5", "Restaurants3", "Sights1", "Hotels1"])
    const { description } = vi.mocked(saveTrip).mock.lastCall![0] as { description: string }
    expect(JSON.parse(description).content[0]).toEqual({ type: "notePlaces", attrs: { hidden: expect.arrayContaining([types.find(({ builtin }) => builtin === "cafe")!.id]) } })
  })
})

describe("a place that is in Places too (part 29)", () => {
  const omen = on("Omen", 1, "type-food", "Kyoto")
  /** The open activity's lines, under the question as the right panel has it. */
  const draw = (savedIds: string[], openId = "Omen", value: PanelOptions["value"] = {}) =>
    openPanel([omen], { page: { savedIds }, value: { yours: YOURS, ...value } }, (
      <CopyQuestions openId={openId}>
        <InPlacesQuestion activityId="Omen" busy={false} run={async (change) => { await change(); return true }} />
        <ActivityDetails activity={omen} done={false} onDone={() => {}} />
      </CopyQuestions>
    ))
  const lineOf = (name: string) => ["button", "> *"].flatMap((each) => [...panel().querySelectorAll<HTMLElement>(`[data-slot="property-rows"] ${each}`)]).find((each) => each.textContent?.startsWith(name))
  async function newType(answer: object) {
    vi.mocked(saveActivity).mockResolvedValueOnce(answer as never)
    await act(async () => void lineOf("Type")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await settle()
    await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === "Cafe")!.click())
    await settle()
  }

  it("asks from the line that was changed, and changes Places with one click", async () => {
    draw(["Omen"])
    const copy = { savedPlaceId: "saved-omen", fields: ["typeId"] }
    await newType({ inPlaces: copy })
    expect(document.body.textContent).toContain("Type changed on this trip.")
    expect(document.body.textContent).toContain("Change it in Places too?")
    await click("Change it too")
    expect(changeInPlaces).toHaveBeenCalledWith("Omen", copy)
    expect(document.body.textContent).not.toContain("changed on this trip")
  })

  it("leaves Places alone with Only here, and drops the question once both say the same", async () => {
    draw(["Omen"])
    await newType({ inPlaces: { savedPlaceId: "saved-omen", fields: ["typeId"] } })
    await click("Only here")
    expect(document.body.textContent).not.toContain("changed on this trip")
    await newType({ inPlaces: { savedPlaceId: "saved-omen", fields: ["typeId"] } })
    expect(document.body.textContent).toContain("changed on this trip")
    await newType({ inPlaces: { savedPlaceId: "saved-omen", fields: [] } })
    expect(document.body.textContent).not.toContain("changed on this trip")
    expect(changeInPlaces).not.toHaveBeenCalled()
  })

  it("says whether it is in Places, and saves it from the same line", async () => {
    draw(["Omen"])
    expect(lineOf("In Places")!.textContent).toBe("In PlacesSaved")
    stopPanel()
    startPanel()
    draw([])
    await act(async () => lineOf("In Places")!.click())
    await settle()
    expect(vi.mocked(saveManyAsPlaces).mock.calls[0][0]).toEqual(["Omen"])
  })
})

describe("Add to another trip (part 31)", () => {
  const trips = { trips: [["trip-1", "Kyoto"], ["osaka", "Osaka in May"]].map(([id, name]) => ({ id, name, days: 3, startDate: null, timeZone: null, archived: false, deletedAt: null, cities: [] })) }
  const others = { yours: { ...YOURS, otherTrips: true } }

  it("copies a place of the list to the trip picked, without this one in it, and stays here", async () => {
    vi.mocked(loadTrips).mockResolvedValue(trips as never)
    const now = list(FOOD, { value: others })
    await rightClick("Ichiran", "Add to another trip")
    expect(popover().textContent).toContain("Osaka in May")
    expect(popover().textContent).not.toContain("Kyoto")
    await click("Add to a trip", popover())
    expect(copyToTrip).toHaveBeenCalledWith("osaka", "Ichiran", expect.objectContaining({ day: null }))
    expect(now.list.list).toBe("type-food")
    expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
  })

  it("isn't there with no other trip, or on a place not on this one", async () => {
    list(FOOD, { value: others })
    expect(await rightClick("Fuunji")).not.toContain("Add to another trip")
    stopPanel()
    startPanel()
    list(FOOD)
    expect(await rightClick("Ichiran")).not.toContain("Add to another trip")
  })

  it("is in the open activity's menu too", async () => {
    vi.mocked(loadTrips).mockResolvedValue(trips as never)
    openPanel([on("Omen", 1, "type-food", "Kyoto")], { value: others }, <ActivityPanel activityId="Omen" />)
    await click("More for this activity")
    await click("Add to another trip")
    await act(async () => document.body.querySelector<HTMLButtonElement>('button[type="submit"]')!.click())
    expect(copyToTrip).toHaveBeenCalledWith("osaka", "Omen", expect.objectContaining({ day: null }))
  })
})
