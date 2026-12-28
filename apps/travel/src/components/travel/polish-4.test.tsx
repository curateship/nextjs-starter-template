// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { BoardActions } from "@/components/travel/board-actions"
import ActivityTypesSettings from "@/components/travel/activity-types-settings"
import { BinDialog } from "@/components/travel/bin-dialog"
import { CalendarLinkDialog } from "@/components/travel/calendar-link-dialog"
import { DayBoard } from "@/components/travel/day-board"
import { DraftPlanDialog } from "@/components/travel/draft-plan-dialog"
import GoogleUseSettings from "@/components/travel/google-use-settings"
import { PasteBookingDialog } from "@/components/travel/paste-booking-dialog"
import { SavedPlacesDialog } from "@/components/travel/saved-places-dialog"
import { TripListView } from "@/components/travel/trip-list-view"
import { TagsField } from "@/components/travel/trip-menu"
import { OpenTripNote } from "@/components/travel/trip-notes-panel"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { closedNewActivity, plainLayout } from "@/components/travel/board-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import { readBooking } from "@/lib/api/travel/booking-email"
import { getCalendarLink } from "@/lib/api/travel/calendar"
import { addTripDays, removeTripDays } from "@/lib/api/travel/days"
import { getGoogleUse } from "@/lib/api/travel/google-use"
import { loadGoAgain, loadSavedPlaces } from "@/lib/api/travel/saved-places"
import { loadBin, restoreWholeBin } from "@/lib/api/travel/trip-admin"
import { draftPlan } from "@/lib/api/travel/trip-draft"
import { copyNote, pinNote, removeNote } from "@/lib/api/travel/trip-notes"
import type { Activity, TripNote, TripPage } from "@/lib/api/travel/trips"
import { addActivityType, getActivityTypes } from "@/lib/api/travel/types"
import { DEFAULT_TYPES, MAX_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { addDays, dayLabel, todayIn } from "@/lib/travel/dates"
import { getTravelErrorMessage, TRAVEL_ERRORS } from "@/lib/travel/errors"
import { googleCountStartsAt } from "@/lib/travel/google-day"
import { currencyLabel } from "@/lib/travel/rules"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { binTimeLeft } from "@/lib/travel/trip-bin"

/** Travel polish 4 (Tyler's picks of 22 Dec 2026): the parts that change what a screen does. */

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
vi.mock("@/lib/api/travel/booking-email", () => ({ readBooking: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(), replaceCalendarLink: vi.fn() }))
vi.mock("@/lib/api/travel/google-use", () => ({ getGoogleUse: vi.fn() }))
vi.mock("@/lib/api/travel/saved-places", () => ({
  addGoAgain: vi.fn(async () => ({ id: "copy" })),
  addSavedPlace: vi.fn(async () => ({ id: "copy" })),
  changeSavedPlaceList: vi.fn(async () => undefined),
  loadGoAgain: vi.fn(async () => []),
  loadSavedPlaces: vi.fn(async () => []),
  saveAsPlace: vi.fn(async () => ({ id: "saved" })),
}))
vi.mock("@/lib/api/travel/services", () => ({
  fillPlacePhoto: vi.fn(),
  findPlaces: vi.fn(async () => []),
  loadTravelServices: vi.fn(async () => ({ google: false, unsplash: false, mapsKey: null })),
}))
vi.mock("@/lib/api/travel/types", () => ({
  addActivityType: vi.fn(),
  countActivityTypeUse: vi.fn(async () => ({ activities: 0, places: 0 })),
  getActivityTypes: vi.fn(async () => []),
  orderActivityTypes: vi.fn(async () => undefined),
  removeActivityType: vi.fn(async () => undefined),
  saveActivityType: vi.fn(async () => undefined),
}))
// The editor is the shell's; a note's foot is what these tests look at.
vi.mock("@/components/travel/saving-document", () => ({ SavingDocument: () => null }))
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => () => {},
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let phone = false
const scrollTo = vi.fn()

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  phone = false
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: phone && query.includes("639px"),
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

describe("a day's ⋮ never greys a row, and says why instead (part 1)", () => {
  async function pick(page: TripPage, day: number, row: string) {
    draw(page, board(page.activities))
    await click(`More for Day ${day}`)
    expect(button(row)!.matches(":disabled")).toBe(false)
    await click(row)
    await settle()
  }

  it("Add a day after, on a trip at its 365 days", async () => {
    await pick(tripPage([], { days: 365 }), 1, "Add a day after")
    expect(said()).toBe(TRAVEL_ERRORS.tooManyDays)
    expect(addTripDays).not.toHaveBeenCalled()
  })

  it("Mark the day done, on a day with nothing on it", async () => {
    const markDayDone = vi.fn()
    const page = tripPage([card("Tea")])
    draw(page, board(page.activities, { markDayDone } as Partial<BoardActions>))
    await click("More for Day 2")
    await click("Mark the day done")
    expect(said()).toBe("Day 2 has no activities to mark done.")
    expect(markDayDone).not.toHaveBeenCalled()
  })

  it("Best order, on a day with one activity", async () => {
    await pick(tripPage([card("Tea")]), 1, "Best order")
    expect(said()).toBe("Best order needs two activities on the day.")
  })

  it("Copy day to, on a day with nothing on it", async () => {
    await pick(tripPage([card("Tea")]), 2, "Copy day to")
    expect(said()).toBe("Day 2 has no activities to copy.")
    expect(button("Day 1")).toBeUndefined()
  })

  it("Copy day to, on a trip of one day", async () => {
    await pick(tripPage([card("Tea")], { days: 1 }), 1, "Copy day to")
    expect(said()).toBe("The trip has no other day to copy to.")
  })

  it("Remove this day, on a trip of one day", async () => {
    await pick(tripPage([card("Tea")], { days: 1 }), 1, "Remove this day")
    expect(said()).toBe(TRAVEL_ERRORS.lastDay)
    expect(removeTripDays).not.toHaveBeenCalled()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it("still opens Copy day to where it can run, with today marked", async () => {
    await pick(tripPage([card("Tea")]), 1, "Copy day to")
    expect(toast.error).not.toHaveBeenCalled()
    expect([...document.body.querySelectorAll("label")].map((each) => each.textContent)).toContain("Day 2")
  })
})

describe("the Board opens on the open activity's day (part 11)", () => {
  const column = (day: number) => host.querySelector(`[data-day-column="day-${day}"]`)
  const temple = card("Temple", { day: 12 })
  const far = card("Far", { day: 18 })
  const long = () => tripPage([temple, far, card("Tea")], { days: 20 })

  it("lists Day 12 of a 20-day trip and scrolls the board to it, with the card ringed", () => {
    draw(long(), board([temple, far]), { openActivityId: "Temple", landOn: { activityId: "Temple" } })
    expect(column(12)).not.toBeNull()
    expect(column(12)!.textContent).toContain("Temple")
    expect(column(15)).toBeNull()
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it("lists the first seven days and scrolls nowhere when nothing is open", () => {
    draw(long(), board([temple, far]))
    expect(column(7)).not.toBeNull()
    expect(column(12)).toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("never moves for a card clicked afterwards", () => {
    draw(long(), board([temple, far]), { openActivityId: "Temple", landOn: { activityId: "Temple" } })
    draw(long(), board([temple, far]), { openActivityId: "Far", landOn: { activityId: "Far" } })
    expect(column(18)).toBeNull()
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })

  it("shows that day on a phone", () => {
    phone = true
    draw(long(), board([temple, far]), { openActivityId: "Temple", landOn: { activityId: "Temple" } })
    expect(column(12)).not.toBeNull()
    expect(column(1)).toBeNull()
  })

  it("opens on Ideas for an idea, where the board starts", () => {
    const idea = card("Someday", { day: null })
    draw(tripPage([idea, temple], { days: 20 }), board([idea, temple]), { openActivityId: "Someday", landOn: { activityId: "Someday" } })
    expect(host.querySelector('[data-day-column="ideas"]')).not.toBeNull()
    expect(column(12)).toBeNull()
  })

  it("opens on today for an idea while Ideas is hidden", () => {
    const idea = card("Someday", { day: null })
    // Today is the trip's Day 9.
    const page = tripPage([idea, temple], { days: 20, startDate: addDays(todayIn(null), -8) })
    draw(page, board([temple], {}, { ...layout, ideasHidden: true }), { openActivityId: "Someday", landOn: { activityId: "Someday" } })
    expect(host.querySelector('[data-day-column="ideas"]')).toBeNull()
    expect(column(9)).not.toBeNull()
    expect(scrollTo).toHaveBeenCalledTimes(1)
  })
})

describe("lists of days mark today (part 5)", () => {
  it("adds Today to the trip's day that is today, and to no other", () => {
    expect(dayLabel(3, "2099-01-17", 3)).toBe("Day 3 · Mon 19 Jan · Today")
    expect(dayLabel(2, "2099-01-17", 3)).toBe("Day 2 · Sun 18 Jan")
    expect(dayLabel(3, null, null)).toBe("Day 3")
  })
})

describe("the Must do flag off the Board (part 21)", () => {
  it("follows the name on the List", () => {
    const cards = [card("Fushimi Inari", { mustDo: true }), card("Tea")]
    draw(
      tripPage(cards),
      <TripListView sort="order" direction="asc" onSort={() => {}} jump={null}
        activities={cards}
        newActivity={closedNewActivity}
        actions={{} as BoardActions}
        selecting={false}
        selected={new Set()}
        onToggleSelected={() => {}}
        onSelectMany={() => {}}
      />
    )
    expect(host.querySelectorAll('[aria-label="Must do"]')).toHaveLength(1)
  })
})

describe("Draft a plan's Select all and a tick per day (part 6)", () => {
  const item = (day: number, title: string) => ({ day, title, typeId: null, startTime: null, durationMinutes: null })
  const box = (words: string) =>
    [...document.body.querySelectorAll("label")].find((each) => each.textContent?.trim() === words)!.querySelector<HTMLElement>('[role="checkbox"]')!
  const rows = () =>
    [...document.body.querySelectorAll<HTMLElement>('[role="checkbox"][aria-label^="Add "]')].map((each) => each.getAttribute("aria-checked"))

  /** Draft a plan lists its days first (Travel features 9, part 155); this is its button to ask. */
  const askForPlan = () =>
    act(async () => [...document.body.querySelectorAll("button")].find((each) => /^Draft (\d+|1) days?$/.test(each.textContent ?? ""))?.click())

  it("ticks a day's rows only, shows a mix as half ticked, and Select all takes every row", async () => {
    vi.mocked(draftPlan).mockResolvedValue({ items: [item(1, "A"), item(1, "B"), item(2, "C")], days: [1, 2] })
    draw(tripPage([]), <DraftPlanDialog open tripId="trip-1" startDate={null} today={null} types={types} onClose={() => {}} onMade={async () => {}} />)
    await askForPlan()
    await settle()
    expect(rows()).toEqual(["true", "true", "true"])
    expect(box("Select all").getAttribute("aria-checked")).toBe("true")

    await act(async () => box("Day 1").click())
    expect(rows()).toEqual(["false", "false", "true"])
    expect(box("Day 1").getAttribute("aria-checked")).toBe("false")
    expect(box("Day 2").getAttribute("aria-checked")).toBe("true")
    expect(box("Select all").getAttribute("aria-checked")).toBe("mixed")
    expect(text()).toContain("Create 1 activity")

    await act(async () => box("Select all").click())
    expect(rows()).toEqual(["true", "true", "true"])
    await act(async () => box("Select all").click())
    expect(rows()).toEqual(["false", "false", "false"])
  })

  it("leaves Select all out of a plan for one day, where the day's own tick is the same thing", async () => {
    vi.mocked(draftPlan).mockResolvedValue({ items: [item(1, "A"), item(1, "B")], days: [1] })
    draw(tripPage([]), <DraftPlanDialog open tripId="trip-1" startDate={null} today={null} types={types} onClose={() => {}} onMade={async () => {}} />)
    await askForPlan()
    await settle()
    expect(text()).not.toContain("Select all")
    await act(async () => box("Day 1").click())
    expect(rows()).toEqual(["false", "false"])
  })
})

describe("Paste a booking (parts 9 and 22)", () => {
  const booking = (patch: object) => ({
    title: "Dinner at Okutan",
    typeId: "type-food",
    day: 1,
    date: null,
    startTime: "19:00",
    nights: null,
    placeName: "",
    address: "",
    costCents: null,
    otherCost: null,
    ...patch,
  })
  const emailBox = () => document.body.querySelector<HTMLTextAreaElement>("#paste-booking-email")
  async function read(answer: object) {
    vi.mocked(readBooking).mockResolvedValueOnce(answer as never)
    draw(
      tripPage([]),
      <PasteBookingDialog open onClose={() => {}} tripId="trip-1" days={3} startDate={null} today={null} types={types} currency="JPY" onCreated={() => {}} />
    )
    typeInto(emailBox()!, "Your table is booked")
    await click("Read email")
    await settle()
  }

  it("asks for Nights on a stay only", async () => {
    await read(booking({}))
    expect(document.body.querySelector("#paste-booking-nights")).toBeNull()
    act(() => root.render(null))
    await read(booking({ title: "Hotel Granvia", typeId: "type-hotel", nights: 2 }))
    expect(document.body.querySelector<HTMLInputElement>("#paste-booking-nights")?.value).toBe("2")
  })

  it("goes back to the email with the pasted text still in it, and reads again", async () => {
    await read(booking({}))
    expect(emailBox()).toBeNull()
    await click("Back to the email")
    expect(emailBox()!.value).toBe("Your table is booked")
    expect(button("Back to the email")).toBeUndefined()
    vi.mocked(readBooking).mockResolvedValueOnce(booking({ title: "Lunch at Honke" }) as never)
    await click("Read email")
    await settle()
    expect(document.body.querySelector<HTMLInputElement>("#paste-booking-title")!.value).toBe("Lunch at Honke")
  })
})

describe("an open note's Pin, Duplicate and Delete (part 13)", () => {
  const note = (patch: Partial<TripNote> = {}) =>
    ({ id: "n1", body: "", pinned: false, createdAt: "2099-01-01T00:00:00.000Z", updatedAt: "2099-01-01T00:00:00.000Z", ...patch }) as TripNote
  const open = (shown: TripNote, onBack: () => void, patch: Partial<TripContextValue> = {}) =>
    draw(tripPage([], {}, { notes: [shown] }), <OpenTripNote note={shown} fresh={false} hasList onBack={onBack} />, patch)

  it("pins and stays, opens the copy, and deletes then goes back", async () => {
    const onBack = vi.fn()
    const openTripNote = vi.fn()
    open(note(), onBack, { openTripNote })
    await click("Pin")
    expect(pinNote).toHaveBeenCalledWith("n1", true)
    expect(onBack).not.toHaveBeenCalled()
    await click("Duplicate")
    expect(copyNote).toHaveBeenCalledWith("n1")
    expect(openTripNote).toHaveBeenCalledWith("copy")
    await click("Delete")
    expect(removeNote).toHaveBeenCalledWith("n1")
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it("reads Unpin on a pinned note, and a refused Delete says why and stays", async () => {
    const onBack = vi.fn()
    vi.mocked(removeNote).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.tripNotFound))
    open(note({ pinned: true }), onBack)
    expect(button("Unpin")).toBeDefined()
    await click("Delete")
    expect(said()).toBe(TRAVEL_ERRORS.tripNotFound)
    expect(onBack).not.toHaveBeenCalled()
  })

  it("is hidden with no signal", () => {
    open(note(), () => {}, { readOnly: true })
    expect(button("Pin")).toBeUndefined()
    expect(button("Delete")).toBeUndefined()
  })
})

describe("Add to calendar on a trip with no dates (part 14)", () => {
  it("offers the start date right there, and asks for no link yet", async () => {
    draw(tripPage([], { startDate: null }), <CalendarLinkDialog open onClose={() => {}} />)
    await settle()
    expect(button("Add a start date")).toBeDefined()
    expect(text()).not.toContain("left panel")
    expect(getCalendarLink).not.toHaveBeenCalled()
  })
})

describe("Activity types say why (part 15)", () => {
  const full = Array.from({ length: MAX_TYPES }, (_, index) => ({
    id: `t${index}`,
    name: index === 0 ? "Other" : `Type ${index}`,
    icon: "star",
    color: "pink",
    builtin: index === 0 ? "other" : null,
    position: index,
  }))

  it("keeps Add type clickable at 30, and the click says why and adds nothing", async () => {
    vi.mocked(getActivityTypes).mockResolvedValue(full as never)
    act(() => root.render(<TooltipProvider><ActivityTypesSettings /></TooltipProvider>))
    await settle()
    expect(button("Add type")!.disabled).toBe(false)
    await click("Add type")
    expect(said()).toBe(TRAVEL_ERRORS.tooManyTypes)
    expect(addActivityType).not.toHaveBeenCalled()
  })

  it("lets a keyboard reach the reason on Other's bin", async () => {
    vi.mocked(getActivityTypes).mockResolvedValue(full.slice(0, 2) as never)
    act(() => root.render(<TooltipProvider><ActivityTypesSettings /></TooltipProvider>))
    await settle()
    const bin = button("Other can't be removed")!
    expect(bin.disabled).toBe(true)
    expect(bin.parentElement!.getAttribute("tabindex")).toBe("0")
    expect(button("Remove Type 1")!.parentElement!.getAttribute("tabindex")).toBeNull()
  })
})

describe("Tags offers the tags already in use (part 16)", () => {
  it("lists the ones this trip lacks, adds a clicked one after what is in the box, and shows none to someone with none", async () => {
    const onSave = vi.fn(async () => true)
    act(() => root.render(<TagsField tags={["Beach"]} inUse={["Beach", "Family", "Food"]} onSave={onSave} />))
    expect(button("Beach")).toBeUndefined()
    await click("Family")
    expect(onSave).toHaveBeenCalledWith(["Beach", "Family"])
    act(() => root.render(<TagsField tags={[]} inUse={[]} onSave={onSave} />))
    expect(text()).not.toContain("On your other trips")
  })

  it("keeps a tag being typed when one is clicked", async () => {
    const onSave = vi.fn(async () => true)
    act(() => root.render(<TagsField tags={[]} inUse={["Family"]} onSave={onSave} />))
    typeInto(document.body.querySelector<HTMLInputElement>("#trip-tags")!, "Beach")
    await click("Family")
    expect(onSave).toHaveBeenLastCalledWith(["Beach", "Family"])
  })
})

describe("the Saved places window's search (part 17)", () => {
  const place = (id: string, title: string, address: string | null = null) => ({ id, title, place: address ? { address } : null, photoUrl: null })

  it("narrows both lists by name or address, says when nothing matches, and starts empty each opening", async () => {
    vi.mocked(loadSavedPlaces).mockResolvedValue([place("p1", "Fuunji", "Shibuya, Tokyo"), place("p2", "Okutan"), place("p3", "Ichiran Ramen")] as never)
    vi.mocked(loadGoAgain).mockResolvedValue([{ ...place("g1", "Menya Ramen"), tripId: "t", tripName: "Tokyo", day: 2 }] as never)
    const window = (open: boolean) => <SavedPlacesDialog open={open} tripId="trip-1" onClose={() => {}} />
    const search = () => document.body.querySelector<HTMLInputElement>("#saved-places-search")!
    draw(tripPage([]), window(true))
    await settle()
    typeInto(search(), "ramen")
    expect(text()).toContain("Ichiran Ramen")
    expect(text()).not.toContain("Okutan")
    typeInto(search(), "shibuya")
    expect(text()).toContain("Fuunji")
    expect(text()).not.toContain("Ichiran")
    typeInto(search(), "zzz")
    expect(text()).toContain("No places match that search.")
    await click("Clear filters")
    expect(text()).toContain("Okutan")

    typeInto(search(), "ramen")
    draw(tripPage([]), window(false))
    draw(tripPage([]), window(true))
    await settle()
    expect(search().value).toBe("")
  })
})

describe("a long list opens on its ticked row (part 23)", () => {
  it("moves the list's own scroll box to put the row in its middle, and nothing else", () => {
    const list = document.createElement("div")
    list.dataset.slot = "list"
    const row = document.createElement("button")
    list.append(row)
    document.body.append(list)
    Object.defineProperty(list, "clientHeight", { value: 200 })
    Object.defineProperty(row, "offsetHeight", { value: 30 })
    list.getBoundingClientRect = () => ({ top: 100 }) as DOMRect
    row.getBoundingClientRect = () => ({ top: 700 }) as DOMRect
    tickedRowRef('[data-slot="list"]')(row)
    expect(list.scrollTop).toBe(600 - (200 - 30) / 2)
    expect(document.documentElement.scrollTop).toBe(0)
    // A row outside such a list, or no row at all, moves nothing.
    tickedRowRef('[data-slot="other"]')(row)
    tickedRowRef('[data-slot="list"]')(null)
    expect(list.scrollTop).toBe(600 - (200 - 30) / 2)
  })
})

describe("the trip's Bin (parts 26 and 27)", () => {
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000 - 60_000).toISOString()
  const binned = (title: string, days: number) => ({ ...card(title), deletedAt: daysAgo(days) })

  it("says how long a row has in its last 7 days only", () => {
    const now = Date.parse("2099-03-31T12:00:00.000Z")
    const ago = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000).toISOString()
    expect(binTimeLeft(ago(5), now)).toBeNull()
    expect(binTimeLeft(ago(22), now)).toBeNull()
    expect(binTimeLeft(ago(23), now)).toBe("7 days left")
    expect(binTimeLeft(ago(27), now)).toBe("3 days left")
    expect(binTimeLeft(ago(29), now)).toBe("1 day left")
    expect(binTimeLeft(ago(30), now)).toBe("Goes today")
  })

  it("starts an old row's line with the time left", async () => {
    vi.mocked(loadBin).mockResolvedValue({ activities: [binned("Tea", 27), binned("Sake", 5)], notes: [], repeats: [] } as never)
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />)
    await settle()
    expect(text()).toContain("3 days left · Day 1 · deleted 27 days ago")
    expect(text()).not.toContain("25 days left")
  })

  it("puts all back in one request, opens none of them, and empties the list", async () => {
    const openActivity = vi.fn()
    vi.mocked(loadBin).mockResolvedValue({ activities: [binned("Tea", 1), binned("Sake", 2)], notes: [], repeats: [] } as never)
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />, { openActivity })
    await settle()
    await click("Put all back")
    expect(restoreWholeBin).toHaveBeenCalledWith("trip-1")
    expect(openActivity).not.toHaveBeenCalled()
    expect(text()).toContain("The bin is empty.")
    expect(button("Put all back")).toBeUndefined()
  })

  it("leaves the Bin as it was, with the reason, when it is refused, and has no such button for one row", async () => {
    vi.mocked(loadBin).mockResolvedValue({ activities: [binned("Tea", 1), binned("Sake", 2)], notes: [], repeats: [] } as never)
    vi.mocked(restoreWholeBin).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.tooManyActivities))
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />)
    await settle()
    await click("Put all back")
    expect(said()).toBe(TRAVEL_ERRORS.tooManyActivities)
    expect(text()).toContain("Tea")
    expect(text()).toContain("Sake")

    act(() => root.render(null))
    vi.mocked(loadBin).mockResolvedValue({ activities: [binned("Tea", 1)], notes: [], repeats: [] } as never)
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />)
    await settle()
    expect(button("Put back")).toBeDefined()
    expect(button("Put all back")).toBeUndefined()
  })
})

