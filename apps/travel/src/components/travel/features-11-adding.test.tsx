// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { RecordFooter } from "@/components/shared/record-footer"
import { AddManyToTrip, addToTripAction } from "@/components/travel/add-to-trip"
import {
  addNewOn, card, choices, click, column, formField, newField, openPanel, press, screenIs, sendNew, settle, startPanel, stopPanel, timeRow, type, types,
} from "@/components/travel/panel-test-support"
import type { GoingPlace } from "@/components/travel/place-actions"
import { addGoAgain, addManyPlaces, addSavedPlace, saveAsPlace } from "@/lib/api/travel/saved-places"
import { loadTrip, makeActivity, type TripListRow } from "@/lib/api/travel/trips"
import { cityFields } from "@/lib/travel/city"
import type { YourPlaces } from "@/lib/travel/trip-places"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel features 11, stage 3: clicking a free time, a day's + and Add to a trip. */

vi.mock("@/lib/api/travel/days", () => ({}))
vi.mock("@/lib/api/travel/trips", () => ({ makeActivity: vi.fn(async () => ({ id: "new" })), loadTrip: vi.fn(), saveActivity: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/repeats", () => ({ makeRepeat: vi.fn(async () => ({ id: "new" })), saveRepeat: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/trip-notes", () => ({}))
vi.mock("@/lib/api/travel/trip-admin", () => ({}))
vi.mock("@/lib/api/travel/trip-draft", () => ({}))
vi.mock("@/lib/api/travel/maps-link", () => ({}))
vi.mock("@/lib/api/travel/booking-email", () => ({}))
vi.mock("@/lib/api/travel/calendar", () => ({}))
vi.mock("@/lib/api/travel/saved-places", () => ({
  loadSavedPlaces: vi.fn(async () => []),
  addSavedPlace: vi.fn(async () => ({ id: "copy" })),
  addGoAgain: vi.fn(async () => ({ id: "copy" })),
  copyToTrip: vi.fn(async () => ({ id: "copy" })),
  addManyPlaces: vi.fn(async () => ({ firstId: "copy", added: 2, already: 0, gone: 0 })),
  saveAsPlace: vi.fn(async () => ({ id: "kept" })),
}))
vi.mock("@/lib/api/travel/services", () => ({ searchPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({}))
vi.mock("@/components/travel/use-travel-services", () => ({ useTravelServices: () => ({ google: false, unsplash: false, mapsKey: null, ready: true }) }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/travel/use-phone", () => ({ usePhone: () => screenIs.phone }))
const navigate = vi.hoisted(() => vi.fn(async () => undefined))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.setConfig({ testTimeout: 30_000 })

beforeEach(startPanel)
afterEach(stopPanel)

const ADDRESS = { Tokyo: "1-1 Yoyogi, Shibuya City, Tokyo 151-0053, Japan", Kyoto: "Kiyomizu, Higashiyama Ward, Kyoto 605-0862, Japan", Osaka: "1-1 Dotonbori, Chuo Ward, Osaka 542-0071, Japan" }
const at = (name: string, city: keyof typeof ADDRESS) => ({ name, address: ADDRESS[city], lat: null, lng: null, placeId: `${name}-${city}` })
const own = (title: string, typeId: string, city: keyof typeof ADDRESS | null, line: string | null = null) => {
  const place = city && at(title, city)
  return { id: title, title, typeId, place, ...cityFields(place), line, been: false, deletedAt: null, photoUrl: null, photoCredit: null, website: null, menuUrl: null, phone: null }
}
const HOTEL = card("Hotel Shibuya", 1, { typeId: "type-hotel", nights: 1, place: at("Hotel Shibuya", "Tokyo") as never, ...cityFields(at("Hotel Shibuya", "Tokyo")) })
const TEMPLE = card("Temple", 2, { startTime: "13:00", durationMinutes: 60, place: at("Temple", "Kyoto") as never, ...cityFields(at("Temple", "Kyoto")) })
const YOURS = {
  saved: [own("Fuunji", "type-food", "Tokyo", "Mo says go early"), own("Hoshi Ramen", "type-food", "Kyoto"), own("Blue Bottle", "type-cafe", "Kyoto"), own("Hotel Nishi", "type-hotel", "Kyoto"), own("Takoyaki", "type-food", "Osaka"), own("Bare", "type-food", null)],
  past: [],
} as unknown as YourPlaces
const trip = { trip: { destination: "Japan", destinationCountry: "JP" } as never, value: { yours: YOURS } }

const box = () => document.body.querySelector<HTMLInputElement>('input[aria-label="Search your Places"]')!
const listed = () => [...document.body.querySelectorAll<HTMLElement>('[role="listbox"][aria-label="Your Places"] [role="option"]')]
const names = () => listed().map((row) => row.querySelector(".truncate")!.textContent)
const field = (id: string) => document.getElementById(id) as HTMLInputElement
/** The open form's own button, since the button that opened it has the same words. */
const sendForm = async () => {
  await act(async () => [...document.body.querySelectorAll<HTMLButtonElement>('button[type="submit"]')].at(-1)!.click())
  await settle()
}
async function searchOn(time: HTMLElement) {
  await act(async () => time.click())
  await settle()
  await click("Your Places", choices())
}
async function choose(id: string, option: string) {
  await act(async () => void field(id).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  await settle()
  await act(async () => {
    const row = [...document.body.querySelectorAll<HTMLElement>('[role="option"], [role="menuitem"]')].find((each) => each.textContent!.includes(option))!
    row.focus()
    row.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  await settle()
}

describe("Search your Places on a free time (part 5)", () => {
  it("lists that day's city first, then the trip's others, then the ones with no city", async () => {
    openPanel([HOTEL, TEMPLE], trip)
    await searchOn(timeRow(2, "9:00 AM"))
    expect(names()).toEqual(["Hoshi Ramen", "Blue Bottle", "Hotel Nishi", "Fuunji", "Bare"])
    expect(document.body.textContent).toContain("Kyoto, where you are on Day 2")
    expect(document.body.textContent).toContain("Mo says go early")
  })

  it("adds the one Enter picks at the time clicked, opens it, and gives the keyboard to the next free time", async () => {
    const now = openPanel([HOTEL, TEMPLE], trip)
    await searchOn(timeRow(2, "9:00 AM"))
    await type(box(), "hoshi")
    expect(names()).toEqual(["Hoshi Ramen"])
    await press(box(), "Enter")
    await settle(40)
    expect(addSavedPlace).toHaveBeenCalledWith("trip-1", "Hoshi Ramen", { day: 2, startTime: "09:00", nights: null, mustDo: false, city: { name: "Kyoto", country: "JP" } })
    expect(now.opened).toEqual(["copy"])
    expect(choices()).toBeUndefined()
    expect(document.activeElement).toBe(timeRow(2, "9:30 AM"))
  })

  it("finds one in another city once typed, and takes words with no match to the form", async () => {
    openPanel([HOTEL, TEMPLE], trip)
    await searchOn(timeRow(2, "9:00 AM"))
    await type(box(), "tako")
    expect(names()).toEqual(["Takoyaki"])
    await type(box(), "Yudofu Sagano")
    expect(document.body.textContent).toContain('No places match "Yudofu Sagano".')
    await click("Add it as a new one", choices())
    expect(newField("name")!.value).toBe("Yudofu Sagano")
  })

  it("asks a hotel's nights, and says when a night is taken", async () => {
    openPanel([HOTEL, TEMPLE], trip)
    await searchOn(timeRow(1, "9:00 AM"))
    await type(box(), "nishi")
    await press(box(), "Enter")
    await settle()
    expect(choices()!.textContent).toContain("Day 1 already has Hotel Shibuya")
    await act(async () => choices()!.querySelector("form")!.requestSubmit())
    await settle(40)
    expect(vi.mocked(addSavedPlace).mock.calls[0]).toMatchObject(["trip-1", "Hotel Nishi", { day: 1, nights: 1 }])
  })

  it("ends in the reason when it is refused, and stays", async () => {
    vi.mocked(addSavedPlace).mockRejectedValueOnce(new Error("Hoshi Ramen is already on Day 2."))
    openPanel([HOTEL, TEMPLE], trip)
    await searchOn(timeRow(2, "9:00 AM"))
    await press(box(), "Enter")
    await settle()
    expect(showErrorToast).toHaveBeenCalled()
    expect(choices()).toBeDefined()
  })
})

describe("New activity on a free time (parts 6 to 8)", () => {
  it("offers his places under the name from two letters, and a pick adds that one", async () => {
    openPanel([HOTEL, TEMPLE], trip)
    await addNewOn(timeRow(2, "9:00 AM"))
    await type(newField("name")!, "h")
    expect(document.body.querySelector('[aria-label="In your Places"]')).toBeNull()
    await type(newField("name")!, "ho")
    const offered = () => [...document.body.querySelectorAll<HTMLElement>('[aria-label="In your Places"] [data-place]')]
    expect(offered().map((row) => row.textContent)).toEqual(["Hoshi RamenKyoto", "Hotel NishiKyoto"])
    await press(newField("name")!, "ArrowDown")
    expect(document.activeElement).toBe(offered()[0])
    await act(async () => offered()[0].click())
    await settle(40)
    expect(addSavedPlace).toHaveBeenCalledWith("trip-1", "Hoshi Ramen", expect.objectContaining({ day: 2, startTime: "09:00" }))
    expect(makeActivity).not.toHaveBeenCalled()
  })

  it("keeps it in Places too when ticked, with the day's city, and stays when only that fails", async () => {
    vi.mocked(saveAsPlace).mockRejectedValueOnce(new Error("no"))
    openPanel([HOTEL, TEMPLE], trip)
    await addNewOn(timeRow(2, "9:00 AM"))
    await type(newField("name")!, "Tofu shop")
    const [, save] = choices()!.querySelectorAll<HTMLElement>('[role="checkbox"]')
    expect(save.getAttribute("aria-checked")).toBe("false")
    await act(async () => save.click())
    await sendNew()
    expect(makeActivity).toHaveBeenCalled()
    expect(saveAsPlace).toHaveBeenCalledWith("new", { name: "Kyoto", country: "JP" })
    expect(showErrorToast).toHaveBeenCalledTimes(1)
    expect(choices()).toBeUndefined()
  })
})

describe("New activity's form (parts 6 and 10)", () => {
  it("fills from one of his places, and makes a copy of it with what was changed", async () => {
    const refresh = vi.fn(async () => {})
    const refreshTrip = vi.fn(async () => {})
    openPanel([HOTEL, TEMPLE], { ...trip, value: { ...trip.value, refresh, refreshTrip } })
    await click("Add to Day 2")
    await click("New activity")
    await type(formField("title"), "blue")
    await act(async () => document.body.querySelector<HTMLElement>('[aria-label="In your Places"] [data-place]')!.click())
    expect(formField("title").value).toBe("Blue Bottle")
    expect(document.body.textContent).toContain("From your Places:")
    await type(formField("title"), "Blue Bottle with Mo")
    await click("Create activity")
    expect(addSavedPlace).toHaveBeenCalledWith("trip-1", "Blue Bottle", expect.objectContaining({ day: 2, title: "Blue Bottle with Mo", typeId: "type-cafe" }))
    expect(makeActivity).not.toHaveBeenCalled()
    // Added to a day, a saved place with no city gets the day's, so his places are read again and not the trip alone.
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(refreshTrip).not.toHaveBeenCalled()
  })
})

describe("Search your Places from a day's + (part 11)", () => {
  it("is second there and in Ideas, and gives a cafe the day's next free time", async () => {
    openPanel([HOTEL, TEMPLE], trip)
    await click("Add to Ideas")
    const items = () => [...document.body.querySelectorAll('[data-slot="popover-content"] button')].map((each) => each.textContent)
    expect(items().slice(0, 2)).toEqual(["New activity", "Your Places"])
    await press(document.activeElement!, "Escape")
    await settle()
    await click("Add to Day 2")
    await click("Your Places")
    await type(box(), "blue")
    await press(box(), "Enter")
    await settle(40)
    expect(vi.mocked(addSavedPlace).mock.calls[0]).toMatchObject(["trip-1", "Blue Bottle", { day: 2, startTime: "08:00" }])
    expect(column(2)).toBeTruthy()
  })
})

describe("Add to a trip (parts 8, 9, 10 and 30)", () => {
  const row = (name: string, startDate: string, cities: string[] = []) =>
    ({ id: name, name, days: 4, startDate, timeZone: null, status: "planning", archived: false, deletedAt: null, cities: cities.map((city) => ({ name: city, country: "JP" })) }) as unknown as TripListRow
  const TRIPS = [row("Rome", "2099-01-01"), row("Japan", "2099-03-01", ["Tokyo", "Kyoto"]), row("Later", "2099-05-01", ["Kyoto"])]
  const going = (id: string, typeId: string, city: string | null, from: GoingPlace["from"] = "saved"): GoingPlace => ({ id, from, typeId, city: city ? { name: city, country: "JP" } : null })
  const loads = (activities: object[] = []) =>
    vi.mocked(loadTrip).mockImplementation((async (id: string) => ({ trip: { id, name: id, days: 4, startDate: null, timeZone: null, destination: "Kyoto", destinationCountry: "JP" }, activities, types, repeats: [] })) as never)
  const open = async (places: GoingPlace[]) => {
    openPanel([], {}, places.length > 1 ? <AddManyToTrip trips={TRIPS} places={places} onDone={() => {}} /> : <RecordFooter kind="travel-place" defaults={["add"]} actions={[addToTripAction(TRIPS, places[0])]} label="More for this place" />)
    if (places.length === 1) await click("Add to a trip")
    await settle()
  }

  it("starts on the soonest trip to its city, and says which go there", async () => {
    loads()
    await open([going("ramen", "type-food", "Kyoto")])
    expect(field("add-to-trip-trip").textContent).toBe("Japan")
    await act(async () => void field("add-to-trip-trip").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    const options = [...document.body.querySelectorAll('[role="option"]')].map((each) => each.textContent)
    expect(options.map((words) => words!.includes("Goes to Kyoto"))).toEqual([true, true, false])
  })

  it("starts as it does today for a place with no city", async () => {
    loads()
    window.localStorage.setItem("travel-add-to-trip", "Later")
    await open([going("bare", "type-food", null)])
    expect(["Rome", "Later"]).toContain(field("add-to-trip-trip").textContent)
  })

  it("puts a restaurant at lunch, then dinner when lunch is taken, with its must do", async () => {
    loads([card("Walk", 2, { startTime: "12:00", durationMinutes: 60 })])
    await open([going("ramen", "type-food", "Kyoto", "trip")])
    await choose("add-to-trip-day", "Day 1")
    expect(field("add-to-trip-time").value).toBe("12:00 PM")
    await choose("add-to-trip-day", "Day 2")
    expect(field("add-to-trip-time").value).toBe("6:00 PM")
    await act(async () => document.body.querySelector<HTMLElement>('[role="checkbox"]')!.click())
    await sendForm()
    expect(addGoAgain).toHaveBeenCalledWith("Japan", "ramen", expect.objectContaining({ day: 2, startTime: "18:00", mustDo: true }))
  })

  it("asks a hotel for nights in place of a time", async () => {
    loads()
    await open([going("nishi", "type-hotel", "Kyoto")])
    await choose("add-to-trip-day", "Day 2")
    expect(field("add-to-trip-time")).toBeNull()
    await choose("add-to-trip-nights", "2 nights")
    await sendForm()
    expect(addSavedPlace).toHaveBeenCalledWith("Japan", "nishi", expect.objectContaining({ day: 2, startTime: null, nights: 2 }))
  })

  it("uses the city most of several share, and gives each a time of its own", async () => {
    loads()
    await open([going("a", "type-food", "Kyoto"), going("b", "type-food", "Kyoto"), going("c", "type-hotel", "Nara")])
    expect(field("add-many-to-trip-trip").textContent).toBe("Japan")
    await choose("add-many-to-trip-day", "Day 1")
    expect(field("add-many-to-trip-time").value).toBe("")
    await sendForm()
    expect(vi.mocked(addManyPlaces).mock.calls[0][1].map(({ startTime, nights }) => [startTime, nights])).toEqual([["12:00", null], ["18:00", null], [null, 1]])
    expect(document.body.querySelector('button[type="submit"]')).not.toBeNull()
  })
})
