// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { NodeViewProps } from "@tiptap/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { BoardActions } from "@/components/travel/board-actions"
import { ActivityCardContent } from "@/components/travel/activity-card"
import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import { ActivityPlaceFields } from "@/components/travel/activity-place-fields"
import { ActivityRatingFields } from "@/components/travel/activity-rating-fields"
import ActivityTypesSettings from "@/components/travel/activity-types-settings"
import { DayBoard } from "@/components/travel/day-board"
import { useNewActivity } from "@/components/travel/new-activity"
import { ImageBlockView } from "@/components/travel/note-block-views"
import { PlacesSection } from "@/components/travel/places-section"
import { SavedPlacesDialog } from "@/components/travel/saved-places-dialog"
import { SchedulePanel } from "@/components/travel/schedule-panel"
import { StartTimeField } from "@/components/travel/start-time-field"
import { SuggestIdeasDialog } from "@/components/travel/suggest-ideas-dialog"
import { ZoneChoices } from "@/components/travel/time-zone-select"
import { TripCalendarView } from "@/components/travel/trip-calendar-view"
import { TripListView } from "@/components/travel/trip-list-view"
import { TripMenu } from "@/components/travel/trip-menu"
import { TripNotesList } from "@/components/travel/trip-notes-list"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripsTableSection } from "@/components/travel/trips-table-section"
import { TripsYearView } from "@/components/travel/trips-year-view"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { SideTogglesProvider } from "@/components/shared/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"
import { saveActivityPhotos } from "@/lib/api/travel/activity-photos"
import { removeTripDay } from "@/lib/api/travel/days"
import { addSavedPlace, loadSavedPlaces, saveAsPlace } from "@/lib/api/travel/saved-places"
import { createIdeas, suggestIdeas } from "@/lib/api/travel/trip-draft"
import { saveActivity, saveDayInfo, type Activity, type TripListRow, type TripNote, type TripPage } from "@/lib/api/travel/trips"
import { loadTripPlaces } from "@/lib/api/travel/trips-dashboard"
import { addActivityType, saveActivityType } from "@/lib/api/travel/types"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import type { TripSearch } from "@/lib/travel/trip-search"
import type { TripsSearch } from "@/lib/travel/trips-search"

/** Travel polish 3 (Tyler's picks of 18 Dec 2026): the parts that change what a screen does. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDay: vi.fn(async () => undefined),
  moveTripDay: vi.fn(async () => undefined),
  removeTripDay: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveDayInfo: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({ copyNote: vi.fn(), newTripNote: vi.fn(), pinNote: vi.fn(), removeNote: vi.fn(), saveNote: vi.fn() }))
vi.mock("@/lib/api/travel/activity-photos", () => ({ saveActivityPhotos: vi.fn(async () => undefined) }))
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
vi.mock("@/lib/api/travel/trip-draft", () => ({ createIdeas: vi.fn(async () => ({ made: 1 })), suggestIdeas: vi.fn() }))
vi.mock("@/lib/api/travel/trips-dashboard", () => ({ loadTripPlaces: vi.fn(async () => []) }))
vi.mock("@/lib/api/travel/types", () => ({
  addActivityType: vi.fn(),
  countActivityTypeUse: vi.fn(async () => 0),
  getActivityTypes: vi.fn(async () => [{ id: "food", name: "Food", icon: "utensils", color: "orange", builtin: "food", position: 0 }]),
  orderActivityTypes: vi.fn(async () => undefined),
  removeActivityType: vi.fn(async () => undefined),
  saveActivityType: vi.fn(async () => undefined),
}))
// The shell's reads a cookie on the server, where a test counts as running.
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => wide }))
vi.mock("@/components/travel/use-is-admin", () => ({ useIsAdmin: () => true }))
vi.mock("@/components/travel/use-travel-offline", () => ({ useTravelOffline: () => false }))
vi.mock("@/components/settings/use-reported-save-status", () => ({ useReportedSaveStatus: () => () => {} }))
const navigate = vi.hoisted(() => vi.fn())
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: async () => {} }),
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let phone = false
let wide = true

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  phone = false
  wide = true
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: phone && query.includes("639px"),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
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
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

/** A promise answered by hand, for a save still on its way. */
function waiting<T>() {
  let answer!: (value: T) => void
  let refuse!: (error: Error) => void
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve
    refuse = reject
  })
  return { promise, answer, refuse }
}

function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const kind = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement
  act(() => {
    Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

function press(element: Element, name: string) {
  act(() => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }))
  })
}

/** The button, in the page or in a window over it, whose name or words are `name`. */
function button(name: string, within: ParentNode = document.body) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
}

const menuItem = (name: string) =>
  [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === name)

async function openMenu(trigger: Element) {
  await act(async () => {
    trigger.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
  })
  await settle()
}

