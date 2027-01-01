// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ loadEventForEdit: vi.fn(), saveEvent: vi.fn(), setEventSchedule: vi.fn() }))
vi.mock("@/lib/api/events/events", () => ({ ...api, getEventErrorMessage: (error: Error) => error.message }))
const festivalApi = vi.hoisted(() => ({ joinFestival: vi.fn(), leaveFestival: vi.fn() }))
vi.mock("@/lib/api/events/festivals", () => ({ ...festivalApi, getFestivalErrorMessage: (error: Error) => error.message }))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/posts/post-editor", () => ({ PostEditor: () => null }))
vi.mock("@/components/shared/image-upload", () => ({ ImageUpload: () => null }))
vi.mock("@/components/events/event-sign-ups-card", async () => {
  const { Input } = await import("@/components/ui/input")
  return {
    EventSignUpsFields: ({ seats, onSeatsChange }: { seats: string; onSeatsChange?: (seats: string) => void }) => (
      <Input id="event-seats" value={seats} onChange={(event) => onSeatsChange?.(event.target.value)} />
    ),
  }
})

import { EventRecord } from "@/components/events/events-dashboard/event-record"
import { recordWorkForTests } from "@/components/shared/three-panel/record-work-for-tests"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The open event: its red words lead to the box, and moving it asks first (task polish/38, Parts 4, 14 and 31). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const person = (name: string) => ({ id: name, name, email: `${name}@example.com`, answer: "", createdAt: new Date() })

function record(changes: object = {}, more: object = {}) {
  return {
    event: {
      id: "e1",
      title: "Park concert",
      slug: "park-concert",
      summary: "",
      coverImage: "",
      status: "published",
      scheduleStatus: "scheduled",
      visibility: "public",
      featured: false,
      ticketsUrl: "",
      startDate: "2099-06-05",
      startTime: "19:00",
      endDate: null,
      endTime: null,
      listingId: null,
      placeName: "",
      placeAddress: "",
      locatedFor: "",
      position: null,
      repeat: null,
      takesSignUps: true,
      seats: null,
      signUpsCloseHours: null,
      signUpQuestion: "",
      signUpQuestionRequired: false,
      body: { type: "doc", content: [] },
      createdAt: new Date("2099-05-01T12:00:00Z"),
      updatedAt: new Date("2099-05-01T12:00:00Z"),
      ...changes,
    },
    categoryIds: [],
    listings: [],
    series: { main: null, dates: [], today: "2099-06-01" },
    placeListing: null,
    canLocate: false,
    paidSpot: null,
    signUps: [person("ana"), person("ben")],
    waitingList: [person("cat")],
    customSections: [],
    customValues: {},
    festivals: { choices: [], festivalId: null, dates: {} },
    people: [],
    timeZone: "America/Toronto",
    ...more,
  }
}

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  // Noon in Toronto on 1 June 2099.
  vi.useFakeTimers({ now: new Date("2099-06-01T16:00:00Z") })
  vi.clearAllMocks()
  window.localStorage.clear()
  api.saveEvent.mockResolvedValue({ event: { slug: "park-concert" }, keptDates: [], keptForSignUps: [], keptForFestivals: [] })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

