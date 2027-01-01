// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { Editor } from "@tiptap/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { toast } from "sonner"

import { ActivityCardContent } from "@/components/travel/activity-card"
import { BinDropdown } from "@/components/travel/bin-dropdown"
import GoogleUseWidget from "@/components/travel/google-use-widget"
import { moveOldFolds } from "@/components/travel/old-folds"
import { SavingDocument } from "@/components/travel/saving-document"
import { TripProvider, type TripContextValue } from "@/components/travel/trip-context"
import { TripNotesList } from "@/components/travel/trip-notes-list"
import { TripsYearView } from "@/components/travel/trips-year-view"
import { TooltipProvider } from "@/components/ui/tooltip"
import { widgetChoices } from "@/lib/admin-dashboard/overview-widgets"
import { readLink } from "@/lib/api/notes/link-preview"
import { appSettingsTabs } from "@/lib/app-options"
import { purgeNote, removeNote, restoreNote } from "@/lib/api/travel/trip-notes"
import type { Activity, TripListRow, TripNote, TripPage } from "@/lib/api/travel/trips"
import { NO_CITY } from "@/lib/travel/city"
import { DEFAULT_TYPES, type ActivityType } from "@/lib/travel/activity-types"
import { cleanNoteBody } from "@/lib/travel/note-blocks"
import { DEFAULT_TRIP_HOURS } from "@/lib/travel/rules"

// The screens' server calls, answered here; the server side has its own tests.
vi.mock("@/lib/api/travel/services", () => ({
  loadTravelServices: vi.fn(async () => ({ google: false, unsplash: false, mapsKey: null })),
}))
vi.mock("@/lib/api/notes/link-preview", () => ({
  readLink: vi.fn(async (url: string) => ({ url, title: "Best ramen in Tokyo", image: null, site: "Eat Japan" })),
}))
vi.mock("@/lib/api/travel/trip-notes", () => ({
  copyNote: vi.fn(async () => ({ id: "copy" })),
  newTripNote: vi.fn(async () => ({ id: "new" })),
  pinNote: vi.fn(async () => undefined),
  purgeNote: vi.fn(async () => undefined),
  removeNote: vi.fn(async () => undefined),
  restoreNote: vi.fn(async () => undefined),
  saveNote: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/trip-admin", () => ({
  loadBin: vi.fn(async () => ({
    activities: [],
    notes: [
      {
        id: "n-binned",
        body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ramen list" }] }] }),
        deletedAt: new Date().toISOString(),
      },
    ],
    repeats: [],
  })),
  purgeActivity: vi.fn(async () => undefined),
  restoreActivity: vi.fn(async () => undefined),
}))
vi.mock("@/lib/api/travel/google-use", () => ({
  getGoogleUse: vi.fn(async () => ({
    today: 12,
    month: 340,
    top: [{ name: "Anna", email: "anna@example.com", lookups: 200 }],
    googleOn: true,
  })),
}))
vi.mock("@/lib/api/travel/saved-places", () => ({ editSavedPlace: vi.fn(async () => undefined) }))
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
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ""
  vi.clearAllMocks()
})

const settle = (ms = 0) => act(async () => await new Promise((resolve) => setTimeout(resolve, ms)))
const types: ActivityType[] = DEFAULT_TYPES.map((type, index) => ({ ...type, id: `type-${type.builtin}`, position: index }))

