// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ActivityPhotosRow } from "@/components/travel/activity-photos-row"
import { CoverImage } from "@/components/travel/cover-image"
import type { BoardActions } from "@/components/travel/board-actions"
import { closedNewActivity } from "@/components/travel/board-test-support"
import { TripDayView } from "@/components/travel/trip-day-view"
import { TripListView } from "@/components/travel/trip-list-view"
import { TripDetailsPanel } from "@/components/travel/trip-details-panel"
import { BudgetMoney } from "@/components/travel/trip-budget-card"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { SideTogglesProvider } from "@/components/shared/three-panels"
import { TooltipProvider } from "@/components/ui/tooltip"
import { newTripNote } from "@/lib/api/travel/trip-notes"
import { saveTripEnd } from "@/lib/api/travel/days"
import { saveTrip, type Activity, type TripNote, type TripPage } from "@/lib/api/travel/trips"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"

vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => vi.fn() }))
vi.mock("@/lib/api/travel/services", () => ({
  loadTravelServices: vi.fn(async () => ({ google: false, unsplash: false, mapsKey: null })),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({
  copyNote: vi.fn(),
  newTripNote: vi.fn(async () => ({ id: "new" })),
  pinNote: vi.fn(),
  removeNote: vi.fn(),
  saveNote: vi.fn(),
}))
vi.mock("@/lib/api/travel/trips", () => ({ saveTrip: vi.fn(async () => undefined), saveActivity: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/travel/days", () => ({ saveTripEnd: vi.fn(async () => undefined) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(() => "toast-1"), dismiss: vi.fn() } }))

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

// jsdom measures no text, and the editor measures the cursor to scroll to it; an empty answer stands in.
const noRects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList
Range.prototype.getClientRects = noRects
Range.prototype.getBoundingClientRect = () => new DOMRect()
Object.assign(Text.prototype, { getClientRects: noRects, getBoundingClientRect: () => new DOMRect() })

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.scrollIntoView = vi.fn()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ""
  window.localStorage.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

const card = (patch: Partial<Activity> = {}) =>
  ({ id: "a1", tripId: "trip-1", day: 1, position: 0, title: "Tea", typeId: null, costCents: null, photoUrl: null, done: false, ...patch }) as Activity

const note = (id: string, text: string): TripNote => ({
  id,
  body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }),
  pinned: false,
  createdAt: "2099-01-01T00:00:00.000Z",
  updatedAt: "2099-01-01T00:00:00.000Z",
})

function tripPage(trip: Partial<TripPage["trip"]> = {}, patch: Partial<TripPage> = {}) {
  return {
    trip: {
      id: "trip-1", name: "Tokyo", destination: "Tokyo", days: 3, startDate: null, currency: "JPY", timeZone: null,
      budgetCents: null, status: "planning", coverUrl: null, coverCredit: null, coverImages: [], dayInfo: [],
      description: "", descriptionLocked: false, travelMode: "walk", tags: [], isSample: false, archived: false,
      hasCalendarLink: false, ...trip,
    },
    activities: [], types, notes: [], binCount: 0, views: [], photos: [], beenHere: [], savedIds: [], ...patch,
  } as TripPage
}

function draw(page: TripPage, children: React.ReactNode, patch: Partial<TripContextValue> = {}) {
  const value: TripContextValue = {
    page, typesById: new Map(types.map((type) => [type.id, type])), refresh: async () => {}, openActivity: () => {},
    openActivityId: undefined, readOnly: false, weather: { forecast: [], typical: [], holidays: [] },
    openTripNote: () => {}, noteRequest: null, ...patch,
  }
  act(() => root.render(<TooltipProvider><TripProvider value={value}>{children}</TripProvider></TooltipProvider>))
}

const button = (words: string) =>
  [...document.body.querySelectorAll("button")].find((each) => each.textContent?.trim() === words || each.getAttribute("aria-label") === words)

describe("the trip's left panel (part 1)", () => {
  it("starts with the collapse icon, with no way back to Trips and no note icon", async () => {
    const left = vi.fn()
    draw(
      tripPage(),
      <SideTogglesProvider value={{ left, right: () => {}, leftCollapsed: false, rightCollapsed: false }}>
        <TripDetailsPanel />
      </SideTogglesProvider>
    )
    await settle()
    const header = host.querySelector('[data-slot="dashboard-card-header"]')!
    expect([...header.querySelectorAll("button, a")].map((each) => each.getAttribute("aria-label"))).toEqual([
      "Hide the trip details",
      "Trip settings",
    ])
    act(() => button("Hide the trip details")!.click())
    expect(left).toHaveBeenCalledOnce()
  })
})

describe("the Notes block (part 2)", () => {
  const withBlock = JSON.stringify({ type: "doc", content: [{ type: "noteNotes" }] })

  it("goes in with / and once only, and a new note made in it opens", async () => {
    const openTripNote = vi.fn()
    draw(tripPage(), <TripDetailsPanel />, { openTripNote })
    await settle()
    const editor = host.querySelector<HTMLElement & { editor: Editor }>(".tiptap")!.editor
    for (let time = 0; time < 2; time += 1) {
      act(() => void editor.chain().focus().insertContent("/notes").run())
      await settle()
      act(() => void editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })))
      await settle()
    }
    expect(host.querySelectorAll('[data-page-block="noteNotes"]')).toHaveLength(1)
    await act(async () => button("Add a note")!.click())
    await settle()
    expect(newTripNote).toHaveBeenCalledWith("trip-1")
    expect(openTripNote).toHaveBeenCalledWith("new", { fresh: true })
    await settle(800)
    expect(saveTrip).toHaveBeenLastCalledWith(expect.objectContaining({ description: expect.stringContaining('{"type":"noteNotes"}') }))
  })

  it("lists the notes while the description is locked, and an open note goes back to them", async () => {
    const page = tripPage({ description: withBlock, descriptionLocked: true }, { notes: [note("n1", "Ramen list")] })
    const openTripNote = vi.fn()
    draw(page, <TripDetailsPanel />, { openTripNote })
    await settle()
    act(() => host.querySelector<HTMLButtonElement>("[data-note-id]")!.click())
    expect(openTripNote).toHaveBeenCalledWith("n1")
    draw(page, <TripDetailsPanel />, { noteRequest: { noteId: "n1", at: 1 } })
    await settle()
    expect(host.querySelector("[data-note-id]")).toBeNull()
    expect(host.textContent).toContain("Ramen list")
    // Marked as a side panel's body, so a Budget block in the note looks as it does in the description.
    expect(host.querySelector("[data-side-panel-body] [data-notes-editor]")).not.toBeNull()
    act(() => button("Back to notes")!.click())
    await settle()
    expect(host.querySelector("[data-note-id]")).not.toBeNull()
  })

  it("has the standard block's ⋮, which moves and deletes it, and none while the description is locked", async () => {
    const blocks = () => [...host.querySelectorAll("[data-page-block]")].map((each) => each.getAttribute("data-page-block")).filter((kind) => kind !== "notePlaces")
    const both = JSON.stringify({ type: "doc", content: [{ type: "noteBudget" }, { type: "noteNotes" }] })
    const pick = async (row: string) => {
      const more = button("More for Notes")!
      await act(async () => void more.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })))
      await settle()
      await act(async () => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((each) => each.textContent === row)!.click())
      await settle()
    }
    draw(tripPage({ description: both }), <TripDetailsPanel />)
    await settle()
    expect(blocks()).toEqual(["noteBudget", "noteNotes"])
    await pick("Move up")
    expect(blocks()).toEqual(["noteNotes", "noteBudget"])
    await pick("Delete block")
    expect(blocks()).toEqual(["noteBudget"])
    draw(tripPage({ description: both, descriptionLocked: true }), <TripDetailsPanel />)
    await settle()
    expect(blocks()).toEqual(["noteBudget", "noteNotes"])
    expect(button("More for Notes")).toBeUndefined()
  })

  it("is not put on a trip by itself, and a note still opens there", async () => {
    draw(tripPage({}, { notes: [note("n1", "Ramen list")] }), <TripDetailsPanel />, { noteRequest: { noteId: "n1", at: 1 } })
    await settle()
    expect(host.textContent).toContain("Ramen list")
    act(() => button("Back to description")!.click())
    await settle()
    expect(host.textContent).not.toContain("Ramen list")
    expect(host.querySelector(".tiptap")).not.toBeNull()
  })
})

