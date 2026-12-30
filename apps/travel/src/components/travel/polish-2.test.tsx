// @vitest-environment jsdom
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { NodeViewProps } from "@tiptap/react"
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityDetails, ActivityTitle } from "@/components/travel/activity-details"
import { ActivityMenu } from "@/components/travel/activity-menu"
import { ActivityPanel } from "@/components/travel/activity-panel"
import { BinDialog } from "@/components/travel/bin-dialog"
import { useBoardActions } from "@/components/travel/board-actions"
import { CalendarLinkDialog } from "@/components/travel/calendar-link-dialog"
import { DayBoard } from "@/components/travel/day-board"
import { DraftPlanDialog } from "@/components/travel/draft-plan-dialog"
import GoogleUseSettings from "@/components/travel/google-use-settings"
import { useNewActivity } from "@/components/travel/new-activity"
import { ImageBlockView, LinksBlockView } from "@/components/travel/note-block-views"
import { SavingInput } from "@/components/travel/saving-fields"
import { RateTripDialog } from "@/components/travel/rate-trip-dialog"
import { SuggestIdeasDialog } from "@/components/travel/suggest-ideas-dialog"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { BlockCard } from "@/components/shared/notes/block-card"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import type { BoardLayout } from "@/components/travel/use-board-layout"
import { useTripRefresh } from "@/components/travel/use-trip-refresh"
import { closedNewActivity, plainLayout } from "@/components/travel/board-test-support"
import { TooltipProvider } from "@/components/ui/tooltip"
import { getCalendarLink } from "@/lib/api/travel/calendar"
import { copyTripDays } from "@/lib/api/travel/days"
import { getGoogleUse } from "@/lib/api/travel/google-use"
import { fillActivityFromMapsLink, makeActivityFromLink } from "@/lib/api/travel/maps-link"
import { addTripDays, moveTripDay, removeTripDays } from "@/lib/api/travel/days"
import { loadBin, purgeActivity } from "@/lib/api/travel/trip-admin"
import { draftPlan, suggestIdeas } from "@/lib/api/travel/trip-draft"
import { binActivityList, placeActivity, saveActivity, saveTrip, type Activity, type TripPage } from "@/lib/api/travel/trips"
import { NO_CITY } from "@/lib/travel/city"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { TRAVEL_ERRORS } from "@/lib/travel/errors"
import { showErrorToast } from "@/lib/toast/error-toast"

/** Travel polish 2 (Tyler's picks of 24 Nov 2026): the parts that change what a screen does. */

