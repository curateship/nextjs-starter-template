import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { vi } from "vitest"

import { SchedulePanel } from "@/components/travel/schedule-panel"
import { TripProvider, useTrip, type TripContextValue, type TripList } from "@/components/travel/trip-context"
import { TripPlacePanel } from "@/components/travel/trip-place-panel"
import { TripPlacesPanel } from "@/components/travel/trip-places-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { Activity, TripPage } from "@/lib/api/travel/trips"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { newRule, repeatRuleSchema, type RepeatRule } from "@/lib/travel/repeat-rules"
import { NEW_REPEAT, type Repeat, type RepeatDayRow } from "@/lib/travel/repeats"
import { readList } from "@/lib/travel/place-lists"
import { NO_LIST, type TripSearch } from "@/lib/travel/trip-search"

/**
 * A trip's middle panel for the tests of Travel features 9, drawn with no
 * server. Each test file mocks the server functions itself, since `vi.mock`
 * only reaches the file it is written in and what that file imports.
 *
 * Columns stand side by side 268px apart. Every line in one, a card, a
 * heading or a time, is 30px tall and starts 60px down, so a test can point at any of them. So is every row of the List.
 */

export const screenIs = { phone: false }
export const scrollTo = vi.fn()
let host: HTMLDivElement
let root: Root
let lifted = new DOMRect()

const LINES = "li[data-activity-id], [data-time]"
/** The headings of a day's parts, and the lines that stand for several of its times. */
const FOLDS = `[data-day-part], button[aria-label*="'s times from"]`

export function startPanel() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  screenIs.phone = false
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal("IntersectionObserver", class { observe() {} unobserve() {} disconnect() {} })
  Object.assign(Element.prototype, {
    scrollTo,
    scrollIntoView: () => {},
    hasPointerCapture: () => false,
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
  })
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("[data-day-column]")
    // The List's rows stand under each other, each as tall as a card.
    const row = this.closest("tbody tr")
    if (row) return new DOMRect(0, 60 + [...host.querySelectorAll("tbody tr")].indexOf(row) * 30, 900, 30)
    if (!column) return this.matches("[data-radix-scroll-area-viewport]") ? new DOMRect(0, 0, 1400, 900) : lifted
    const x = [...host.querySelectorAll("[data-day-column]")].indexOf(column) * 268
    const lines = [...column.querySelectorAll(`${LINES}, ${FOLDS}`)]
    if (this === column) return new DOMRect(x, 0, 256, 60 + lines.length * 30)
    const line = this.closest(`${LINES}, ${FOLDS}`)
    return line ? new DOMRect(x, 60 + lines.indexOf(line) * 30, 256, 30) : new DOMRect(x, 0, 256, 30)
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
}

export function stopPanel() {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
  window.localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.clearAllMocks()
}

/** As a reload does: everything drawn goes, and what this browser remembers stays. */
export function reload() {
  act(() => root.unmount())
  root = createRoot(host)
}

export const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))

export const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

export function card(title: string, day: number | null, patch: Partial<Activity> = {}): Activity {
  return {
    id: title, tripId: "trip-1", day, position: 0, title, typeId: "type-sight", startTime: null, dayPart: null, durationMinutes: null, nights: null,
    place: null, openingHours: null, website: null, menuUrl: null, phone: null, notes: "", costCents: null, done: false, rating: null, goAgain: false,
    mustDo: false, locked: false, overlapOk: null, photoUrl: null, photoCredit: null, updatedAt: "2099-01-01T00:00:00.000Z", ...patch,
  } as Activity
}

/** A daily repeat at 1:00 PM for two hours, unless told otherwise. */
export function repeat(title: string, rule: Partial<RepeatRule> = {}, patch: Partial<Repeat> = {}): Repeat {
  const times = { startTime: "13:00", durationMinutes: 120 }
  return { ...NEW_REPEAT, id: title, seriesId: title, title, typeId: "type-work", rule: repeatRuleSchema.parse(newRule(times, rule)), photos: [], days: [], ...patch }
}

/** What one day of a repeat has of its own. */
export const repeatDay = (day: number, patch: Partial<RepeatDayRow> = {}): RepeatDayRow => ({
  day, slot: 0, added: false, shown: false, skip: null, rain: null, ownTime: null, done: false, notes: "", ticks: null, overlapOk: null, ...patch,
})

export type PanelOptions = {
  trip?: Partial<TripPage["trip"]>
  page?: Partial<TripPage>
  search?: TripSearch
  value?: Partial<TripContextValue>
}

/** The middle panel with its address held here, as the trip page holds it, or another part of the page. Every opened activity goes in `opened`. */
export function openPanel(cards: Activity[], { trip, page, search, value }: PanelOptions = {}, drawn?: React.ReactNode) {
  const now = { search: search ?? {}, opened: [] as string[] }
  function Held() {
    const [address, setAddress] = React.useState<TripSearch>({ view: "board", ...search })
    React.useLayoutEffect(() => {
      now.search = address
    }, [address])
    const [held] = React.useState(
      () =>
        ({
          trip: { id: "trip-1", name: "Kyoto", destination: "Kyoto", days: 3, startDate: null, currency: "JPY", timeZone: null, budgetCents: null, dayInfo: [], travelMode: "walk", status: "planning", tags: [], coverUrl: null, coverImages: [], repeatsOnPhone: true, phoneTypesOff: [], ...trip },
          activities: cards, types, notes: [], photos: [], beenHere: [], savedIds: [], views: [], binCount: 0, ...page,
        }) as unknown as TripPage
    )
    const context: TripContextValue = {
      page: held,
      typesById: new Map(types.map((type) => [type.id, type])),
      refresh: async () => {},
      openActivity: (id) => void now.opened.push(id),
      openActivityId: undefined,
      landOn: null,
      readOnly: false,
      weather: { forecast: [], typical: [], holidays: [] } as unknown as TripContextValue["weather"],
      openTripNote: () => {},
      noteRequest: null,
      ...value,
    }
    return (
      <TooltipProvider>
        <TripProvider value={context}>
          {drawn ?? <SchedulePanel search={address} onSearch={(patch) => setAddress((was) => ({ ...was, ...patch }))} />}
        </TripProvider>
      </TooltipProvider>
    )
  }
  act(() => root.render(<Held />))
  return now
}