describe("the trip's cover (part 3)", () => {
  it("is the standard tiles: None, Sky, the trip's own pictures and +", async () => {
    const photo = "https://images.unsplash.com/photo-1"
    draw(tripPage({ coverUrl: photo }), <TripDetailsPanel />)
    await act(async () => button("Trip settings")!.click())
    await settle()
    const row = [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("Cover photo"))!
    expect(row.textContent).toContain("Picture")
    await act(async () => row.click())
    await settle()
    const tiles = document.body.querySelector('[role="radiogroup"][aria-label="Cover photo"]')!
    expect(tiles.querySelector(`img[src="${photo}"]`)).not.toBeNull()
    expect(tiles.querySelector('[aria-label="Add a picture"]')).not.toBeNull()
    const sky = [...tiles.querySelectorAll<HTMLElement>("[aria-label]")].find((each) => each.getAttribute("aria-label")!.startsWith("Sky"))!
    await act(async () => sky.click())
    expect(saveTrip).toHaveBeenCalledWith({ tripId: "trip-1", coverUrl: "sky", coverImages: [photo] })
  })

  it("draws the sky wherever a trip's cover shows, never as a picture to load", async () => {
    act(() => root.render(<CoverImage url="sky" className="absolute size-7" fallback={<i>plane</i>} />))
    await settle()
    expect(host.querySelector("svg[data-phase]")).not.toBeNull()
    expect(host.querySelector("img, i")).toBeNull()
  })
})