vi.mock("@/lib/api/travel/days", () => ({
  addTripDays: vi.fn(async () => undefined),
  copyTripDays: vi.fn(async () => undefined),
  duplicateTripActivity: vi.fn(),
  moveManyActivities: vi.fn(),
  moveTripDay: vi.fn(async () => undefined),
  orderTripDay: vi.fn(async () => undefined),
  removeTripDays: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trips", () => ({
  binActivityList: vi.fn(),
  makeActivity: vi.fn(),
  markActivityListDone: vi.fn(),
  placeActivity: vi.fn(async () => undefined),
  saveActivity: vi.fn(async () => undefined),
  saveTrip: vi.fn(async () => undefined),
  saveDayInfo: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-admin", () => ({ loadBin: vi.fn(), purgeActivity: vi.fn(), restoreActivity: vi.fn() }))
vi.mock("@/lib/api/travel/trip-draft", () => ({
  createIdeas: vi.fn(),
  createPlan: vi.fn(),
  draftPlan: vi.fn(),
  fillDay: vi.fn(),
  fillGaps: vi.fn(),
  suggestIdeas: vi.fn(),
}))
vi.mock("@/lib/api/travel/google-use", () => ({ getGoogleUse: vi.fn() }))
vi.mock("@/lib/api/travel/maps-link", () => ({ fillActivityFromMapsLink: vi.fn(), makeActivityFromLink: vi.fn() }))
vi.mock("@/lib/api/travel/calendar", () => ({ getCalendarLink: vi.fn(), replaceCalendarLink: vi.fn() }))
vi.mock("@/lib/api/travel/services", () => ({
  fillPlacePhoto: vi.fn(),
  findPlaces: vi.fn(async () => []),
  loadTravelServices: vi.fn(async () => ({ google: false, unsplash: false, mapsKey: null })),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  ticked = new Set()
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
  vi.stubGlobal("scrollTo", () => {})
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
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

/** A promise answered by hand, for a save still on its way. */
function waiting<T = undefined>() {
  let answer!: (value: T) => void
  let refuse!: (error: Error) => void
  const promise = new Promise<T>((resolve, reject) => {
    answer = resolve
    refuse = reject
  })
  return { promise, answer, refuse }
}

function type(input: HTMLInputElement, value: string) {
  act(() => {
    input.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

async function enter(input: HTMLInputElement, value: string) {
  type(input, value)
  await act(async () => input.blur())
}

const button = (name: string) =>
  [...document.body.querySelectorAll<HTMLButtonElement>("button")].find(
    (each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name
  )
const click = (name: string) => act(async () => button(name)!.click())
const spins = (name: string) => button(name)!.querySelector(".animate-spin") !== null
const dialog = () => document.body.querySelector('[role="dialog"][data-slot="dialog-content"]')
const field = (name: string) =>
  document.body.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`) ??
  (([...document.body.querySelectorAll("label")].find((each) => each.textContent?.trim().startsWith(name))?.control ?? null) as HTMLInputElement)

function card(title: string, patch: Partial<Activity> = {}): Activity {
  return {
    id: title,
    tripId: "trip-1",
    day: 1,
    position: 0,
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

function tripPage(activities: Activity[], trip: Partial<TripPage["trip"]> = {}) {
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
      repeatsOnPhone: true, phoneTypesOff: [],
      status: "planning",
      tags: [],
      description: "",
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
  } as unknown as TripPage
}

function Trip({ page, children, ...patch }: { page: TripPage; children: React.ReactNode } & Partial<TripContextValue>) {
  const value: TripContextValue = {
    page,
    typesById: new Map(types.map((each) => [each.id, each])),
    refresh: async () => {},
    openActivity: () => {},
    openActivityId: undefined,
    readOnly: false,
    weather: { forecast: [], typical: [], holidays: [] },
    openTripNote: () => {},
    noteRequest: null,
    ...patch,
  }
  return (
    <TooltipProvider>
      <TripProvider value={value}>{children}</TripProvider>
    </TooltipProvider>
  )
}

const draw = (page: TripPage, children: React.ReactNode, patch: Partial<TripContextValue> = {}) =>
  act(() => root.render(<Trip page={page} {...patch}>{children}</Trip>))

const layout = plainLayout()

/** The cards Mass select has ticked; with none, it is off. */
let ticked: ReadonlySet<string> = new Set()

function Board({ shown, jump = null }: { shown: Activity[]; jump?: BoardLayout["jump"] }) {
  return (
    <DayBoard
      activities={shown}
      newActivity={closedNewActivity}
      actions={useBoardActions()}
      compact={false}
      selecting={ticked.size > 0}
      selected={ticked}
      onToggleSelected={() => {}}
      layout={{ ...layout, jump }}
      showGaps
      onFillDay={() => {}}
      onDayAdded={() => {}}
    />
  )
}

const budgetBlock = (trip: Partial<TripPage["trip"]>, patch?: Partial<TripContextValue>, editable = true) =>
  draw(
    tripPage([], trip),
    <BlockCard editable={editable} onRemove={() => {}} kind="noteBudget" title="Budget" icon={null}>
      <BudgetMoney editable={editable} />
    </BlockCard>,
    patch
  )
const menuRow = () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent?.startsWith("Budget"))
const openMore = () =>
  act(async () => void button("More for Budget")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))

/** The Budget block, its box opened from the ⋮. */
async function openBudget(trip: Partial<TripPage["trip"]>) {
  budgetBlock(trip)
  await openMore()
  await act(async () => menuRow()!.click())
  await settle()
}

// Tyler, 19 Dec 2026: "the budget option should be moved here", of the block's ⋮.
describe("the budget is typed from the Budget block's ⋮", () => {
  it("shows the saved amount on its row, and no field in the block", async () => {
    budgetBlock({ budgetCents: 5000 })
    expect(field("Budget (")).toBeNull()
    // The bar with its amounts, the tabs and the days, and nothing else.
    const tile = host.querySelector("[data-block-tile]")!.cloneNode(true) as HTMLElement
    tile.querySelectorAll("style").forEach((each) => each.remove())
    expect(tile.textContent).toBe("¥0 of ¥50, ¥50 leftBy dayBy typeDay 1–Day 2–Day 3–")
    await openMore()
    expect(menuRow()?.textContent).toBe("Budget¥50")
  })

  it("reads None with no budget", async () => {
    budgetBlock({})
    await openMore()
    expect(menuRow()?.textContent).toBe("BudgetNone")
  })

  it("opens the box with the cursor in it, and Escape shuts it without saving", async () => {
    await openBudget({ budgetCents: 5000 })
    const input = field("Budget (")
    expect(document.activeElement).toBe(input)
    type(input, "999")
    await act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await settle()
    expect(field("Budget (")).toBeNull()
    expect(saveTrip).not.toHaveBeenCalled()
  })

  it("isn't offered with no signal, or in a note that can't be written in", async () => {
    budgetBlock({ budgetCents: 5000 }, { readOnly: true })
    await openMore()
    expect(menuRow()).toBeUndefined()
    act(() => root.render(null))
    budgetBlock({ budgetCents: 5000 }, {}, false)
    expect(button("More for Budget")).toBeUndefined()
  })
})

describe("Cost and Budget refuse what they can't read (part 1)", () => {
  const screens = {
    Cost: async (cents: number | null) => {
      draw(tripPage([card("Tea", { costCents: cents })]), <ActivityDetails activity={card("Tea", { costCents: cents })} />)
      await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Cost"))!.click())
      return field("Cost")
    },
    Budget: async (cents: number | null) => {
      await openBudget({ budgetCents: cents })
      return field("Budget (")
    },
  }
  const sent = () => [
    ...vi.mocked(saveActivity).mock.calls.map(([input]) => input.costCents),
    ...vi.mocked(saveTrip).mock.calls.map(([input]) => input.budgetCents),
  ]

  it.each(["Cost", "Budget"] as const)("%s keeps the saved amount for a minus or a word, and says why", async (name) => {
    const input = await screens[name](5000)
    for (const wrong of ["-50", "abc", "12,50", "50 or 60"]) {
      vi.mocked(showErrorToast).mockClear()
      await enter(input, wrong)
      expect(input.value).toBe("¥50")
      expect(showErrorToast).toHaveBeenCalledWith(expect.stringMatching(/^Type the (cost|budget) as a number/))
    }
    expect(sent()).toEqual([])
  })

  it.each(["Cost", "Budget"] as const)("%s still saves a plain amount, with or without its currency, and an empty box clears it", async (name) => {
    const input = await screens[name](5000)
    for (const right of ["12.50", "1,200", "1200 JPY", "$12.50", ""]) await enter(input, right)
    expect(sent()).toEqual([1250, 120000, 120000, 1250, null])
  })
})

describe("the Nights field", () => {
  it("takes as many nights as a trip can have days, and says so past it", async () => {
    const hotel = card("Hotel", { nights: 2 })
    draw(tripPage([hotel]), <ActivityDetails activity={hotel} />)
    await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
    await enter(field("Nights"), "365")
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "Hotel", nights: 365 })
    await enter(field("Nights"), "366")
    expect(showErrorToast).toHaveBeenCalledWith("Nights is a whole number from 1 to 365.")
    expect(saveActivity).toHaveBeenCalledTimes(1)
  })
})

describe("the Length field (part 2)", () => {
  async function length(minutes: number | null, patch: Partial<TripContextValue> = {}) {
    const tea = card("Tea", { durationMinutes: minutes })
    draw(tripPage([tea]), <ActivityDetails activity={tea} />, patch)
    if (!field("Hours")) await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Time"))!.click())
  }

  it("takes whole numbers only", async () => {
    await length(120)
    await enter(field("Hours"), "1.5")
    expect(field("Hours").value).toBe("2")
    expect(showErrorToast).toHaveBeenCalledWith("Type whole hours and minutes, such as 1 h 30 m.")
    expect(saveActivity).not.toHaveBeenCalled()
  })

  it("shows the saved length again when the server refuses one", async () => {
    await length(null)
    const refusal = JSON.stringify([{ message: "An activity lasts at least 5 minutes." }])
    vi.mocked(saveActivity).mockRejectedValueOnce(new Error(refusal))
    await enter(field("Minutes"), "3")
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "Tea", durationMinutes: 3 })
    expect(showErrorToast).toHaveBeenCalledWith("An activity lasts at least 5 minutes.")
    expect(field("Minutes").value).toBe("")
  })

  it("adds minutes typed while the hours are still saving, and leaves what is being typed alone", async () => {
    const save = waiting()
    await length(null)
    vi.mocked(saveActivity).mockReturnValueOnce(save.promise as never)
    await enter(field("Hours"), "2")
    type(field("Minutes"), "3")
    // The hours' reload lands mid-word.
    await length(120)
    await act(async () => save.answer(undefined))
    expect(field("Minutes").value).toBe("3")
    await enter(field("Minutes"), "30")
    expect(vi.mocked(saveActivity).mock.calls.map(([input]) => input.durationMinutes)).toEqual([120, 150])
  })

  it("adds them when the hours' reload hasn't landed at all", async () => {
    await length(null)
    vi.mocked(saveActivity).mockReturnValueOnce(waiting().promise as never)
    await enter(field("Hours"), "2")
    await enter(field("Minutes"), "30")
    expect(vi.mocked(saveActivity).mock.calls.map(([input]) => input.durationMinutes)).toEqual([120, 150])
  })
})

describe("a field that saves itself", () => {
  // The Trips dashboard's reload says it's done before the new value arrives.
  it.each([false, true])("never shows the old value between a save and its reload (puts back: %s)", async (putBack) => {
    const box = (value: string) => act(() => root.render(<SavingInput aria-label="Name" value={value} putBack={putBack} onSave={async () => true} />))
    box("Kyoto")
    await enter(field("Name"), "Osaka")
    expect(field("Name").value).toBe("Osaka")
    box("Osaka")
    expect(field("Name").value).toBe("Osaka")
    // A later change from somewhere else still shows.
    box("Nara")
    expect(field("Name").value).toBe("Nara")
  })

  it("saves once, and shows how the server wrote it", async () => {
    const onSave = vi.fn(async () => true)
    const box = (value: string) => act(() => root.render(<SavingInput aria-label="Name" value={value} onSave={onSave} />))
    box("")
    await enter(field("Name"), " Osaka ")
    await act(async () => field("Name").focus())
    await act(async () => field("Name").blur())
    expect(onSave).toHaveBeenCalledTimes(1)
    box("Osaka")
    expect(field("Name").value).toBe("Osaka")
  })

  it.each(["Nara", "Kyoto"])("saves %s too when it is typed while the first change is still saving", async (second) => {
    const first = waiting<boolean>()
    const onSave = vi.fn((_next: string) => Promise.resolve(true)).mockReturnValueOnce(first.promise)
    act(() => root.render(<SavingInput aria-label="Name" value="Kyoto" onSave={onSave} />))
    await enter(field("Name"), "Osaka")
    await enter(field("Name"), second)
    // One at a time, so the first can't land last.
    expect(onSave.mock.calls).toEqual([["Osaka"]])
    await act(async () => first.answer(true))
    expect(onSave.mock.calls).toEqual([["Osaka"], [second]])
    expect(field("Name").value).toBe(second)
  })

  it("keeps what was typed when an ordinary field's save is refused", async () => {
    act(() => root.render(<SavingInput aria-label="Name" value="Kyoto" onSave={async () => false} />))
    await enter(field("Name"), "Osaka")
    expect(field("Name").value).toBe("Osaka")
  })
})

describe("a day's ⋮ (parts 3 and 6)", () => {
  const cards = [card("Tea"), card("Temple", { position: 1 })]

  it("holds every item in order, with the days to copy onto in a view of their own", async () => {
    draw(tripPage(cards), <Board shown={cards} />)
    await click("More for Day 1")
    const menu = document.body.querySelector('[data-slot="popover-content"]')!
    const words = () => [...menu.querySelectorAll("button")].map((each) => each.textContent)
    const top = ["Add a day after", "Mark the day done", "Fill this day", "Best order", "Hours", "Hide times on this day", "Lock times", "Clear times", "Move day to", "Swap with", "Copy day to"]
    expect(words()).toEqual([...top, "Remove this day"])
    await click("Copy day to")
    expect([...menu.querySelectorAll("label")].map((each) => each.textContent)).toEqual(["Day 2", "Day 3"])
    await act(async () => [...menu.querySelectorAll("label")].find((each) => each.textContent === "Day 3")!.click())
    await click("Copy to 1 day")
    expect(copyTripDays).toHaveBeenCalledWith("trip-1", [{ from: 1, to: 3 }])
    expect(document.body.querySelector('[data-slot="popover-content"]')).toBeNull()
  })

  // Each says why when clicked instead of sitting greyed (Travel polish 4, part 1; the lines are in polish-4.test.tsx).
  it("greys nothing on an empty day", async () => {
    draw(tripPage(cards), <Board shown={cards} />)
    await click("More for Day 2")
    expect(button("Best order")!.matches(":disabled")).toBe(false)
    expect(button("Copy day to")!.matches(":disabled")).toBe(false)
    expect(button("Remove this day")!.matches(":disabled")).toBe(false)
  })

  it.each([
    ["Delete them", "Send to Ideas", "bin"],
    ["Send to Ideas", "Delete them", "ideas"],
  ])("spins %s alone, and stays open until the day is gone", async (pressed, other, sentTo) => {
    const save = waiting()
    vi.mocked(removeTripDays).mockReturnValueOnce(save.promise as never)
    draw(tripPage(cards), <Board shown={cards} />)
    await click("More for Day 1")
    await click("Remove this day")
    await click(pressed)
    expect(removeTripDays).toHaveBeenCalledWith("trip-1", [1], sentTo)
    expect([spins(pressed), spins(other)]).toEqual([true, false])
    await act(async () => void dialog()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })))
    expect(dialog()).not.toBeNull()
    await act(async () => save.answer(undefined))
    expect(dialog()).toBeNull()
  })
})

describe("Delete for good (part 4)", () => {
  async function askToDelete() {
    vi.mocked(loadBin).mockResolvedValue({ activities: [{ ...card("Tea"), deletedAt: new Date().toISOString() }], notes: [], repeats: [] })
    draw(tripPage([]), <BinDialog open onClose={() => {}} onPutBack={() => {}} />)
    await settle()
    await click("Delete Tea for good")
  }

  it("spins itself until the row goes", async () => {
    const save = waiting()
    vi.mocked(purgeActivity).mockReturnValueOnce(save.promise as never)
    await askToDelete()
    await click("Delete for good")
    expect(spins("Delete for good")).toBe(true)
    expect(button("Put back")).toBeUndefined()
    await act(async () => save.answer(undefined))
    expect(document.body.textContent).toContain("The bin is empty.")
  })

  it("brings Put back again, with the error, when it fails", async () => {
    vi.mocked(purgeActivity).mockRejectedValueOnce(new Error("offline"))
    await askToDelete()
    await click("Delete for good")
    expect(showErrorToast).toHaveBeenCalledTimes(1)
    expect(button("Put back")!.disabled).toBe(false)
    expect(spins("Put back")).toBe(false)
  })
})

describe("Rate the trip (part 5)", () => {
  it.each([["lands"], ["fails"]])("keeps Back and Skip off until a rating %s", async (how) => {
    const save = waiting()
    const cards = [card("Tea", { done: true }), card("Temple", { done: true, position: 1 })]
    draw(tripPage(cards), <RateTripDialog open={false} onClose={() => {}} />)
    draw(tripPage(cards), <RateTripDialog open onClose={() => {}} />)
    await click("Skip")
    vi.mocked(saveActivity).mockReturnValueOnce(save.promise as never)
    await click("4 of 5")
    expect([button("Back")!.disabled, button("Skip")!.disabled]).toEqual([true, true])
    await act(async () => (how === "lands" ? save.answer(undefined) : save.refuse(new Error("offline"))))
    expect([button("Back")!.disabled, button("Skip")!.disabled]).toEqual([false, false])
  })
})

describe("the + after the last day (part 7)", () => {
  const addDay = (days: number) => {
    // Sent to its last day, so every day is listed and the + after it shows.
    draw(tripPage([], { days }), <Board shown={[]} jump={{ key: `day-${days}`, at: 1 }} />)
    return host.querySelector<HTMLButtonElement>('button[aria-label^="Add Day "], button[aria-label="Add a day"]')!
  }

  it("says why it is off on a 365-day trip, to the keyboard too", async () => {
    const off = addDay(365)
    expect(off.disabled).toBe(true)
    const reason = off.closest<HTMLElement>('[tabindex="0"]')!
    // The shared tooltip opens on focus only when Tab brought it.
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }))
      reason.focus()
    })
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe("A trip can have at most 365 days")
  })

  it("still adds a day below 365", async () => {
    const on = addDay(364)
    await act(async () => on.click())
    expect(addTripDays).toHaveBeenCalledWith("trip-1", 364, 1)
  })
})

describe("a dropped card or day stays where it was dropped (part 8)", () => {
  /** What the server holds; a save changes it and the reload reads it, through the app's own router. */
  let server: TripPage
  let reading: number
  let lifted: DOMRect
  /** Every order the board was drawn in. */
  let seen: string[]
  let watcher: MutationObserver | undefined
  afterEach(() => watcher?.disconnect())

  const onBoard = () =>
    [1, 2, 3]
      .map((day) => {
        const column = host.querySelector(`[data-day-column="day-${day}"]`)!
        return [...column.querySelectorAll("[data-activity-id]")].map((each) => each.getAttribute("data-activity-id")).join("")
      })
      .join("|")

  async function open(activities: Activity[], trip: Partial<TripPage["trip"]> = {}, hide: string[] = []) {
    server = tripPage(activities, trip)
    lifted = new DOMRect(0, 0, 0, 0)
    reading = 5
    // Days stand side by side, 268px apart, and cards 60px down from each other.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const column = this.closest("[data-day-column]")
      // The copy that follows the pointer is measured where the drag began.
      if (!column) return lifted
      const x = Number(column.getAttribute("data-day-column")!.replace("ideas", "day-0").slice(4)) * 268
      if (this === column) return new DOMRect(x, 0, 256, 224)
      const item = this.closest("[data-activity-id]")
      if (!item) return new DOMRect(x, 0, 256, 30)
      return new DOMRect(x, 60 + [...column.querySelectorAll("[data-activity-id]")].indexOf(item) * 60, 256, 50)
    })
    const rootRoute = createRootRoute()
    const route = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      loader: async () => {
        // The trip is read first and arrives later, as it does over a slow connection.
        const read = server
        await new Promise((resolve) => setTimeout(resolve, reading))
        return read
      },
      component: function Page() {
        const page = route.useLoaderData() as TripPage
        const refresh = useTripRefresh("/")
        return (
          <Trip page={page} refresh={refresh}>
            <Board shown={page.activities.filter((each) => !hide.includes(each.id))} />
          </Trip>
        )
      },
    })
    const router = createRouter({ routeTree: rootRoute.addChildren([route]), history: createMemoryHistory({ initialEntries: ["/"] }) })
    await act(async () => root.render(<RouterProvider router={router as never} />))
    await settle(30)
    seen = []
    watcher = new MutationObserver(() => {
      if (seen.at(-1) !== onBoard()) seen.push(onBoard())
    })
    watcher.observe(host, { childList: true, subtree: true, characterData: true, attributes: true })
  }

  const point = (target: EventTarget, name: string, x: number, y: number) =>
    act(async () => {
      const event = new MouseEvent(`pointer${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y })
      Object.assign(event, { isPrimary: true, pointerId: 1, pointerType: "mouse" })
      target.dispatchEvent(event)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

  async function drag(from: Element, to: { x: number; y: number }) {
    const at = from.getBoundingClientRect()
    lifted = at
    await point(from, "down", at.x + 5, at.y + 5)
    await point(document, "move", at.x + 20, at.y + 5)
    await point(document, "move", to.x + 5, to.y + 5)
    await point(document, "move", to.x + 6, to.y + 5)
    await point(document, "up", to.x + 6, to.y + 5)
    // dnd-kit swallows clicks for 50ms after a drop, in the next test too.
    await settle(60)
  }
  const grip = (id: string) => host.querySelector(`[data-activity-id="${id}"] [aria-roledescription]`) ?? host.querySelector(`[data-activity-id="${id}"] button`)!

  const abc = () => [card("A"), card("B", { position: 1 }), card("C", { day: 2 })]

  it("keeps a card in its new day through the save and the reload, with no jump back", async () => {
    const save = waiting()
    await open(abc())
    vi.mocked(placeActivity).mockImplementationOnce((async (input: { activityId: string; day: number }) => {
      await save.promise
      server = tripPage(server.activities.map((each) => (each.id === input.activityId ? { ...each, day: input.day, position: 5 } : each)))
    }) as never)
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "A", day: 3, order: ["A"] })
    expect(onBoard()).toBe("B|C|A")
    seen = []
    await act(async () => save.answer(undefined))
    await settle(60)
    expect(onBoard()).toBe("B|C|A")
    expect(server.activities[0].day).toBe(3)
    expect(seen).not.toContain("AB|C|")
  })

  it("drags every ticked card with a ticked one, and puts them all back when refused (Travel features 6, part 6)", async () => {
    const save = waiting()
    ticked = new Set(["A", "B", "C"])
    await open(abc())
    vi.mocked(placeActivity).mockReturnValueOnce(save.promise as never)
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    expect(placeActivity).toHaveBeenCalledTimes(1)
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "A", day: 3, order: ["A"], group: ["A", "B", "C"] })
    expect(onBoard()).toBe("||ABC")
    await act(async () => save.refuse(new Error("offline")))
    await settle(30)
    expect(onBoard()).toBe("AB|C|")
  })

  it("drags an unticked card alone", async () => {
    ticked = new Set(["B", "C"])
    await open(abc())
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "A", day: 3, order: ["A"] })
  })

  it("puts a card back when the save is refused, with the error", async () => {
    const save = waiting()
    await open(abc())
    vi.mocked(placeActivity).mockReturnValueOnce(save.promise as never)
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    expect(onBoard()).toBe("B|C|A")
    await act(async () => save.refuse(new Error("offline")))
    await settle(30)
    expect(onBoard()).toBe("AB|C|")
    expect(showErrorToast).toHaveBeenCalledTimes(1)
  })

  it("holds two drops at once, and the first landing doesn't undo the second", async () => {
    const first = waiting()
    await open(abc())
    vi.mocked(placeActivity).mockImplementationOnce((async () => {
      await first.promise
      server = tripPage(server.activities.map((each) => (each.id === "A" ? { ...each, day: 3 } : each)))
    }) as never)
    vi.mocked(placeActivity).mockReturnValueOnce(waiting().promise as never)
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    await drag(grip("B"), { x: 2 * 268, y: 300 })
    expect(onBoard()).toBe("|CB|A")
    seen = []
    await act(async () => first.answer(undefined))
    await settle(60)
    expect(onBoard()).toBe("|CB|A")
    expect(seen.filter((each) => each !== "|CB|A")).toEqual([])
  })

  it("keeps the second drop when it saves while the first one's reload is still reading the old trip", async () => {
    await open(abc())
    reading = 120
    const move = (id: string, day: number) => async () => {
      server = tripPage(server.activities.map((each) => (each.id === id ? { ...each, day, position: 9 } : each)))
    }
    vi.mocked(placeActivity).mockImplementationOnce(move("A", 3) as never)
    const second = waiting()
    vi.mocked(placeActivity).mockImplementationOnce((async () => {
      await second.promise
      await move("B", 2)()
    }) as never)
    await drag(grip("A"), { x: 3 * 268, y: 60 })
    await settle(150)
    reading = 400
    await drag(grip("B"), { x: 2 * 268, y: 300 })
    seen = []
    await act(async () => second.answer(undefined))
    await settle(900)
    expect(onBoard()).toBe("|CB|A")
    expect(seen.filter((each) => each !== "|CB|A")).toEqual([])
  })

  it("shows a timed card where its time puts it, not where it would jump from", async () => {
    await open([card("A", { startTime: "18:00" }), card("C", { day: 2, startTime: "09:00" })])
    vi.mocked(placeActivity).mockReturnValueOnce(waiting().promise as never)
    // Between the heading and the first card, which is on none of its times.
    await drag(grip("A"), { x: 2 * 268, y: 35 })
    expect(placeActivity).toHaveBeenCalledWith({ activityId: "A", day: 2, order: ["C", "A"] })
    expect(onBoard()).toBe("|CA|")
  })

  it("counts a card a filter hides while the drop saves", async () => {
    await open([card("A"), card("Hidden", { day: 3 })], {}, ["Hidden"])
    vi.mocked(placeActivity).mockReturnValueOnce(waiting().promise as never)
    await drag(grip("A"), { x: 2 * 268, y: 60 })
    expect(onBoard()).toBe("|A|")
    expect(host.querySelector('[data-day-column="day-3"]')!.textContent).toContain("1 hidden by the filter")
    expect(host.querySelector('[data-day-column="day-1"]')!.textContent).not.toContain("hidden by the filter")
  })

  it("keeps a dragged day in its new place with its description, and puts it back when refused", async () => {
    const save = waiting()
    await open(abc(), { dayInfo: [{ note: "Temples" }, { note: "Shops" }, { note: "" }] })
    vi.mocked(moveTripDay).mockReturnValueOnce(save.promise as never)
    const heading = (day: number) => host.querySelector(`[data-day-column="day-${day}"] [aria-roledescription="movable day"]`)!
    await drag(heading(1), { x: 2 * 268, y: 0 })
    expect(moveTripDay).toHaveBeenCalledWith("trip-1", 1, 2)
    expect(onBoard()).toBe("C|AB|")
    expect(heading(2).closest("[data-day-column]")!.textContent).toContain("Temples")
    await act(async () => save.refuse(new Error("offline")))
    await settle(30)
    expect(onBoard()).toBe("AB|C|")
    expect(heading(1).closest("[data-day-column]")!.textContent).toContain("Temples")
  })
})

describe("errors that help (parts 9, 10 and 11)", () => {
  it("Google use loads again from Try again", async () => {
    vi.mocked(getGoogleUse).mockRejectedValueOnce(new Error("offline"))
    act(() => root.render(<GoogleUseSettings />))
    await settle()
    vi.mocked(getGoogleUse).mockResolvedValueOnce({ googleOn: true, today: 7, month: 42, top: [] } as never)
    await click("Try again")
    await settle()
    expect(host.textContent).toContain("42")
    expect(button("Try again")).toBeUndefined()
  })

  const windows = {
    "Draft a plan": [draftPlan, <DraftPlanDialog key="a" open tripId="trip-1" startDate={null} today={null} types={types} onClose={() => {}} onMade={async () => {}} />],
    "Suggest Ideas": [suggestIdeas, <SuggestIdeasDialog key="b" open tripId="trip-1" types={types} onClose={() => {}} onMade={async () => {}} />],
  } as const

  /** Draft a plan lists its days first (Travel features 9, part 155); this is its button to ask. */
  const askForPlan = () =>
    act(async () => [...document.body.querySelectorAll("button")].find((each) => /^Draft (\d+|1) days?$/.test(each.textContent ?? ""))?.click())

  it.each(["Draft a plan", "Suggest Ideas"] as const)("%s offers Try again only where it can help", async (name) => {
    const [ask, window] = windows[name]
    vi.mocked(ask).mockRejectedValueOnce(new Error(TRAVEL_ERRORS.draftNeedsDestination))
    draw(tripPage([]), window)
    await askForPlan()
    await settle()
    // A box to type it in, since Travel polish 5.
    expect(document.body.querySelector('input[placeholder="Kyoto, Japan"]')).not.toBeNull()
    expect(button("Try again")).toBeUndefined()
    act(() => root.render(null))
    vi.mocked(ask).mockRejectedValueOnce(new Error("Failed to fetch"))
    draw(tripPage([]), window)
    await askForPlan()
    await settle()
    expect(button("Try again")).toBeDefined()
  })

  function NewActivity() {
    return useNewActivity()("header", 1, <button type="button">Open it</button>)
  }

  it.each([
    [["opening hours", "website", "phone", "photo"], "Filled the name and place. Opening hours, website, phone and photo need a Google Maps key."],
    [["opening hours"], "Filled the name and place. Opening hours need a Google Maps key."],
    [[], null],
  ])("New activity from a Maps link says once what is missing: %j", async (missing, line) => {
    const openActivity = vi.fn()
    vi.mocked(makeActivityFromLink).mockResolvedValueOnce({ id: "new", title: "Fuunji", photo: false, missing })
    draw(tripPage([]), <NewActivity />, { openActivity })
    await click("Open it")
    type(field("Google Maps link"), "https://maps.app.goo.gl/AbC123")
    await click("Create activity")
    await settle()
    expect(openActivity).toHaveBeenCalledWith("new")
    expect(vi.mocked(showErrorToast).mock.calls).toEqual(line ? [[line]] : [])
  })
})

it("Fill in an activity's Place row says the same, once (part 11)", async () => {
  vi.mocked(fillActivityFromMapsLink).mockResolvedValueOnce({ title: "Fuunji", photo: true, missing: ["opening hours"], inPlaces: null })
  draw(tripPage([card("Tea")]), <ActivityDetails activity={card("Tea")} />)
  await act(async () => [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Place"))!.click())
  type(field("Google Maps link"), "https://maps.app.goo.gl/AbC123")
  await click("Fill")
  expect(vi.mocked(showErrorToast).mock.calls).toEqual([["Filled the name and place. Opening hours need a Google Maps key."]])
})

describe("the activity's details in the right panel and its ⋮ (task Misc 3)", () => {
  it("the ⋮ holds Add tips, Duplicate activity, Save to Places and Delete activity, and Delete bins the card", async () => {
    vi.mocked(binActivityList).mockResolvedValueOnce(undefined as never)
    draw(tripPage([card("Tea")]), <ActivityMenu activity={card("Tea")} onNotesChanged={() => {}} />)
    await click("More for this activity")
    const rows = [...document.body.querySelectorAll("[data-slot=popover-content] button")].map((each) => each.textContent)
    expect(rows).toEqual(["Add tips", "Duplicate activity", "Save to Places", "Delete activity"])
    await click("Delete activity")
    expect(binActivityList).toHaveBeenCalledWith(["Tea"])
  })

  it("the header's name saves on Enter, and an emptied name goes back to the saved one unsaved", async () => {
    draw(tripPage([card("Tea")]), <ActivityTitle activity={card("Tea")} />)
    const name = field("Name")
    type(name, "  Green   tea ")
    await act(async () => name.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    await act(async () => name.blur())
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "Tea", title: "Green tea" })
    vi.mocked(saveActivity).mockClear()
    await enter(field("Name"), "   ")
    expect(saveActivity).not.toHaveBeenCalled()
    expect(field("Name").value).toBe("Tea")
  })

  it("Must do is a tick box with no Yes or No beside it, and ticking it saves", async () => {
    draw(tripPage([card("Tea")]), <ActivityDetails activity={card("Tea")} />)
    const line = [...host.querySelectorAll("label")].find((each) => each.textContent?.includes("Must do"))!
    expect(line.textContent?.trim()).toBe("Must do")
    await act(async () => (line.querySelector("button[role=checkbox]") as HTMLButtonElement).click())
    expect(saveActivity).toHaveBeenCalledWith({ activityId: "Tea", mustDo: true })
  })

  it("with no signal the rows show what they hold and open nothing", () => {
    draw(tripPage([card("Tea", { costCents: 5000 })]), <ActivityDetails activity={card("Tea", { costCents: 5000 })} />, { readOnly: true })
    const cost = [...host.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Cost"))!
    expect(cost.textContent).toContain("¥50")
    expect(cost.disabled).toBe(true)
  })
})

describe("words and rules (parts 13, 14 and 15)", () => {
  it("an empty trip's right panel names the button on the board", () => {
    draw(tripPage([]), <ActivityPanel activityId={undefined} />)
    expect(host.textContent).toContain("Add an activity with + Add, then click it to see its details here.")
  })

  it("the calendar link's Copy stays Copy, and says when it couldn't", async () => {
    vi.mocked(getCalendarLink).mockResolvedValue({ url: "https://travel.test/c/1", webcalUrl: "webcal://travel.test/c/1" })
    const writeText = vi.fn(async () => {})
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    draw(tripPage([], { startDate: "2026-11-02" }), <CalendarLinkDialog open onClose={() => {}} />)
    await settle()
    const before = dialog()!.innerHTML
    await click("Copy")
    expect(writeText).toHaveBeenCalledWith("https://travel.test/c/1")
    expect(dialog()!.innerHTML).toBe(before)
    writeText.mockRejectedValueOnce(new Error("blocked"))
    await click("Copy")
    expect(showErrorToast).toHaveBeenCalledWith("The link couldn't be copied. Select it and copy it instead.")
  })

  const block = (View: typeof LinksBlockView, attrs: Record<string, unknown>) => {
    const updateAttributes = vi.fn()
    const props = { node: { attrs }, editor: { isEditable: true }, selected: false, updateAttributes, deleteNode: () => {} }
    draw(tripPage([]), <View {...(props as unknown as NodeViewProps)} />)
    return updateAttributes
  }
  const submit = (value: string) => {
    type(field("Web address"), value)
    return act(async () => field("Web address").closest("form")!.requestSubmit())
  }

  it("Image and Links take a bare address, and refuse a word", async () => {
    const image = block(ImageBlockView, { src: null })
    await submit("ramen")
    expect(image).not.toHaveBeenCalled()
    expect(showErrorToast).toHaveBeenCalledWith(TRAVEL_ERRORS.linkNotAddress)
    await submit("example.com/photo.jpg")
    expect(image).toHaveBeenCalledWith({ src: "https://example.com/photo.jpg", alt: "", credit: null })

    const links = block(LinksBlockView, { links: [] })
    await submit("ramen")
    expect(links).not.toHaveBeenCalled()
    await submit("http://example.com/menu#lunch")
    expect(links).toHaveBeenCalledWith({ links: [{ label: "", url: "https://example.com/menu#lunch" }] })
  })
})