export const panel = () => host

/**
 * A trip's list of places, in the middle and on the right, with its part of
 * the address held here (Travel features 11, stage 4). `now.list` is what the
 * address says.
 */
export function openList(cards: Activity[], start: TripSearch, { value, ...options }: PanelOptions = {}) {
  const now = { list: start }
  function Held() {
    const [list, setList] = React.useState(start)
    React.useLayoutEffect(() => {
      now.list = list
    }, [list])
    const change = (patch: Partial<TripSearch>) => setList((was) => ({ ...was, ...patch }))
    const held: TripList = {
      key: readList(list.list, types),
      q: list.listQ ?? "",
      city: list.listCity,
      open: list.listOpen,
      show: (key, q, open) => change(key === null ? NO_LIST : { list: key, listQ: q, listOpen: open }),
      change,
    }
    const was = useTrip()
    return (
      <TripProvider value={{ ...was, list: held, openActivity: (id) => change({ listOpen: id }), openActivityId: list.listOpen, ...value }}>
        <TripPlacesPanel />
        <aside>
          <TripPlacePanel />
        </aside>
      </TripProvider>
    )
  }
  openPanel(cards, { ...options, value }, <Held />)
  return now
}
export const button = (name: string, within: ParentNode = document.body) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
export async function click(name: string, within?: ParentNode) {
  await act(async () => button(name, within)!.click())
  await settle()
}
export const column = (day: number | "ideas") => host.querySelector<HTMLElement>(`[data-day-column="${day === "ideas" ? day : `day-${day}`}"]`)!
/** A day from the top: its cards by name, its times as they read. */
export const lines = (day: number | "ideas") =>
  [...column(day).querySelectorAll<HTMLElement>(LINES)].map((each) => each.dataset.activityId ?? each.textContent)
/** The same, with the parts' headings and the lines that stand for several times. */
export const rows = (day: number) =>
  [...column(day).querySelectorAll<HTMLElement>(`${LINES}, ${FOLDS}`)].map((each) => each.dataset.activityId ?? each.textContent)
export const timeRow = (day: number, time: string) =>
  [...column(day).querySelectorAll<HTMLElement>("[data-time]")].find((each) => each.textContent === time)!
export const cardRow = (id: string) => host.querySelector<HTMLElement>(`li[data-activity-id="${id}"] button`)!

/** The dropdown a clicked time opens (Travel features 11, part 5). */
export const choices = () => document.body.querySelector<HTMLElement>('[data-slot="popover-content"][aria-label^="Day "]') ?? undefined
/** Clicks a time, or the line of free time given, and opens Add a new one on it. */
export async function addNewOn(time: HTMLElement) {
  await act(async () => time.click())
  await settle()
  await click("Add a new one", choices())
}
/** Add a new one's boxes by the end of their id: "name", "type" or "nights". */
export const newField = (name: string) => document.body.querySelector<HTMLInputElement>(`form[aria-label="Add a new one"] [id$="-${name}"]`) ?? undefined
/** Sends Add a new one as Enter in its Name does. */
export const sendNew = async () => {
  await act(async () => newField("name")!.form!.requestSubmit())
  await settle(40)
}
/** One of New activity's boxes by the end of its id: "title", "time" or "length". */
export const formField = (name: string) => document.body.querySelector<HTMLInputElement>(`form[aria-label="New activity"] [id$="-${name}"]`)!
export async function type(input: HTMLInputElement, text: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}
export const press = (target: Element, key: string) =>
  act(async () => void target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })))

const point = (target: EventTarget, name: string, x: number, y: number) =>
  act(async () => {
    const event = new MouseEvent(`pointer${name}`, { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x, clientY: y })
    Object.assign(event, { isPrimary: true, pointerId: 1, pointerType: "mouse" })
    target.dispatchEvent(event)
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

/** Holds something with the mouse and lets it go at a spot, which `over` gives once the drag has begun. */
export async function drag(from: Element, over: () => { x: number; y: number }, during?: () => void) {
  const at = from.getBoundingClientRect()
  lifted = at
  await point(from, "down", at.x + 5, at.y + 5)
  await point(document, "move", at.x + 20, at.y + 5)
  const to = over()
  await point(document, "move", to.x, to.y)
  await point(document, "move", to.x + 1, to.y)
  during?.()
  await point(document, "up", to.x + 1, to.y)
  // dnd-kit swallows clicks for 50ms after a drop.
  await settle(60)
}

/** One step of the mouse pulling the edge of a day or a card. A line of a day is 30px here. */
export const pointerY = (target: EventTarget, name: string, y: number) =>
  act(async () => void target.dispatchEvent(Object.assign(new MouseEvent(`pointer${name}`, { bubbles: true, button: 0, clientX: 9, clientY: y }), { pointerType: "mouse" })))

/** The middle of a line on screen. */
export const middle = (line: Element) => {
  const { x, y, width, height } = line.getBoundingClientRect()
  return { x: x + width / 2, y: y + height / 2 }
}