function typeInto(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

function card(patch: Partial<Activity> = {}): Activity {
  return {
    id: "a1",
    tripId: "trip-1",
    day: 1,
    position: 0,
    title: "Yoyogi Park",
    typeId: "type-sight",
    startTime: "14:30",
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
    updatedAt: new Date().toISOString(),
    ...patch,
  }
}

const note = (id: string, text: string, pinned = false): TripNote => ({
  id,
  body: JSON.stringify({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }),
  pinned,
  createdAt: "2099-01-01T00:00:00.000Z",
  updatedAt: "2099-01-01T00:00:00.000Z",
})

function tripPage(patch: Partial<TripPage> = {}): TripPage {
  return {
    trip: {
      id: "trip-1",
      name: "Tokyo",
      destination: "Tokyo",
      destinationCountry: null,
      days: 3,
      startDate: null,
      currency: "JPY",
      timeZone: null,
      budgetCents: null,
      status: "planning",
      coverUrl: null,
      coverCredit: null,
      coverImages: [],
      dayInfo: [],
      description: "",
      descriptionLocked: false,
      travelMode: "walk",
      hours: DEFAULT_TRIP_HOURS,
      tags: [],
      isSample: false,
      archived: false,
      hasCalendarLink: false,
      repeatsOnPhone: true, phoneTypesOff: [],
    },
    activities: [],
    types,
    notes: [],
    binCount: 0,
    views: [],
    photos: [],
    beenHere: [],
    savedIds: [],
    ...patch,
  }
}

function withTrip(page: TripPage, children: React.ReactNode, patch: Partial<TripContextValue> = {}) {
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
  return (
    <TooltipProvider>
      <TripProvider value={value}>{children}</TripProvider>
    </TooltipProvider>
  )
}

async function noteEditor() {
  await settle()
  const editable = host.querySelector<HTMLElement & { editor?: Editor }>(".tiptap")
  expect(editable?.editor).toBeDefined()
  return editable!.editor!
}

function key(editor: Editor, name: string) {
  act(() => {
    editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }))
  })
}

const options = () => [...document.body.querySelectorAll('[role="option"]')].map((option) => option.textContent ?? "")

describe("rain at the card's hour (part 3)", () => {
  it("shows the hour's rain in the card's time row", () => {
    act(() => root.render(<ActivityCardContent activity={card()} type={types[3]} currency="JPY" rain="40% rain at 2:30 PM" />))
    expect(host.textContent).toContain("40% rain at 2:30 PM")
    act(() => root.render(<ActivityCardContent activity={card()} type={types[3]} currency="JPY" />))
    expect(host.textContent).not.toContain("rain")
  })
})

describe("the Web page block, once Link (part 5)", () => {
  it("reads a pasted address into a small card that opens the page in a new tab", async () => {
    const saved: string[] = []
    act(() => root.render(withTrip(tripPage(), <SavingDocument name="note" value="" onSave={async (json) => saved.push(json)} />)))
    const editor = await noteEditor()
    act(() => {
      // The Link block is named Web page since 6 Nov 2026, as Project's is.
      editor.chain().focus().insertContent("/web").run()
    })
    await settle()
    expect(options()).toHaveLength(1)
    expect(options()[0]).toContain("Web page")
    key(editor, "Enter")
    await settle()
    const input = document.body.querySelector<HTMLInputElement>('input[placeholder="example.com"]')
    expect(input).not.toBeNull()
    typeInto(input!, "https://example.org/ramen")
    await act(async () => input!.form!.requestSubmit())
    await settle()
    expect(readLink).toHaveBeenCalledWith("https://example.org/ramen")
    const link = host.querySelector<HTMLAnchorElement>('a[href="https://example.org/ramen"]')
    expect(link?.target).toBe("_blank")
    expect(link?.rel).toContain("noopener")
    expect(link?.textContent).toContain("Best ramen in Tokyo")
    expect(link?.textContent).toContain("Eat Japan")
    await settle(800)
    expect(saved.at(-1)).toContain('"noteLink"')
  })

  it("leaves Place and Map out of a note that belongs to no trip, and draws without one", async () => {
    act(() => root.render(<TooltipProvider><SavingDocument name="note" value="" cards={false} onSave={async () => undefined} /></TooltipProvider>))
    const editor = await noteEditor()
    act(() => {
      editor.chain().focus().insertContent("/").run()
    })
    await settle()
    expect(options().map((text) => text.split(/(?=[A-Z][a-z]+ )/)[0])).toEqual(
      expect.arrayContaining([expect.stringContaining("Image"), expect.stringContaining("Video"), expect.stringContaining("Link")])
    )
    expect(options().some((text) => text.startsWith("Place") || text.startsWith("Map") || text.startsWith("Budget"))).toBe(false)
  })
})