describe("the photo's ring (part 4, and task Misc 3)", () => {
  it("shows for the keyboard only, inside the photo and over the picture, with no black edge on the card's picture", async () => {
    const activity = card({ photoUrl: "https://images.example.org/a.jpg" })
    draw(tripPage({}, { activities: [activity] }), <ActivityPhotosRow activity={activity} />)
    await settle()
    const ring = host.querySelector("[data-photo-ring]")!
    expect(ring.className).toContain("group-focus-visible/thumb:ring-inset")
    expect(ring.className).not.toContain("ring-primary")
    expect(ring.previousElementSibling?.tagName).toBe("IMG")
    expect(ring.parentElement!.className).not.toMatch(/(^| )ring-/)
  })
})

describe("the Budget block's lines (part 14)", () => {
  const page = tripPage({}, { activities: [card({ costCents: 500 }), card({ id: "a2", typeId: "type-food", costCents: 900, day: 2 })] })

  it("show their cards on the trip page", () => {
    const showCosts = { type: vi.fn(), day: vi.fn() }
    draw(page, <BudgetMoney />, { showCosts })
    const dayLine = [...host.querySelectorAll("dt button")].find((each) => each.textContent?.startsWith("Day 2")) as HTMLElement
    act(() => dayLine.click())
    expect(showCosts.day).toHaveBeenCalledWith(2)
  })

  it("are plain words where there is no board", () => {
    draw(page, <BudgetMoney />)
    expect(host.querySelector("dt")).not.toBeNull()
    expect(host.querySelector("dt button")).toBeNull()
  })
})