async function open(data: object) {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <EventRecord
          eventId="e1"
          title="Park concert"
          read={async () => data as never}
          categories={[]}
          work={recordWorkForTests()}
          actionsOf={() => []}
          onSaved={() => undefined}
          onGone={() => undefined}
          onOpenEvent={() => undefined}
        />
      </TooltipProvider>
    )
  )
}
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const buttons = () => [...document.querySelectorAll("button")]
const button = (name: string) =>
  buttons().filter((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name).at(-1)!
const wait = (ms = 1000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
async function click(target: HTMLElement) {
  await act(async () => target.click())
  await wait(20)
}
const type = (id: string, words: string) =>
  act(async () => {
    box(id).focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), words)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (id: string) => act(async () => box(id).blur())
/** A line of Details, by its name. */
const line = (label: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=property-rows] button")].find((each) => each.textContent?.startsWith(label))!
const openLine = (label: string) => click(line(label))
const dialog = () => document.querySelector<HTMLElement>("[role=dialog] h2")?.closest<HTMLElement>("[role=dialog]") ?? null
const lastSave = () => api.saveEvent.mock.lastCall?.[0]

it("opens the title's box from the red words", async () => {
  await open(record())
  const titleBox = () => document.querySelector<HTMLInputElement>("[role=dialog] input")
  await openLine("Name")
  await type(titleBox()!.id, "")
  await openLine("Name")
  await wait(300)
  expect(titleBox()).toBeNull()
  expect(line("Changes").textContent).toContain("Give it a title to save")
  await openLine("Changes")
  expect(document.activeElement).toBe(titleBox())
})

it("asks before a new time moves people, and emails them only with the tick on", async () => {
  await open(record())
  await openLine("Starts")
  // 19:00 to 20:30, by way of 02:00.
  for (const passing of ["02:00", "20:00", "20:30"]) {
    await type("event-start-time", passing)
    await wait()
  }
  expect(api.saveEvent).not.toHaveBeenCalled()
  expect(dialog()).toBeNull()
  await leave("event-start-time")
  await wait(20)
  expect(dialog()!.textContent).toContain("Move Park concert?")
  expect(dialog()!.textContent).toContain("Email the 2 people signed up and the 1 on the waiting list")
  await wait()
  expect(api.saveEvent).not.toHaveBeenCalled()

  await click(button("Move it"))
  await wait()
  expect(api.saveEvent).toHaveBeenCalledTimes(1)
  expect(lastSave()).toMatchObject({
    when: { startDate: "2099-06-05", startTime: "20:30" },
    tellMovedTo: { startDate: "2099-06-05", startTime: "20:30" },
  })
})

it("fixes a typo in the time with the tick off, and tells nobody", async () => {
  await open(record())
  await openLine("Starts")
  await type("event-start-time", "19:05")
  await leave("event-start-time")
  await wait(20)
  await click(document.getElementById("event-move-tell")!)
  expect(dialog()!.textContent).toContain("Nobody is told that it moved.")
  await click(button("Move it"))
  await wait()
  expect(lastSave()).toMatchObject({ when: { startTime: "19:05" }, tellMovedTo: null })
})

it("puts the old time back on Cancel, and saves nothing", async () => {
  await open(record())
  await openLine("Starts")
  await type("event-start-time", "20:30")
  await leave("event-start-time")
  await wait(20)
  await click(button("Cancel"))
  await wait()
  expect(api.saveEvent).not.toHaveBeenCalled()
  await wait(300)
  expect(line("Starts").textContent).toContain("7:00 PM")
})

it("asks when the box closes on a time still being typed", async () => {
  await open(record())
  await openLine("Starts")
  await type("event-start-time", "20:30")
  await openLine("Starts")
  await wait(300)
  expect(dialog()!.textContent).toContain("Move Park concert?")
})

it("moves with no question when nobody is on the list, when it is off, and to a time that has gone", async () => {
  await open(record({}, { signUps: [], waitingList: [] }))
  await openLine("Starts")
  await type("event-start-time", "20:30")
  await leave("event-start-time")
  await wait()
  expect(dialog()).toBeNull()
  expect(lastSave()).toMatchObject({ when: { startTime: "20:30" }, tellMovedTo: null })

  await act(async () => root.unmount())
  root = createRoot(host)
  await open(record({ startDate: "2099-06-01", startTime: "13:00" }))
  await openLine("Starts")
  await type("event-start-time", "09:00")
  await leave("event-start-time")
  await wait()
  expect(dialog()).toBeNull()
  expect(lastSave()).toMatchObject({ when: { startDate: "2099-06-01", startTime: "09:00" }, tellMovedTo: null })
})

it("leaves the start time on Enter without the key press reaching the Move window", async () => {
  await open(record())
  await openLine("Starts")
  await type("event-start-time", "20:30")
  // A browser clicks the button the cursor lands on unless the press is stopped.
  const press = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
  box("event-start-time").focus()
  await act(async () => void box("event-start-time").dispatchEvent(press))
  await wait(20)
  expect(dialog()!.textContent).toContain("Move Park concert?")
  expect(press.defaultPrevented).toBe(true)
})

async function pickScheduled() {
  await act(async () =>
    void line("Schedule")
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  )
  await wait(20)
  const choice = [...document.querySelectorAll<HTMLElement>("[role^=menuitem], [role=option]")]
    .find((each) => each.textContent?.trim() === "Scheduled")!
  await click(choice)
}

it("won't put an event back on at a time that has passed", async () => {
  await open(record({ scheduleStatus: "postponed", startDate: "2099-05-28" }))
  await pickScheduled()
  expect(dialog()!.textContent).toContain("Pick a day still to come.")
  await click(button("Put it back on"))
  expect(api.setEventSchedule).not.toHaveBeenCalled()

  // Later today is still to come, by the site's clock.
  api.setEventSchedule.mockResolvedValue({ scheduleStatus: "scheduled", startDate: "2099-06-01", startTime: "19:00", endDate: null, endTime: null })
  await act(async () => root.unmount())
  root = createRoot(host)
  await open(record({ scheduleStatus: "postponed", startDate: "2099-06-01" }))
  await pickScheduled()
  expect(dialog()!.textContent).not.toContain("Pick a day still to come.")
  await click(button("Put it back on"))
  expect(api.setEventSchedule).toHaveBeenCalledWith({ id: "e1", status: "scheduled", when: { startDate: "2099-06-01", startTime: "19:00" } })
})

it("says where to change a repeating event's day when that day has passed", async () => {
  await open(record({ scheduleStatus: "cancelled", startDate: "2099-05-29", repeat: { freq: "weekly", weekdays: [5], until: null } }))
  await pickScheduled()
  expect(dialog()!.textContent).toContain("Change Start day in Details first, then put it back on.")
  await click(button("Put it back on"))
  expect(api.setEventSchedule).not.toHaveBeenCalled()
})

it("takes the cursor to the start time when that is the box left empty", async () => {
  await open(record({ scheduleStatus: "postponed", startDate: "2099-06-05" }))
  await pickScheduled()
  await type("event-schedule-time", "")
  await click(button("Put it back on") ?? button("Reschedule"))
  expect(dialog()!.textContent).toContain("Pick the day and the start time it goes ahead on.")
  expect(document.activeElement).toBe(box("event-schedule-time"))
  expect(api.setEventSchedule).not.toHaveBeenCalled()
})

/** The festival an event is part of, picked on the event itself (task events/38, Part 2). */
const twoFestivals = [
  { id: "f1", title: "Harbour Lights" },
  { id: "f2", title: "Winter Fest" },
]
const festivalLine = () => line("Festival")
const pick = (name: string) =>
  click([...document.querySelectorAll<HTMLElement>("[role^=menuitem]")].find((each) => each.textContent?.trim() === name)!)
async function openFestivalLine() {
  await act(async () => {
    festivalLine().dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    festivalLine().click()
  })
  await wait(20)
}

it("puts the event in a festival by its own door, never through the event's save", async () => {
  festivalApi.joinFestival.mockResolvedValue({ kind: "added", ids: ["e1"] })
  await open(record({}, { festivals: { choices: twoFestivals, festivalId: null, dates: {} } }))
  expect(festivalLine().textContent).toContain("None")
  await openFestivalLine()
  await pick("Harbour Lights")
  await wait()
  expect(festivalApi.joinFestival).toHaveBeenCalledWith({ festivalId: "f1", eventIds: ["e1"], fromSelect: false })
  expect(festivalLine().textContent).toContain("Harbour Lights")
  expect(api.saveEvent).not.toHaveBeenCalled()
})

it("takes it out with None", async () => {
  await open(record({}, { festivals: { choices: twoFestivals, festivalId: "f2", dates: {} } }))
  expect(festivalLine().textContent).toContain("Winter Fest")
  await openFestivalLine()
  await pick("None")
  await wait()
  expect(festivalApi.leaveFestival).toHaveBeenCalledWith("e1")
  expect(festivalLine().textContent).toContain("None")
})