describe("notes saved before the shell's blocks came in (Travel trips 4, part 11)", () => {
  const text = (words: string) => ({ type: "paragraph", content: [{ type: "text", text: words }] })
  const credit = { name: "Ann", profileUrl: "https://unsplash.com/@ann", photoPageUrl: "https://unsplash.com/photos/one" }
  /** One of everything a Travel note could hold on 31 Dec 2026, as it was stored. */
  const SAVED = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Day one" }] },
      { type: "noteImage", attrs: { src: "https://images.unsplash.com/photo-1", alt: "Gate", credit } },
      { type: "noteImage", attrs: { src: "https://media.example/a.jpg", alt: "", credit: null } },
      { type: "noteVideo", attrs: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } },
      {
        type: "taskList",
        content: [
          { type: "taskItem", attrs: { checked: true, mark: "line-one" }, content: [text("Passport")] },
          { type: "taskItem", attrs: { checked: false, mark: "line-two" }, content: [text("Rail pass")] },
        ],
      },
      { type: "noteCallout", attrs: { kind: "decision" }, content: [text("We take the early train")] },
      { type: "horizontalRule" },
      { type: "noteFold", attrs: { id: "fold-one" }, content: [{ type: "text", text: "Hotels" }] },
      text("Under the fold"),
      { type: "noteLink", attrs: { url: "https://example.org/ramen", title: "Best ramen", image: null, site: "Eat Japan" } },
      { type: "noteLinks", attrs: { links: [{ label: "Ryokan booking", url: "https://example.org/ryokan" }] } },
      { type: "notePlace", attrs: { activityId: "a1" } },
      { type: "notePlace", attrs: { savedPlaceId: "saved-1" } },
      { type: "notePlace", attrs: { activityId: "gone" } },
      { type: "noteMap", attrs: { activityIds: ["a1"] } },
      { type: "noteMap", attrs: { activityIds: ["a1", "a2"] } },
      { type: "noteBudget" },
      { type: "noteNotes" },
      { type: "notePlaces", attrs: { hidden: ["type-food"] } },
      text("The end"),
    ],
  }

  it("opens each block as it was, saves nothing by opening, and saves the same back with a word added", async () => {
    const saved: string[] = []
    const json = JSON.stringify(cleanNoteBody(SAVED))
    // Nothing above is dropped by the check every save goes through.
    expect(JSON.parse(json)).toEqual(SAVED)
    act(() =>
      root.render(withTrip(tripPage({ activities: [card()] }), <SavingDocument name="old" tripNotes value={json} onSave={async (words) => saved.push(words)} />))
    )
    const editor = await noteEditor()
    await settle(800)
    expect(saved).toEqual([])
    expect(cleanNoteBody(editor.getJSON())).toEqual(SAVED)
    for (const words of ["Yoyogi Park", "Removed: this activity is no longer on the trip.", "Ryokan booking", "Best ramen", "By type", "Ann"]) expect(host.textContent).toContain(words)
    act(() => {
      editor.chain().focus("end").insertContent("!").run()
    })
    await settle(800)
    const after = JSON.parse(saved.at(-1)!) as typeof SAVED
    expect(after.content.slice(0, -1)).toEqual(SAVED.content.slice(0, -1))
    expect(after.content.at(-1)).toEqual(text("The end!"))
  })

  it("keeps folded what was folded under Travel's own list", () => {
    window.localStorage.setItem("travel-note-folds", JSON.stringify(["fold-one"]))
    window.localStorage.setItem("page-note-folds", JSON.stringify(["of the dashboard"]))
    moveOldFolds()
    expect(JSON.parse(window.localStorage.getItem("page-note-folds")!)).toEqual(["fold-one", "of the dashboard"])
    expect(window.localStorage.getItem("travel-note-folds")).toBeNull()
    // Opened since, it isn't folded again.
    window.localStorage.setItem("page-note-folds", "[]")
    moveOldFolds()
    expect(window.localStorage.getItem("page-note-folds")).toBe("[]")
  })
})