describe("Set the end date (part 13)", () => {
  const openEnd = async (trip: Partial<TripPage["trip"]>, activities: Activity[] = []) => {
    draw(tripPage(trip, { activities }), <TripDetailsPanel />)
    await act(async () => button("Trip settings")!.click())
    await settle()
    const row = [...document.body.querySelectorAll("button")].find((each) => each.textContent?.startsWith("End date"))
    if (row) await act(async () => row.click())
    await settle()
    return row
  }
  const pick = async (date: string) => {
    const day = document.body.querySelector<HTMLElement>(`[data-day="${date}"]`)!
    await act(async () => (day.matches("button") ? day : day.querySelector("button")!).click())
    await settle()
  }

  it("has no row on a trip with no dates", async () => {
    expect(await openEnd({})).toBeUndefined()
  })

  it("adds days in one pick, and never offers a day before the start", async () => {
    const row = await openEnd({ startDate: "2099-03-02", days: 5 })
    expect(row!.textContent).toContain("6 Mar 2099")
    expect(document.body.querySelector('[data-day="2099-03-01"]')?.getAttribute("data-disabled")).toBe("true")
    await pick("2099-03-10")
    expect(saveTripEnd).toHaveBeenCalledWith("trip-1", "2099-03-10", "ideas")
    expect(document.body.querySelector('[role="dialog"]')?.textContent ?? "").not.toContain("End the trip on")
  })

  it("asks first about the cards on the days that go", async () => {
    await openEnd({ startDate: "2099-03-02", days: 9 }, [card({ day: 5 }), card({ id: "a2", day: 6 }), card({ id: "a3", day: 9 })])
    await pick("2099-03-06")
    expect(saveTripEnd).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("End the trip on 6 Mar 2099?")
    expect(document.body.textContent).toContain("Days 6 to 9 come off the end, with 2 activities on them.")
    await act(async () => button("Delete them")!.click())
    expect(saveTripEnd).toHaveBeenCalledWith("trip-1", "2099-03-06", "bin")
  })
})