function touch(element: Element, kind: "touchstart" | "touchmove" | "touchend") {
  act(() => {
    element.dispatchEvent(
      Object.assign(new Event(kind, { bubbles: true, cancelable: true }), {
        touches: kind === "touchend" ? [] : [{ clientX: 20, clientY: 30 }],
        changedTouches: [{ clientX: 20, clientY: 30 }],
      })
    )
  })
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
    openingHours: null,
    website: null,
    menuUrl: null,
    phone: null,
    notes: "",
    costCents: null,
    done: false,
    rating: null,
    goAgain: false,
    mustDo: false,
    photoUrl: null,
    photoCredit: null,
    updatedAt: "2099-01-01T00:00:00.000Z",
    ...patch,
  }
}

function tripPage(activities: Activity[], patch: Partial<TripPage> = {}, trip: Partial<TripPage["trip"]> = {}) {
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

const layout = { folded: new Set<string>(), toggleFold: () => {}, ideasHidden: false, jump: null, jumpTo: () => {} } as unknown as BoardLayout

const board = (shown: Activity[], actions: Partial<BoardActions> = {}) => (
  <DayBoard
    activities={shown}
    newActivity={(_key, _day, trigger) => trigger}
    actions={actions as BoardActions}
    compact={false}
    selecting={false}
    selected={new Set()}
    onToggleSelected={() => {}}
    layout={layout}
    showGaps
    onFillDay={() => {}}
    onDayAdded={() => {}}
  />
)

const list = (shown: Activity[], actions: Partial<BoardActions> = {}) => (
  <TripListView sort="order" direction="asc" onSort={() => {}} jump={null}
    activities={shown}
    newActivity={() => null}
    actions={actions as BoardActions}
    selecting={false}
    selected={new Set()}
    onToggleSelected={() => {}}
    onSelectMany={() => {}}
  />
)

const column = (day: number) => host.querySelector(`[data-day-column="day-${day}"]`)!

describe("a day counts the cards a filter hides (parts 1 and 8)", () => {
  const three = () => [card("A"), card("B"), card("C")]

  it("asks before removing a day whose cards are all hidden, with how many it really has", async () => {
    draw(tripPage(three()), board([]))
    await act(async () => button("More for Day 1")!.click())
    expect(button("Best order")!.disabled).toBe(false)
    expect(button("Copy day to")!.matches(":disabled")).toBe(false)
    await act(async () => button("Remove this day")!.click())
    await settle()
    expect(removeTripDay).not.toHaveBeenCalled()
    expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain("Day 1 has 3 activities")
  })

  it("removes a day that really is empty without asking", async () => {
    draw(tripPage(three()), board([]))
    await act(async () => button("More for Day 2")!.click())
    await act(async () => button("Remove this day")!.click())
    await settle()
    expect(removeTripDay).toHaveBeenCalledWith("trip-1", 2, "ideas")
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it("says how many are hidden on the Board, and Nothing planned on a day with none", () => {
    const cards = [...three(), card("D", { day: 3 })]
    draw(tripPage(cards), board([cards[3]]))
    expect(column(1).textContent).toContain("3 hidden by the filter")
    expect(column(2).textContent).toContain("Nothing planned")
    expect(column(3).textContent).not.toContain("hidden by the filter")
  })

  it("says the same on the List", () => {
    draw(tripPage(three()), list([]))
    const rows = [...host.querySelectorAll("tbody tr")].map((row) => row.textContent)
    expect(rows[1]).toBe("3 hidden by the filter")
    expect(rows[3]).toBe("Nothing planned")
  })
})

describe("a day's description (part 4)", () => {
  async function write(text: string) {
    draw(tripPage([]), board([]))
    act(() => column(1).querySelector<HTMLButtonElement>('[aria-label^="Day 1\'s description"]')!.click())
    // A box that grows with its words (Travel polish 4, part 4).
    const input = column(1).querySelector("textarea")!
    typeInto(input, text)
    return input
  }

  it("stays open with the words in it when the save is refused", async () => {
    vi.mocked(saveDayInfo).mockRejectedValueOnce(new Error("no"))
    const input = await write("Temples and tea")
    press(input, "Enter")
    await settle()
    expect(column(1).querySelector("textarea")?.value).toBe("Temples and tea")
  })

  it("saves once for Enter and leaving the box together, then closes", async () => {
    const save = waiting<void>()
    vi.mocked(saveDayInfo).mockReturnValueOnce(save.promise as never)
    const input = await write("Temples and tea")
    press(input, "Enter")
    act(() => input.blur())
    expect(saveDayInfo).toHaveBeenCalledTimes(1)
    await act(async () => save.answer())
    expect(column(1).querySelector("textarea")).toBeNull()
  })

  it("is thrown away by Escape", async () => {
    press(await write("Temples and tea"), "Escape")
    await settle()
    expect(column(1).querySelector("textarea")).toBeNull()
    expect(saveDayInfo).not.toHaveBeenCalled()
  })
})

describe("the List's Done tick (part 14)", () => {
  it("changes at once, leaves the others usable, takes one press, and goes back when refused", async () => {
    const save = waiting<boolean>()
    const setField = vi.fn(() => save.promise)
    const cards = [card("Tea"), card("Temple")]
    draw(tripPage(cards), list(cards, { busy: true, setField } as never))
    act(() => button("Mark Tea done")!.click())
    expect(button("Mark Tea not done")?.querySelector(".text-green-600")).not.toBeNull()
    expect(button("Mark Temple done")!.disabled).toBe(false)
    act(() => button("Mark Tea not done")!.click())
    expect(setField).toHaveBeenCalledTimes(1)
    expect(setField).toHaveBeenCalledWith(cards[0], { done: true })
    // A refused save answers false with the card unchanged.
    await act(async () => save.answer(false))
    expect(button("Mark Tea done")).toBeDefined()
  })
})

describe("press and hold on a phone (part 5)", () => {
  const note: TripNote = {
    id: "n1",
    body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ramen list" }] }] }),
    pinned: false,
    createdAt: "2099-01-01T00:00:00.000Z",
    updatedAt: "2099-01-01T00:00:00.000Z",
  }

  it("opens a note's menu, and the tap that ends the hold doesn't open the note", async () => {
    const openTripNote = vi.fn()
    draw(tripPage([], { notes: [note] }), <TripNotesList />, { openTripNote })
    const row = host.querySelector<HTMLButtonElement>("[data-note-id]")!
    touch(row, "touchstart")
    await settle(600)
    expect(menuItem("Pin")).toBeDefined()
    touch(row, "touchend")
    act(() => row.click())
    expect(openTripNote).not.toHaveBeenCalled()
  })

  it("opens nothing on a scroll, a tap, or with no signal", async () => {
    const openTripNote = vi.fn()
    draw(tripPage([], { notes: [note] }), <TripNotesList />)
    const row = host.querySelector<HTMLButtonElement>("[data-note-id]")!
    touch(row, "touchstart")
    touch(row, "touchmove")
    await settle(600)
    touch(row, "touchstart")
    touch(row, "touchend")
    await settle(600)
    draw(tripPage([], { notes: [note] }), <TripNotesList />, { readOnly: true, openTripNote })
    touch(row, "touchstart")
    await settle(600)
    expect(menuItem("Pin")).toBeUndefined()
    act(() => row.click())
    expect(openTripNote).toHaveBeenCalledWith("n1")
  })

  it("opens a List row's menu without opening the row or marking it done", async () => {
    const openActivity = vi.fn()
    const setField = vi.fn()
    const cards = [card("Tea")]
    draw(tripPage(cards), list(cards, { setField } as never), { openActivity })
    const tick = button("Mark Tea done")!
    touch(tick, "touchstart")
    await settle(600)
    expect(menuItem("Duplicate")).toBeDefined()
    touch(tick, "touchend")
    act(() => tick.click())
    expect(setField).not.toHaveBeenCalled()
    act(() => host.querySelector<HTMLElement>('[data-activity-id="Tea"] td')!.click())
    expect(openActivity).toHaveBeenCalledTimes(1)
  })
})

describe("the Board on a phone (part 10)", () => {
  it("names the day with its date, and without one on a trip with no dates", () => {
    phone = true
    draw(tripPage([], {}, { startDate: "2099-01-19" }), board([]))
    expect(host.querySelector("[aria-live]")?.textContent).toBe("Day 1 · Mon 19 Jan")
    draw(tripPage([]), board([]))
    expect(host.querySelector("[aria-live]")?.textContent).toBe("Day 1")
  })
})

describe("the Calendar tab on a phone (part 7)", () => {
  it("keeps the week at a readable width inside a box that scrolls sideways", () => {
    const tea = card("Tea ceremony", { startTime: "09:00" })
    draw(tripPage([tea], {}, { startDate: "2099-01-19" }), <TripCalendarView newActivity={() => null} jump={null} activities={[tea]} />)
    const week = host.querySelector('[data-date="2099-01-19"]')!.closest(".min-w-\\[720px\\]")
    expect(week).not.toBeNull()
    expect(week!.closest("[data-radix-scroll-area-viewport]")).not.toBeNull()
  })

  it("drags a card with a mouse, and never with a finger, so a finger scrolls", async () => {
    const tea = card("Tea ceremony", { startTime: "09:00" })
    draw(tripPage([tea], {}, { startDate: "2099-01-19" }), <TripCalendarView newActivity={() => null} jump={null} activities={[tea]} />)
    // The card's own name, and the copy that follows the pointer while it is dragged.
    // The span holding the words alone: the one around it also holds the Must do flag (Travel polish 4, part 21).
    const copies = () =>
      [...document.querySelectorAll("span")].filter((each) => !each.children.length && each.textContent === "Tea ceremony").length
    const grab = [...host.querySelectorAll<HTMLElement>("button, [role=button]")].find((each) => each.textContent?.includes("Tea ceremony"))!
    const drag = async (kind: "pointer" | "mouse") => {
      const fire = (target: EventTarget, name: string, clientX: number) => {
        const event = new MouseEvent(`${kind}${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX, clientY: 5 })
        if (kind === "pointer") Object.assign(event, { isPrimary: true, pointerId: 1, pointerType: "touch" })
        act(() => void target.dispatchEvent(event))
      }
      fire(grab, "down", 5)
      fire(document, "move", 40)
      await settle()
      const seen = copies()
      fire(document, "up", 40)
      // dnd-kit swallows clicks for 50ms after a drop.
      await settle(60)
      return seen
    }
    expect(copies()).toBe(1)
    expect(await drag("pointer")).toBe(1)
    expect(await drag("mouse")).toBe(2)
  })
})

describe("opening hours typed by hand (part 2)", () => {
  const times = () => [...host.querySelectorAll<HTMLInputElement>('input[type="time"]')]
  const leave = async (input: HTMLInputElement) => {
    act(() => input.focus())
    await act(async () => input.blur())
  }
  async function edit(activity: Activity) {
    draw(tripPage([activity]), <ActivityPlaceFields activity={activity} />)
    act(() => (button("Add") ?? button("Edit"))!.click())
    await settle()
  }

  it("saves nothing when Add is opened and left, and Monday alone when only Monday is set", async () => {
    await edit(card("Tea"))
    expect(times()).toHaveLength(0)
    act(() => button("Done")!.click())
    expect(saveActivity).not.toHaveBeenCalled()
    act(() => button("Add")!.click())
    await act(async () => button("Open on Monday")!.click())
    expect(saveActivity).toHaveBeenCalledTimes(1)
    expect(saveActivity).toHaveBeenCalledWith({
      activityId: "Tea",
      openingHours: [null, [{ open: "09:00", close: "17:00" }], null, null, null, null, null],
    })
    await leave(times()[0])
    expect(saveActivity).toHaveBeenCalledTimes(1)
  })

  it("marks a day closed in one press", async () => {
    await edit(card("Tea"))
    await act(async () => button("Closed on Sunday")!.click())
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "Tea", openingHours: [[], null, null, null, null, null, null] })
  })

  it("shows both openings of a day, and changing one keeps the other", async () => {
    const lunch = { open: "11:00", close: "14:00" }
    const dinner = { open: "17:00", close: "22:00" }
    const hours = Array.from({ length: 7 }, () => [lunch, dinner])
    await edit(card("Tea", { openingHours: hours }))
    expect(times().slice(0, 4).map((input) => input.value)).toEqual(["11:00", "14:00", "17:00", "22:00"])
    await leave(times()[0])
    expect(saveActivity).not.toHaveBeenCalled()
    typeInto(times()[3], "23:00")
    await leave(times()[3])
    expect(saveActivity).toHaveBeenCalledWith({
      activityId: "Tea",
      openingHours: [[lunch, { open: "17:00", close: "23:00" }], ...hours.slice(1)],
    })
  })

  it("draws hours that arrive while it is open, and tries a refused save again", async () => {
    await edit(card("Tea"))
    vi.mocked(saveActivity).mockRejectedValueOnce(new Error("no"))
    await act(async () => button("Open on Monday")!.click())
    expect(times()).toHaveLength(2)
    await leave(times()[0])
    expect(saveActivity).toHaveBeenCalledTimes(2)
    const google = Array.from({ length: 7 }, () => [{ open: "10:00", close: "18:00" }])
    const filled = card("Tea", { openingHours: google })
    draw(tripPage([filled]), <ActivityPlaceFields activity={filled} />)
    expect(times()).toHaveLength(14)
    expect(times()[0].value).toBe("10:00")
  })
})

describe("New activity (parts 6 and 20)", () => {
  function Columns() {
    const newActivity = useNewActivity()
    return (
      <>
        {newActivity("one", 1, <button type="button">Add to Day 1</button>)}
        {newActivity("ideas", null, <button type="button">Add to Ideas</button>)}
      </>
    )
  }
  const field = (label: string) => {
    const found = [...document.body.querySelectorAll("label")].find((each) => each.textContent === label)
    return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement
  }

  it("keeps only the name when it is closed half filled and opened on another day", async () => {
    draw(tripPage([]), <Columns />)
    act(() => button("Add to Day 1")!.click())
    await settle()
    typeInto(field("Name"), "Nishiki Market")
    typeInto(field("Google Maps link"), "https://maps.app.goo.gl/abc")
    typeInto(field("Start time"), "09:30")
    press(field("Name"), "Escape")
    await settle()
    act(() => button("Add to Ideas")!.click())
    await settle()
    expect(field("Name").value).toBe("Nishiki Market")
    expect(field("Google Maps link").value).toBe("")
    expect(field("Start time").value).toBe("")
    expect(field("Start time").disabled).toBe(true)
    expect(document.body.textContent).toContain("Pick a day first.")
  })

  it("says why Start time is off, read with the field, only in Ideas", () => {
    draw(tripPage([]), <StartTimeField id="t" value="" inIdeas onChange={() => {}} />)
    const input = host.querySelector("input")!
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe("Pick a day first.")
    draw(tripPage([]), <StartTimeField id="t" value="" inIdeas={false} onChange={() => {}} />)
    expect(host.textContent).toBe("Start time")
    expect(host.querySelector("input")!.disabled).toBe(false)
  })
})

describe("an activity's photos (parts 12 and 15)", () => {
  const photo = "https://pictures.example/a.jpg"

  it("draws a board card whose picture no longer loads as a card with none", () => {
    draw(tripPage([]), <ActivityCardContent activity={card("Tea", { photoUrl: photo })} type={types[3]} currency="JPY" />)
    const image = host.querySelector("img")!
    expect(image.getAttribute("loading")).toBe("lazy")
    act(() => void image.dispatchEvent(new Event("error")))
    expect(host.querySelector("img")).toBeNull()
    expect(host.textContent).toContain("Tea")
  })

  it("asks before removing a photo, and Cancel, Escape or another photo drops the question", async () => {
    const tea = card("Tea", { photoUrl: photo })
    const photos = [{ activityId: "Tea", url: "https://pictures.example/b.jpg", credit: null }] as unknown as TripPage["photos"]
    draw(tripPage([tea], { photos }), <ActivityPhotosRow activity={tea} />)
    act(() => button("Open the card's picture")!.click())
    await settle()
    const asked = () => document.body.textContent?.includes("Remove this photo?")
    act(() => button("Remove")!.click())
    expect(asked()).toBe(true)
    act(() => button("Cancel")!.click())
    expect(asked()).toBe(false)
    act(() => button("Remove")!.click())
    press(document.activeElement ?? document.body, "Escape")
    expect(asked()).toBe(false)
    expect(document.body.querySelector('[role="dialog"]')).not.toBeNull()
    act(() => button("Remove")!.click())
    act(() => button("Next photo")!.click())
    expect(asked()).toBe(false)
    expect(saveActivityPhotos).not.toHaveBeenCalled()
    act(() => button("Remove")!.click())
    await act(async () => button("Remove")!.click())
    expect(saveActivityPhotos).toHaveBeenCalledWith("Tea", [{ url: photo, credit: null }])
  })
})

describe("saved places say it worked (parts 22 and 23)", () => {
  it("reads Saved once the place is held, and then saves nothing more", async () => {
    const tea = card("Tea", { done: true })
    const refresh = vi.fn(async () => {})
    draw(tripPage([tea]), <ActivityRatingFields activity={tea} />, { refresh })
    await act(async () => button("Save to saved places")!.click())
    expect(saveAsPlace).toHaveBeenCalledTimes(1)
    expect(refresh).toHaveBeenCalledTimes(1)
    draw(tripPage([tea], { savedIds: ["Tea"] }), <ActivityRatingFields activity={tea} />, { refresh })
    await act(async () => button("Saved")!.click())
    expect(saveAsPlace).toHaveBeenCalledTimes(1)
  })

  it("reads Added until the window closes, and adds one card for two presses", async () => {
    vi.mocked(loadSavedPlaces).mockResolvedValue([{ id: "p1", title: "Okutan", place: null, photoUrl: null }] as never)
    const window = (open: boolean) => <SavedPlacesDialog open={open} tripId="trip-1" onClose={() => {}} />
    draw(tripPage([]), window(true))
    await settle()
    await act(async () => button("Add to trip")!.click())
    await act(async () => button("Added")!.click())
    expect(addSavedPlace).toHaveBeenCalledTimes(1)
    draw(tripPage([]), window(false))
    draw(tripPage([]), window(true))
    await settle()
    expect(button("Added")).toBeUndefined()
    expect(button("Add to trip")).toBeDefined()
  })
})

/** A dashboard section with its address held here, as the router holds it. */
function inAddress<Search extends object>(start: Search, section: (search: Search) => React.ReactNode) {
  let change: React.Dispatch<React.SetStateAction<Search>> = () => {}
  navigate.mockImplementation(({ to, search }: { to: string; search?: (was: Search) => Search }) => {
    if (to === "." && search) change(search)
  })
  function Held() {
    const [search, setSearch] = React.useState(start)
    // Before the section's own effects, which write to the address at once.
    React.useLayoutEffect(() => {
      change = setSearch
    }, [])
    return <TooltipProvider>{section(search)}</TooltipProvider>
  }
  act(() => root.render(<Held />))
}

const tripRow = (name: string, patch: Partial<TripListRow> = {}) =>
  ({
    id: name, name, destination: null, days: 3, startDate: "2099-01-19", countries: [], tags: [], status: "planning", rating: null,
    coverUrl: null, archived: false, deletedAt: null, currency: "JPY", ...patch,
  }) as unknown as TripListRow

describe("the Trips table (parts 16, 17, 18 and 21)", () => {
  const tokyo = tripRow("Tokyo")
  const seoul = tripRow("Seoul", { startDate: "2099-01-25", tags: ["family"] })
  let shownRight: string | undefined
  let rightShut = false
  afterEach(() => {
    rightShut = false
  })
  const table = (trips: TripListRow[], search: TripsSearch = {}) =>
    inAddress(search, (now) => (
      <TripsTableSection
        trips={trips}
        search={now}
        frame={(panels) => {
          shownRight = panels.showRightFor
          // The frame says a side is shut to what it draws, never to the section around it.
          return (
            <SideTogglesProvider value={{ left: () => {}, right: () => {}, leftCollapsed: false, rightCollapsed: rightShut }}>
              {panels.middle}
            </SideTogglesProvider>
          )
        }}
      />
    ))
  const row = (name: string) => [...host.querySelectorAll("tr")].find((each) => each.querySelector("[data-row-name]")?.textContent?.includes(name))!
  const open = () => host.querySelector('tr[aria-current="true"] [data-row-name]')?.textContent
  const pages = () => navigate.mock.calls.map(([to]) => to).filter(({ to }) => to === "/trips/$tripId").map(({ params }) => params.tripId)

  it("opens the trip's page on a second press, and a fast double-click only picks the trip pressed", async () => {
    table([tokyo, seoul])
    await settle()
    expect(open()).toContain("Tokyo")
    act(() => row("Seoul").click())
    act(() => row("Seoul").click())
    await settle(260)
    expect(open()).toContain("Seoul")
    expect(pages()).toEqual([])
    act(() => row("Seoul").click())
    expect(pages()).toEqual(["Seoul"])
  })

  it("opens the trip picked by itself on one press, and on Enter while its row has the cursor", async () => {
    table([tokyo, seoul])
    await settle()
    act(() => row("Tokyo").click())
    expect(pages()).toEqual(["Tokyo"])
    press(row("Tokyo"), "Enter")
    expect(pages()).toEqual(["Tokyo", "Tokyo"])
    press(row("Seoul"), "Enter")
    expect(pages()).toHaveLength(2)
  })

  it("shows a shut right panel first, then opens the page, and Enter goes straight in (Tyler, 27 Dec 2026)", async () => {
    rightShut = true
    table([tokyo])
    await settle()
    act(() => row("Tokyo").click())
    expect(pages()).toEqual([])
    press(row("Tokyo"), "Enter")
    expect(pages()).toEqual(["Tokyo"])
    // The frame has opened the panel for that press by the next one.
    act(() => root.render(null))
    rightShut = false
    table([tokyo])
    await settle()
    act(() => row("Tokyo").click())
    expect(pages()).toEqual(["Tokyo", "Tokyo"])
  })

  it("shows the panel first where one panel shows at a time", async () => {
    wide = false
    table([tokyo])
    await settle()
    expect(shownRight).toBeUndefined()
    act(() => row("Tokyo").click())
    expect(shownRight).toBe("Tokyo")
    expect(pages()).toEqual([])
    act(() => row("Tokyo").click())
    expect(pages()).toEqual(["Tokyo"])
  })

  it("only ticks while Mass select is on, and does nothing for a trip in the Bin", async () => {
    table([tokyo])
    await settle()
    act(() => button("Mass select")!.click())
    act(() => row("Tokyo").click())
    press(row("Tokyo"), "Enter")
    expect(row("Tokyo").querySelector('[role="checkbox"]')?.getAttribute("aria-checked")).toBe("true")
    table([tripRow("Osaka", { deletedAt: "2098-12-30T00:00:00.000Z" as never })], { show: "bin" })
    await settle()
    act(() => row("Osaka").click())
    press(row("Osaka"), "Enter")
    expect(pages()).toEqual([])
  })

  it("finds a trip by its tag, and Clear filters brings the rest back", async () => {
    table([tokyo, seoul], { q: "fam" })
    await settle()
    expect(row("Seoul")).toBeDefined()
    expect(row("Tokyo")).toBeUndefined()
    table([tokyo, seoul], { q: "zzz", tag: "family" })
    await settle()
    expect(host.textContent).toContain("No trips match that search.")
    await act(async () => button("Clear filters")!.click())
    expect(row("Tokyo")).toBeDefined()
  })

  it("says No upcoming trips only to someone with other trips", () => {
    table([tripRow("Rome", { startDate: "2020-01-01" })])
    expect(host.textContent).toContain("No upcoming trips.")
    table([])
    expect(host.textContent).toContain("No trips yet. Make one with New trip.")
  })
})

describe("Places' filters (parts 9 and 17)", () => {
  const places = (search: TripsSearch) =>
    inAddress(search, (now) => <PlacesSection trips={[]} search={now} frame={(panels) => panels.middle} onSavedCount={() => {}} />)
  const held = { id: "p1", title: "Okutan", typeId: null, place: null, photoUrl: null, deletedAt: null }
  const been = { id: "c1", title: "Nishiki", typeId: null, place: null, done: true, goAgain: false, rating: 5, tripId: "kyoto", tripName: "Kyoto", tripStart: "2098-01-01", day: 1 }
  const filter = () => [...host.querySelectorAll("button")].find((each) => each.getAttribute("aria-label")?.startsWith("Filter") || each.textContent?.startsWith("Filter"))!
  const choices = async (label: string) => {
    const name = [...document.body.querySelectorAll("label")].find((each) => each.textContent === label)!
    press(document.getElementById(name.htmlFor)!, "Enter")
    await settle()
    const words = [...document.body.querySelectorAll('[role="option"]')].map((each) => each.textContent)
    press(document.activeElement!, "Escape")
    await settle()
    return words
  }

  it("leaves out By trip, stars and last time on Saved, and keeps them for Been", async () => {
    vi.mocked(loadSavedPlaces).mockResolvedValue([held] as never)
    vi.mocked(loadTripPlaces).mockResolvedValue([been] as never)
    places({ group: "trip", sort: "stars" })
    await settle()
    expect(filter().textContent).not.toContain("2")
    act(() => filter().click())
    await settle()
    expect(await choices("Group")).toEqual(["No groups", "By type", "By country"])
    expect(await choices("Order")).toHaveLength(2)
    places({ tab: "been", group: "trip", sort: "stars" })
    await settle()
    expect(filter().textContent).toContain("2")
    expect(host.textContent).toContain("Kyoto")
  })

  it("clears the search and the type from the empty line", async () => {
    vi.mocked(loadSavedPlaces).mockResolvedValue([held] as never)
    places({ q: "zzz", type: "none" })
    await settle()
    expect(host.textContent).toContain("No places match that search.")
    await act(async () => button("Clear filters")!.click())
    expect(host.textContent).toContain("Okutan")
  })
})

it("goes back to the year the Year widget opened on (part 25)", () => {
  act(() => root.render(<TooltipProvider><TripsYearView trips={[tripRow("Tokyo")]} onOpen={() => {}} /></TooltipProvider>))
  for (let step = 0; step < 5; step += 1) act(() => button("Next year")!.click())
  expect(host.textContent).toContain("No dated trips in 2104.")
  act(() => button("2104, back to 2099")!.click())
  expect(host.textContent).toContain("1 trip in 2099.")
})

it("keeps the Map tab's day while another tab shows, and not for another trip (part 19)", async () => {
  const schedule = (view: TripSearch["view"], trip: Partial<TripPage["trip"]> = {}) =>
    draw(tripPage([], {}, { days: 3, ...trip }), <SchedulePanel search={{ view } as TripSearch} onSearch={() => {}} />)
  const day = () => document.getElementById("trip-map-day")
  schedule("map")
  press(day()!, "Enter")
  await settle()
  const second = [...document.body.querySelectorAll<HTMLElement>('[role="option"]')].find((each) => each.textContent === "Day 2")!
  act(() => second.focus())
  press(second, "Enter")
  await settle()
  expect(day()?.textContent).toBe("Day 2")
  schedule("photos")
  expect(day()).toBeNull()
  schedule("map")
  expect(day()?.textContent).toBe("Day 2")
  schedule("map", { days: 1 })
  expect(day()?.textContent).toBe("Every day")
  schedule("map", { id: "trip-2" })
  expect(day()?.textContent).toBe("Every day")
})

it("ticks and unticks every suggested place at once (part 26)", async () => {
  vi.mocked(suggestIdeas).mockResolvedValue({ items: ["Temple", "Garden"].map((title) => ({ title, typeId: null, reason: "" })) } as never)
  draw(tripPage([]), <SuggestIdeasDialog open tripId="trip-1" types={[]} onClose={() => {}} onMade={async () => {}} />)
  await settle()
  const all = () => [...document.body.querySelectorAll("label")].find((each) => each.textContent === "Select all")!.querySelector<HTMLElement>('[role="checkbox"]')!
  expect(all().getAttribute("aria-checked")).toBe("true")
  act(() => button("Add Temple")!.click())
  expect(all().getAttribute("aria-checked")).toBe("mixed")
  act(() => all().click())
  expect(button("Add 2 places to Ideas")).toBeDefined()
  act(() => all().click())
  await act(async () => button("Add to Ideas")!.click())
  expect(createIdeas).not.toHaveBeenCalled()
})

describe("a note's picture that no longer loads (part 31)", () => {
  const updateAttributes = vi.fn()
  const block = (isEditable: boolean) =>
    draw(tripPage([]), <ImageBlockView {...({ node: { attrs: { src: "https://old.example/a.jpg" } }, editor: { isEditable }, updateAttributes, deleteNode: () => {} } as unknown as NodeViewProps)} />)
  const fail = () => act(() => void host.querySelector('img[src="https://old.example/a.jpg"]')!.dispatchEvent(new Event("error")))

  it("offers another, and Cancel keeps the old address", async () => {
    block(true)
    fail()
    act(() => button("Choose another")!.click())
    act(() => button("Cancel")!.click())
    expect(host.textContent).toContain("This picture no longer loads.")
    expect(updateAttributes).not.toHaveBeenCalled()
    act(() => button("Choose another")!.click())
    typeInto(host.querySelector<HTMLInputElement>('input[placeholder="example.com/photo.jpg"]')!, "https://new.example/b.jpg")
    await act(async () => button("Add")!.click())
    expect(updateAttributes).toHaveBeenCalledWith({ src: "https://new.example/b.jpg", alt: "", credit: null })
  })

  it("shows only the line where the note can't be written in", () => {
    block(false)
    fail()
    expect(host.textContent).toBe("This picture no longer loads.")
  })
})

it("says a new currency changes only the sign, on a trip with a cost or a budget (part 13)", async () => {
  const line = "Amounts stay the same. Only the currency sign changes."
  const currencies = async (page: TripPage) => {
    draw(page, <TripMenu key={Math.random()} />)
    act(() => host.querySelector("button")!.click())
    await settle()
    await openMenu([...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Currency"))!)
    expect(menuItem("USD · US Dollar")).toBeDefined()
    return document.body.textContent!.includes(line)
  }
  expect(await currencies(tripPage([card("Tea")]))).toBe(false)
  expect(await currencies(tripPage([card("Tea", { costCents: 1200 })]))).toBe(true)
  expect(await currencies(tripPage([], {}, { budgetCents: 50000 }))).toBe(true)
})

describe("Activity types' names (parts 27 and 28)", () => {
  const names = () => [...host.querySelectorAll<HTMLInputElement>('input[aria-label="Type name"]')]
  const leave = () => act(async () => (document.activeElement as HTMLElement).blur())

  it("puts the cursor in a new type's name, selected, and never on opening the page", async () => {
    vi.mocked(addActivityType).mockResolvedValue({ id: "new", name: "New type", icon: "star", color: "pink", builtin: null, position: 1 } as never)
    act(() => root.render(<TooltipProvider><ActivityTypesSettings /></TooltipProvider>))
    await settle()
    expect(names()).not.toContain(document.activeElement)
    await act(async () => button("Add type")!.click())
    const box = names()[1]
    expect(document.activeElement).toBe(box)
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, "New type".length])
    typeInto(box, "Museum")
    await leave()
    expect(saveActivityType).toHaveBeenCalledWith({ typeId: "new", name: "Museum" })
  })

  it("brings the saved name back when the box is left blank or the name is refused, never under the cursor", async () => {
    act(() => root.render(<TooltipProvider><ActivityTypesSettings /></TooltipProvider>))
    await settle()
    const box = names()[0]
    act(() => box.focus())
    typeInto(box, "")
    await settle(750)
    expect(box.value).toBe("")
    await leave()
    expect(box.value).toBe("Food")
    expect(saveActivityType).not.toHaveBeenCalled()
    vi.mocked(saveActivityType).mockRejectedValue(new Error("no"))
    act(() => box.focus())
    typeInto(box, "Sight")
    await settle(750)
    expect(box.value).toBe("Sight")
    await leave()
    expect(box.value).toBe("Food")
    vi.mocked(saveActivityType).mockResolvedValue(undefined as never)
  })
})

it("shows each time zone's time, worked out as the list opens (part 29)", () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2099-01-19T12:05:00Z") })
  const rows = [{ value: "", label: "Where I am" }, { value: "Asia/Tokyo", label: "Asia/Tokyo" }, { value: "Mars/Base", label: "Mars/Base" }]
  act(() => root.render(<ZoneChoices rows={rows} value="" onPick={() => {}} />))
  const here = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ")
  expect([...host.querySelectorAll('[role="option"]')].map((each) => each.textContent)).toEqual([`Where I am${here}`, "Asia/Tokyo9:05 PM", "Mars/Base"])
  vi.useRealTimers()
})