describe("the Budget block (Tyler, 7 Nov 2026: \"turn this bottom card into a budget block\")", () => {
  it("puts the trip's money in a note once, and saves it with no values of its own", async () => {
    // The test page can't scroll, and picking Budget again scrolls to the one already there.
    Element.prototype.scrollIntoView = vi.fn()
    const saved: string[] = []
    act(() => root.render(withTrip(tripPage(), <SavingDocument name="note" value="" onSave={async (json) => saved.push(json)} />)))
    const editor = await noteEditor()
    act(() => {
      editor.chain().focus().insertContent("/bud").run()
    })
    await settle()
    expect(options()).toHaveLength(1)
    expect(options()[0]).toContain("Budget")
    key(editor, "Enter")
    await settle()
    expect(host.querySelector('[data-page-block="noteBudget"]')?.textContent).toContain("By type")
    // Picking it again takes away the "/" and adds no second one.
    act(() => {
      editor.chain().focus().insertContent("/budget").run()
    })
    await settle()
    key(editor, "Enter")
    await settle()
    expect(host.querySelectorAll('[data-page-block="noteBudget"]')).toHaveLength(1)
    expect(editor.getText()).not.toContain("/")
    await settle(800)
    expect(saved.at(-1)).toContain('{"type":"noteBudget"}')
  })
  it("folds from its heading, which says Budget with no amounts, and remembers the fold", async () => {
    act(() => root.render(withTrip(tripPage(), <SavingDocument name="note" value={JSON.stringify({ type: "doc", content: [{ type: "noteBudget" }] })} onSave={async () => undefined} />)))
    await settle()
    const block = host.querySelector('[data-page-block="noteBudget"]')!
    const heading = block.querySelector<HTMLButtonElement>("h2 button")!
    expect(heading.textContent).toBe("Budget")
    expect(block.textContent).toContain("By type")
    await act(async () => heading.click())
    await settle()
    // The card keeps what it holds while folded, and hides it.
    expect(block.querySelector('[data-slot="collapsible-content"]')?.getAttribute("data-state")).toBe("closed")
    expect(heading.getAttribute("aria-expanded")).toBe("false")
    act(() => root.unmount())
    root = createRoot(host)
    act(() => root.render(withTrip(tripPage(), <SavingDocument name="note" value={JSON.stringify({ type: "doc", content: [{ type: "noteBudget" }] })} onSave={async () => undefined} />)))
    await settle()
    expect(host.querySelector('[data-page-block="noteBudget"] h2 button')?.getAttribute("aria-expanded")).toBe("false")
  })
})

