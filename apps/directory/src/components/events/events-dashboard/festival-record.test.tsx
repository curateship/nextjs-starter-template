// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  loadFestivalForEdit: vi.fn(),
  saveFestival: vi.fn(),
  findFestivalEvents: vi.fn(),
  joinFestival: vi.fn(),
  leaveFestival: vi.fn(),
}))
const navigate = vi.hoisted(() => vi.fn(async (_to: unknown) => undefined))
const showErrorToast = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/events/festivals", () => ({ ...api, getFestivalErrorMessage: (error: Error) => error.message }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast, dismissErrorToast: vi.fn() }))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => navigate }))
vi.mock("@/components/shared/image-upload", () => ({ ImageUpload: () => null }))

import { FestivalRecord } from "@/components/events/events-dashboard/festival-record"
import { publishAction } from "@/components/shared/three-panel/record-actions"
import { recordWorkForTests } from "@/components/shared/three-panel/record-work-for-tests"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The open festival: it saves itself, asks before moving an event, and never publishes with nothing to show (task events/38, Parts 1 and 2). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const event = (title: string, startDate: string, more: object = {}) => ({
  id: title.toLowerCase().replace(/ /g, "-"),
  title,
  startDate,
  startTime: "18:00",
  endDate: null,
  endTime: null,
  placeName: "Harbour Square",
  status: "published",
  visibility: "public",
  ...more,
})
const record = (events: object[], more: object = {}) => ({
  festival: {
    id: "f1",
    title: "Harbour Lights",
    slug: "harbour-lights",
    summary: "",
    body: "",
    coverImage: "",
    status: "draft",
    featured: false,
    ...more,
  },
  events,
  today: "2026-07-01",
})

let root: Root
let host: HTMLDivElement
const onSaved = vi.fn()
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  api.saveFestival.mockImplementation(async (next: { slug?: string }) => ({ slug: next.slug ?? "harbour-lights" }))
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