describe("New trip (part 18)", () => {
  it("names each currency in the list", () => {
    expect(currencyLabel("ISK")).toMatch(/^ISK · Icelandic Kr[oó]na$/i)
    expect(currencyLabel("JPY")).toBe("JPY · Japanese Yen")
    expect(currencyLabel("not a code")).toBe("not a code")
  })
})

describe("Google use says when the count starts over (part 30)", () => {
  const january = new Date("2099-01-15T15:00:00.000Z")

  it("gives the time on this computer's own clock", () => {
    vi.stubEnv("TZ", "America/Toronto")
    expect(googleCountStartsAt(january)).toBe("7:00 PM")
    vi.stubEnv("TZ", "Europe/London")
    expect(googleCountStartsAt(january)).toBe("12:00 AM")
    vi.stubEnv("TZ", "Asia/Kolkata")
    expect(googleCountStartsAt(january)).toBe("5:30 AM")
  })

  it("puts the time in the refusal at 100 lookups, and in the card", async () => {
    vi.stubEnv("TZ", "America/Toronto")
    expect(getTravelErrorMessage(new Error(TRAVEL_ERRORS.googleLimit))).toMatch(
      /^You've used today's 100 Google lookups\. They start again at \d{1,2}:00 PM\.$/
    )
    vi.mocked(getGoogleUse).mockResolvedValue({ googleOn: true, today: 7, month: 42, top: [] } as never)
    act(() => root.render(<GoogleUseSettings />))
    await settle()
    expect(text()).toMatch(/Each person gets 100 Google lookups a day\. The count starts again at \d{1,2}:00 PM\. Picking a place/)
    expect(text()).not.toContain("UTC")
  })
})