describe("notes: pins and the bin (parts 6 and 7)", () => {
  it("marks pinned notes and offers Pin in the right-click menu", async () => {
    const page = tripPage({ notes: [note("n1", "Pinned plan", true), note("n2", "Loose ideas")] })
    act(() => root.render(withTrip(page, <TripNotesList />)))
    const rows = [...host.querySelectorAll<HTMLButtonElement>("[data-hold]")]
    expect(rows[0].querySelector('[aria-label="Pinned"]')).not.toBeNull()
    expect(rows[1].querySelector('[aria-label="Pinned"]')).toBeNull()
    act(() => {
      rows[1].dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }))
    })
    await settle()
    const items = [...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
    expect(items).toEqual(["Pin", "Duplicate", "Delete"])
  })

  it("deletes into the bin without asking, and nothing pops up", async () => {
    const page = tripPage({ notes: [note("n1", "Ramen list")] })
    act(() => root.render(withTrip(page, <TripNotesList />)))
    const row = host.querySelector<HTMLButtonElement>("[data-hold]")!
    act(() => {
      row.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }))
    })
    await settle()
    const remove = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent === "Delete")!
    await act(async () => remove.click())
    await settle()
    expect(removeNote).toHaveBeenCalledWith("n1")
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("lists a binned note in the trip's Bin, and puts it back", async () => {
    act(() => root.render(withTrip(tripPage(), <BinDropdown open onClose={() => {}} onPutBack={() => {}} />)))
    await settle()
    const text = document.body.textContent ?? ""
    expect(text).toContain("Ramen list")
    expect(text).toContain("Note · deleted today")
    const back = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Put back"))!
    await act(async () => back.click())
    await settle()
    expect(restoreNote).toHaveBeenCalledWith("n-binned")
  })

  it("asks on the row before deleting a binned note for good", async () => {
    act(() => root.render(withTrip(tripPage(), <BinDropdown open onClose={() => {}} onPutBack={() => {}} />)))
    await settle()
    const trash = document.body.querySelector<HTMLButtonElement>('[aria-label="Delete Ramen list for good"]')!
    act(() => trash.click())
    // The same words as the Trips dashboard's Bin (Travel polish part 20).
    expect(document.body.textContent).toContain("Can't be put back.")
    expect(purgeNote).not.toHaveBeenCalled()
    const cancel = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Cancel")!
    act(() => cancel.click())
    expect(document.body.textContent).not.toContain("Can't be put back.")
    act(() => document.body.querySelector<HTMLButtonElement>('[aria-label="Delete Ramen list for good"]')!.click())
    const confirm = [...document.body.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Delete for good")!
    await act(async () => confirm.click())
    await settle()
    expect(purgeNote).toHaveBeenCalledWith("n-binned")
    expect(document.body.textContent).not.toContain("Ramen list")
  })
})

describe("the Year tab (part 9)", () => {
  const row = (patch: Partial<TripListRow>): TripListRow => ({
    id: "t1",
    name: "Tokyo",
    destination: "Tokyo",
    country: null,
    countries: [],
    days: 5,
    startDate: "2099-03-01",
    currency: "JPY",
    status: "planning",
    coverUrl: null,
    tags: [],
    isSample: false,
    archived: false,
    deletedAt: null,
    activityCount: 0,
    hasRepeats: false,
    rating: null,
    timeZone: null,
    createdAt: "2099-01-01T00:00:00.000Z",
    ...patch,
  })

  it("draws dated trips as bars in their year, says how many have no dates, and opens a trip", async () => {
    const opened: string[] = []
    const trips = [row({}), row({ id: "t2", name: "Lisbon", startDate: "2100-06-01" }), row({ id: "t3", name: "Someday", startDate: null })]
    act(() =>
      root.render(
        <TooltipProvider>
          <TripsYearView trips={trips} onOpen={(trip) => opened.push(trip.id)} />
        </TooltipProvider>
      )
    )
    expect(host.textContent).toContain("2099")
    expect(host.textContent).toContain("1 trip in 2099.")
    expect(host.textContent).toContain("1 trip has no dates, so it isn't shown.")
    const bar = host.querySelector<HTMLButtonElement>('[data-trip-id="t1"]')!
    expect(bar.textContent).toContain("Tokyo")
    act(() => bar.click())
    expect(opened).toEqual(["t1"])
    const next = host.querySelector<HTMLButtonElement>('[aria-label="Next year"]')!
    act(() => next.click())
    expect(host.textContent).toContain("2100")
    expect(host.querySelector('[data-trip-id="t2"]')).not.toBeNull()
    expect(host.querySelector('[data-trip-id="t1"]')).toBeNull()
  })
})

describe("Google use (part 4)", () => {
  it("is a widget the Admin dashboard offers, and no longer a Settings tab", () => {
    expect(widgetChoices("admin").at(-1)).toMatchObject({ id: "app:google-use", label: "Google use" })
    expect(appSettingsTabs()).toEqual([])
  })

  it("shows today, this month and who used the most", async () => {
    act(() => root.render(<GoogleUseWidget />))
    await settle()
    expect(host.textContent).toContain("Today12")
    expect(host.textContent).toContain("This month340")
    expect(host.textContent).toContain("Anna")
    expect(host.textContent).toContain("200")
  })
})