const wait = (ms = 1000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
async function open(data: ReturnType<typeof record>) {
  api.loadFestivalForEdit.mockResolvedValue(data)
  await act(async () =>
    root.render(
      <TooltipProvider>
        <FestivalRecord
          festivalId="f1"
          title="Harbour Lights"
          read={async () => data as never}
          work={recordWorkForTests()}
          actionsOf={({ status }) => [publishAction(status === "published", vi.fn())]}
          onSaved={onSaved}
          onGone={vi.fn()}
        />
      </TooltipProvider>
    )
  )
  await wait(20)
}
const text = () => document.body.textContent ?? ""
const button = (name: string) =>
  [...document.querySelectorAll("button")]
    // The footer keeps hidden copies of its buttons, to measure them.
    .filter((each) => !each.closest("[inert]"))
    .filter((each) => each.getAttribute("aria-label") === name || each.textContent?.trim().startsWith(name))
    .at(-1)!
async function click(target: HTMLElement) {
  await act(async () => target.click())
  await wait(20)
}
const box = () => document.querySelector<HTMLInputElement>('[aria-label="Search events by name"]')

describe("its events", () => {
  it("sit under each day, soonest first, and say why the page leaves one out", async () => {
    await open(
      record([
        event("Opening", "2026-07-03"),
        event("Secret supper", "2026-07-03", { visibility: "private" }),
        event("Closing", "2026-07-05"),
        event("Clean up", "2026-07-06", { status: "draft" }),
      ])
    )
    expect([...document.querySelectorAll("section h3")].map((each) => each.textContent)).toEqual(
      expect.arrayContaining(["Fri, Jul 3", "Sun, Jul 5", "Mon, Jul 6"])
    )
    expect(text()).toContain("Private, so the page leaves it out")
    expect(text()).toContain("Draft, so the page leaves it out")
    // The dates come from the two a visitor sees, not the draft on the 6th.
    expect(text()).toContain("Jul 3 to 5")
    expect(text()).toContain("2 of 4 shown")
  })

  it("leave with the cross, and the rest are read again", async () => {
    await open(record([event("Opening", "2026-07-03"), event("Closing", "2026-07-05")]))
    api.loadFestivalForEdit.mockResolvedValue(record([event("Closing", "2026-07-05")]))
    await click(button("Take Opening out of the festival"))
    expect(api.leaveFestival).toHaveBeenCalledWith("opening")
    expect(text()).not.toContain("Opening")
    expect(onSaved).toHaveBeenCalled()
    // Leaving never goes through the festival's own save.
    expect(api.saveFestival).not.toHaveBeenCalled()
  })
})

describe("Add an event", () => {
  const jazz = { ...event("Jazz night", "2026-07-04"), festival: { id: "f2", title: "Winter Fest" } }
  beforeEach(async () => {
    api.findFestivalEvents.mockResolvedValue([jazz])
    await open(record([event("Opening", "2026-07-03")]))
    await click(button("Add an event"))
    await wait()
  })

  it("asks before it takes one out of another festival, and Cancel changes nothing", async () => {
    api.joinFestival.mockResolvedValue({
      kind: "asks",
      festival: { id: "f1", title: "Harbour Lights" },
      joining: [{ id: jazz.id, title: jazz.title }],
      moving: [{ title: jazz.title, from: "Winter Fest" }],
      repeats: [],
    })
    expect(text()).toContain("In Winter Fest")
    await click(button("Jazz night"))
    expect(text()).toContain("Move Jazz night to Harbour Lights?")
    await click(button("Cancel"))
    await wait()
    expect(api.joinFestival).toHaveBeenCalledTimes(1)
    expect(box()).not.toBeNull()

    await click(button("Jazz night"))
    api.joinFestival.mockResolvedValue({ kind: "added", ids: [jazz.id] })
    await click(button("Move it"))
    await wait()
    expect(api.joinFestival).toHaveBeenLastCalledWith({
      festivalId: "f1",
      eventIds: [jazz.id],
      fromSelect: false,
      agreed: true,
    })
    // The list is still there for the next one.
    expect(box()).not.toBeNull()
  })

  it("ticks one that is in, and a click on it takes it out", async () => {
    api.joinFestival.mockResolvedValue({ kind: "added", ids: [jazz.id] })
    api.loadFestivalForEdit.mockResolvedValue(record([event("Opening", "2026-07-03"), jazz]))
    await click(button("Jazz night"))
    const row = [...document.querySelectorAll("button[aria-pressed]")].at(-1) as HTMLElement
    expect(row.getAttribute("aria-pressed")).toBe("true")
    expect(row.textContent).toContain("In this festival")
    await click(row)
    expect(api.leaveFestival).toHaveBeenCalledWith(jazz.id)
  })
})

describe("a long list of events", () => {
  it("says where it stops, and says nothing while everything fits", async () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ ...event(`Night ${index}`, "2026-07-04"), festival: null }))
    api.findFestivalEvents.mockResolvedValue(many)
    await open(record([event("Opening", "2026-07-03")]))
    await click(button("Add an event"))
    await wait()
    expect(text()).toContain("This list stops at 20. Type more of the name to find another.")
    api.findFestivalEvents.mockResolvedValue(many.slice(0, 19))
    await click(button("Add an event"))
    await click(button("Add an event"))
    await wait()
    expect(text()).not.toContain("This list stops at")
  })
})

describe("Publish", () => {
  it("is refused in words while there is no event a visitor could see", async () => {
    await open(record([event("Clean up", "2026-07-06", { status: "draft" })]))
    await click(button("Publish"))
    await wait()
    expect(showErrorToast).toHaveBeenCalledWith(expect.stringContaining("Add an event that is published and public first"))
    expect(api.saveFestival).not.toHaveBeenCalled()
  })

  it("saves as published once there is one", async () => {
    await open(record([event("Opening", "2026-07-03")]))
    await click(button("Publish"))
    await wait()
    expect(api.saveFestival).toHaveBeenCalledWith(expect.objectContaining({ id: "f1", status: "published" }))
    expect(button("Unpublish")).toBeTruthy()
  })

  it("keeps the words as a draft when the last event was taken down meanwhile", async () => {
    await open(record([event("Opening", "2026-07-03")]))
    api.saveFestival.mockRejectedValueOnce(
      new Error("Add an event that is published and public first. The festival takes its dates from its events.")
    )
    await click(button("Publish"))
    await wait()
    expect(api.saveFestival).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Harbour Lights", status: "draft" }))
    expect(button("Publish").getAttribute("aria-label")).toBe("Publish")
  })
})