describe("dragging rows on the List (part 6)", () => {
  const moveTo = vi.fn(async () => true)
  const rows = [card({ id: "A" }), card({ id: "B", position: 1 }), card({ id: "C", position: 2 }), card({ id: "D", day: 2 })]
  const fire = (target: EventTarget, name: string, y: number) =>
    act(async () => {
      const event = new MouseEvent(`pointer${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: 5, clientY: y })
      Object.assign(event, { isPrimary: true, pointerId: 1, pointerType: "mouse" })
      target.dispatchEvent(event)
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  /** Rows stand 40px apart down the page, headings included. */
  async function drag(id: string, over: string, ticked: string[] = []) {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    draw(
      tripPage({ days: 2 }, { activities: rows }),
      <TripListView sort="order" direction="asc" onSort={() => {}} jump={null}
        activities={rows} newActivity={closedNewActivity} actions={{ moveTo, busy: false } as unknown as BoardActions} selecting
        selected={new Set(ticked)} onToggleSelected={() => {}} onSelectMany={() => {}}
      />
    )
    const all = [...host.querySelectorAll("tbody tr")]
    const top = (row: Element) => all.indexOf(row) * 40
    let held = 0
    const spy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const row = this.closest("tbody tr")
      return new DOMRect(0, row ? top(row) : held, 400, 40)
    })
    const at = (name: string) => top(host.querySelector(`[data-activity-id="${name}"]`)!)
    held = at(id)
    await fire(host.querySelector(`[data-activity-id="${id}"] [aria-label^="Drag"]`)!, "down", at(id) + 20)
    await fire(document, "move", at(id) + 26)
    await fire(document, "move", at(over) + 21)
    await fire(document, "move", at(over) + 20)
    await fire(document, "up", at(over) + 20)
    await settle(60)
    spy.mockRestore()
  }

  it("lands a row dragged down where it was let go, and leaves one dropped on itself alone", async () => {
    await drag("A", "C")
    expect(moveTo).toHaveBeenCalledWith(rows[0], 1, ["B", "C", "A"], ["A"])
    moveTo.mockClear()
    await drag("B", "B")
    expect(moveTo).not.toHaveBeenCalled()
  })

  it("takes every ticked row with a ticked one", async () => {
    await drag("B", "D", ["A", "B"])
    expect(moveTo).toHaveBeenCalledWith(rows[1], 2, ["B", "D"], ["A", "B"])
  })
})

describe("One day by the hour (part 9)", () => {
  // An hour is 56px tall. The hours start at 8:00 AM, at the top of the page here, with the strip over them.
  const setField = vi.fn(() => new Promise<boolean>(() => {}))
  const cards = [
    card({ id: "Tea", title: "Tea", startTime: "09:00", durationMinutes: 60 }),
    card({ id: "Walk", title: "Walk", position: 1, startTime: null, dayPart: "morning" }),
    card({ id: "Hotel", title: "Hotel", position: 2, startTime: "15:00", nights: 2 }),
    card({ id: "Other day", title: "Other day", day: 2, startTime: "10:00" }),
  ]
  function open(patch: Partial<TripContextValue> = {}, onDay = vi.fn()) {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const block = this.closest<HTMLElement>("[data-activity-id]")
      if (block) return new DOMRect(64, parseFloat(block.style.top), 300, parseFloat(block.style.height))
      // The card lifted out of the strip, and its copy under the pointer, start at the top.
      if (this.closest("li") || this.hasAttribute("data-dnd-overlay") || (this as HTMLElement).style.position === "fixed") return new DOMRect(64, 0, 100, 20)
      return new DOMRect(0, 0, 400, 1344)
    })
    draw(
      tripPage({}, { activities: cards }),
      <TripDayView activities={cards} day={1} onDay={onDay} actions={{ setField } as unknown as BoardActions} />,
      patch
    )
  }
  afterEach(() => vi.restoreAllMocks())
  const fire = (target: EventTarget, name: string, y: number) =>
    act(async () => {
      target.dispatchEvent(new MouseEvent(`mouse${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: 80, clientY: y }))
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  async function drag(from: Element, by: number) {
    await fire(from, "down", 5)
    await fire(document, "move", 20)
    await fire(document, "move", 5 + by)
    await fire(document, "up", 5 + by)
    await settle(60)
  }
  const block = (id: string) => host.querySelector<HTMLElement>(`[data-activity-id="${id}"]`)

  it("draws the day's timed cards among the hours, and the rest in the strip", () => {
    open()
    expect([...host.querySelectorAll("[data-activity-id]")].map((each) => each.getAttribute("data-activity-id"))).toEqual(["Tea"])
    expect([block("Tea")!.style.top, block("Tea")!.style.height]).toEqual(["56px", "56px"])
    // The strip starts with what it is (Travel polish 4, part 24).
    expect([...host.querySelectorAll("li")].map((each) => each.textContent)).toEqual([
      "No time yet.\u00a0Drag one onto the hours.",
      "WalkMorning",
      "Hotel3:00 PM · 2 nights",
    ])
  })

  it("drags a 9:00 card to 10:30, holding it there while it saves", async () => {
    open()
    await drag(block("Tea")!.querySelector("button")!, 84)
    expect(setField).toHaveBeenCalledWith(cards[0], { startTime: "10:30" })
    expect(block("Tea")!.style.top).toBe("140px")
    expect(block("Tea")!.textContent).toContain("10:30 AM to 11:30 AM")
  })

  it("stretches a card to two hours by its bottom edge", async () => {
    open()
    await drag(block("Tea")!.querySelector("[data-stretch]")!, 56)
    expect(setField).toHaveBeenCalledWith(cards[0], { startTime: "09:00", durationMinutes: 120 })
    expect(block("Tea")!.style.height).toBe("112px")
  })

  it("gives a card dragged down from the strip the time it lands on", async () => {
    open()
    await drag(host.querySelector("li button")!, 56 * 8)
    expect(setField).toHaveBeenCalledWith(cards[1], { startTime: "16:00" })
    expect(block("Walk")).not.toBeNull()
  })

  it("leaves a card let go over the strip without a time", async () => {
    open()
    const rects = vi.mocked(Element.prototype.getBoundingClientRect)
    const before = rects.getMockImplementation()!
    // The hours in view start 100px down, under the strip.
    rects.mockImplementation(function (this: Element) {
      return this.hasAttribute("data-radix-scroll-area-viewport") ? new DOMRect(0, 100, 400, 600) : before.call(this)
    })
    await drag(host.querySelector("li button")!, 40)
    expect(setField).not.toHaveBeenCalled()
  })

  it("still opens a card with no signal, but never drags it, and steps between days", async () => {
    const openActivity = vi.fn()
    const onDay = vi.fn()
    open({ readOnly: true, openActivity }, onDay)
    expect(host.querySelector("[data-stretch]")).toBeNull()
    await drag(block("Tea")!.querySelector("button")!, 84)
    expect(setField).not.toHaveBeenCalled()
    act(() => block("Tea")!.querySelector("button")!.click())
    expect(openActivity).toHaveBeenCalledWith("Tea")
    expect(button("Day before")!.disabled).toBe(true)
    act(() => button("Day after")!.click())
    expect(onDay).toHaveBeenCalledWith(2)
  })
})
