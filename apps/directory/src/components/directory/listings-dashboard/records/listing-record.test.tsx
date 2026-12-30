// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  getListing: vi.fn(),
  saveListing: vi.fn(),
  loadCloseQuestion: vi.fn(),
  closeListingForGood: vi.fn(),
  loadListingRecordFacts: vi.fn(),
  navigate: vi.fn(),
  showErrorToast: vi.fn(),
}))
vi.mock("@/lib/directory/listing-cache", () => ({ getListing: api.getListing, forgetListings: vi.fn() }))
vi.mock("@/lib/api/directory/listings", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  saveListing: api.saveListing,
}))
vi.mock("@/lib/api/city-tracker/listings-joined", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadCloseQuestion: api.loadCloseQuestion,
  closeListingForGood: api.closeListingForGood,
}))
vi.mock("@/lib/api/directory/listings-dashboard", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadListingRecordFacts: api.loadListingRecordFacts,
}))
vi.mock("@/lib/api/directory-people/listing-people", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadPeopleOfListing: async () => [],
}))
vi.mock("@/lib/toast/error-toast", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  showErrorToast: api.showErrorToast,
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useNavigate: () => api.navigate,
}))

import { ListingRecord } from "@/components/directory/listings-dashboard/records/listing-record"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { Category } from "@/lib/api/directory/categories"
import type { ListingForEdit } from "@/lib/api/directory/listings"
import type { ListingRecordFacts } from "@/lib/api/directory/listings-dashboard"
import type { ListingType } from "@/lib/api/directory/listing-types"
import { cleanListingHours } from "@/lib/directory/listing-details"
import { emptyWrittenPageBody } from "@/lib/pages/written-page-body"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
// jsdom has neither, and Radix's menus call both.
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const category = (id: string, name: string, parentId: string | null = null) =>
  ({ id, name, slug: id, parentId, displayOrder: 0, listingCount: 0 }) as unknown as Category
const CATEGORIES = [category("food", "Portuguese"), category("area", "Neighbourhood"), category("dov", "Dovercourt Village", "area")]
const TYPES: ListingType[] = [{ id: "t1", name: "Restaurant", color: "red", listingCount: 0 }]

function record(changes: Partial<ListingForEdit["listing"]> = {}, categoryIds: string[] = []): ListingForEdit {
  return {
    listing: {
      id: "l1",
      slug: "stop-bbq",
      title: "Stop BBQ",
      metaDescription: "",
      rating: null,
      typeId: null,
      status: "published",
      displayOrder: 0,
      featuredImage: "",
      gallery: [],
      hours: cleanListingHours({}),
      latitude: null,
      longitude: null,
      contactLinks: { address: "", menuLinks: [], socialLinks: [] },
      body: emptyWrittenPageBody(),
      customValues: {},
      createdAt: new Date("2026-11-03T12:00:00Z"),
      updatedAt: new Date("2026-12-12T12:00:00Z"),
      ...changes,
    } as ListingForEdit["listing"],
    categoryIds,
    primaryCategoryId: categoryIds[0] ?? null,
    site: { timeZone: "America/Toronto", neighbourhoodCategoryId: "area", pinsFromAddress: true },
  }
}

const FACTS: ListingRecordFacts = {
  owner: null,
  waitingClaims: [],
  reports: [],
  saves: 0,
  savedBy: 0,
  views: { week: 38, month: 90, year: 900, all: 1204 },
  posts: [],
  events: [],
  deals: [],
  canInvite: false,
  featured: null,
  looksLike: [],
}

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  window.localStorage.clear()
  api.saveListing.mockImplementation(async () => ({ latitude: null, longitude: null }))
  api.loadCloseQuestion.mockResolvedValue({ spotEnds: null, tracker: null })
  api.closeListingForGood.mockResolvedValue(undefined)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

async function open(listing: ListingForEdit, facts: Partial<ListingRecordFacts> = {}, types = TYPES) {
  api.getListing.mockResolvedValue(listing)
  api.loadListingRecordFacts.mockResolvedValue({ ...FACTS, ...facts })
  await act(async () =>
    root.render(
      <TooltipProvider>
        <ListingRecord
          listingId="l1"
          title="Stop BBQ"
          categories={CATEGORIES}
          types={types}
          customSections={[]}
          actions={{ duplicate: vi.fn(), remove: vi.fn(), busy: false }}
          onSaved={vi.fn()}
        />
      </TooltipProvider>
    )
  )
}

const buttons = () => Array.from(document.querySelectorAll<HTMLElement>("button, [role=menuitem]"))
/** A line by its name; the value is whatever follows it. */
const line = (label: string) => buttons().find((button) => button.textContent!.startsWith(label))!
const openMenu = () => press(document.querySelector<HTMLElement>("[aria-label='Listing menu']")!)
const named = (words: string) => buttons().find((button) => button.textContent!.trim() === words)!
const press = (element: HTMLElement) =>
  act(async () => {
    // Radix menus open on the press and everything else on the click.
    element.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
    element.click()
  })
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const type = (input: HTMLInputElement, text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("the open listing's lines", () => {
  it("shows what a published listing is missing in amber, and a draft's in grey", async () => {
    await open(record())
    for (const label of ["Hours", "Categories", "Write-up"]) {
      expect(line(label).textContent).toBe(`${label}None`)
      expect(line(label).innerHTML).toContain("text-amber-700")
    }
    expect(host.textContent).toContain("No photo")
    // Nothing on the Needs work row asks for an address.
    expect(line("Street address").innerHTML).not.toContain("text-amber-700")

    await press(named("Unpublish"))
    expect(line("Hours").innerHTML).not.toContain("text-amber-700")
    expect(host.textContent).not.toContain("No photo")
  })

  it("says what the place is in the header, and saves a picked type", async () => {
    await open(record({}, ["food", "dov"]))
    expect(host.textContent).toContain("Portuguese · Dovercourt Village")
    await press(line("Type"))
    await press(named("Restaurant"))
    await wait(800)
    expect(api.saveListing).toHaveBeenCalledTimes(1)
    expect(api.saveListing.mock.calls[0]![0]).toMatchObject({ id: "l1", typeId: "t1" })
    expect(line("Type").textContent).toBe("TypeRestaurant")
  })

  it("leaves the type out of a save that did not change it", async () => {
    // The type was deleted while this listing was open.
    await open(record({ typeId: "gone" }))
    expect(line("Type").textContent).toBe("TypeNone")
    await press(named("Unpublish"))
    await wait(800)
    expect(api.saveListing.mock.calls[0]![0]).not.toHaveProperty("typeId")
  })

  it("says where to make types when there are none", async () => {
    await open(record(), {}, [])
    await press(line("Type"))
    expect(document.body.textContent).toContain("Make types in the Types row.")
  })

  it("asks before closing, names the paid spot, and Cancel changes nothing", async () => {
    let answer: (ends: Date) => void = () => undefined
    api.loadCloseQuestion.mockReturnValue(new Promise((resolve) => (answer = (spotEnds) => resolve({ spotEnds, tracker: null }))))
    await open(record())
    await press(line("Status"))
    await press(buttons().find((button) => button.role === "menuitem" && button.textContent === "Closed")!)
    expect(document.body.textContent).toContain("Close this listing?")
    expect(document.body.textContent).not.toContain("No money is refunded")
    await act(async () => answer(new Date("2099-01-12T12:00:00Z")))
    expect(document.body.textContent).toContain("Closing ends its featured spot, paid until")
    await press(named("Cancel"))
    await wait(800)
    expect(api.saveListing).not.toHaveBeenCalled()
    expect(line("Status").textContent).toBe("StatusPublished")

    await press(line("Status"))
    await press(buttons().find((button) => button.role === "menuitem" && button.textContent === "Closed")!)
    await press(named("Close listing"))
    await wait(800)
    expect(api.closeListingForGood).toHaveBeenCalledWith("l1", { closed: null, fixReports: false })
    expect(line("Status").textContent).toBe("StatusClosed")
  })

  it("opens the field that stops the save from the footer's words", async () => {
    await open(record({ latitude: 43.6, longitude: -79.4 }))
    await press(line("Rating"))
    await type(document.querySelector<HTMLInputElement>("#listing-rating")!, "9")
    expect(line("Rating").textContent).toBe("RatingNot a rating")
    await press(line("Rating"))
    expect(document.querySelector("#listing-rating")).toBeNull()
    await press(named("Fix the rating to save"))
    expect(document.querySelector("#listing-rating")).not.toBeNull()
    await wait(800)
    expect(api.saveListing).not.toHaveBeenCalled()
  })

  it("keeps the address part until its box is left", async () => {
    await open(record())
    // One of the three fields the ⋮ holds, not a line of the panel.
    expect(line("Address part")).toBeUndefined()
    await openMenu()
    await press(line("Address part"))
    const box = document.querySelector<HTMLInputElement>("#listing-slug")!
    await act(async () => box.focus())
    await type(box, "stop-b")
    await wait(800)
    expect(api.saveListing).not.toHaveBeenCalled()
    await type(box, "stop-bar")
    await act(async () => box.blur())
    await wait(800)
    expect(api.saveListing.mock.calls[0]![0]).toMatchObject({ slug: "stop-bar" })
  })

  it("renames in the header, and refuses a name too long rather than cutting it", async () => {
    await open(record())
    const rename = async (name: string) => {
      const heading = buttons().find((button) => button.textContent === "Stop BBQ")
      if (heading) await press(heading)
      const box = host.querySelector<HTMLInputElement>("input")!
      await type(box, name)
      await act(async () => void box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    }
    await rename("x".repeat(201))
    expect(api.showErrorToast).toHaveBeenCalledWith("A name can hold 200 letters. This one has 201.")
    await rename("Stop Bar")
    await wait(800)
    expect(api.saveListing.mock.calls[0]![0]).toMatchObject({ title: "Stop Bar" })
  })
})

describe("what the rest of the site knows", () => {
  it("opens the invitation, the paid spot and the look-alike on their own rows", async () => {
    await open(record(), {
      canInvite: true,
      featured: { id: "spot", renews: false, at: new Date("2099-01-12T12:00:00Z") },
      looksLike: [{ pairId: "pair", title: "Stop Barbecue" }],
    })
    const goes = async (label: string, search: object) => {
      await press(line(label))
      expect(api.navigate).toHaveBeenLastCalledWith({ to: "/admin/listings", search })
    }
    // Owner and Views are in the ⋮, not lines of the panel.
    expect(line("Views")).toBeUndefined()
    await openMenu()
    expect(line("Views").textContent).toBe("Views1,204 · 38 this week")
    await goes("Owner", { section: "outreach", q: "Stop BBQ", open: "l1" })
    await goes("Featured", { section: "placements", q: "Stop BBQ", open: "spot" })
    expect(line("Looks like").textContent).toBe("Looks likeStop Barbecue")
    await goes("Looks like", { section: "duplicates", q: "Stop BBQ", open: "pair" })
  })

  it("keeps Not claimed as plain words without an email, and leaves out an empty card", async () => {
    await open(record())
    await openMenu()
    expect(line("Owner").textContent).toBe("OwnerNot claimed")
    expect((line("Owner") as HTMLButtonElement).disabled).toBe(true)
    expect(host.textContent).not.toContain("Claims and reports")
    expect(host.textContent).not.toContain("Looks like")
    expect(host.textContent).not.toContain("Where it appears")
    expect(line("Posts, events and deals").textContent).toBe("Posts, events and dealsNone")
  })

  it("opens each post, event and deal that names it from the ⋮", async () => {
    await open(record(), {
      posts: [{ id: "p1", title: "Best ribs", tab: undefined }, { id: "p2", title: "Smoke", tab: "ready" }],
      events: [{ id: "e1", title: "Rib night", startDate: "2099-09-18" }],
      deals: [{ id: "d1", title: "Two for one", endDate: null }],
    })
    await openMenu()
    const goes = async (label: string, to: string, search: object) => {
      await press(line(label))
      expect(api.navigate).toHaveBeenLastCalledWith({ to, search })
    }
    await goes("Post", "/admin/posts", { tab: undefined, open: "p1" })
    await goes("Post, Ready", "/admin/posts", { tab: "ready", open: "p2" })
    // The event's own calendar day, never the day before.
    expect(line("Event").textContent).toBe("Event, Fri, Sep 18Rib night")
    await goes("Event", "/admin/events", { open: "e1" })
    await goes("Deal", "/admin/listings", { section: "promotions", open: "d1" })
  })

  it("shows the last category and how many more, and the star only on a lone primary one", async () => {
    await open(record({}, ["food", "area", "dov"]))
    expect(line("Categories").textContent).toBe("CategoriesDovercourt Village+2 more")
    expect(line("Categories").querySelector("[aria-label='Primary']")).toBeNull()
  })

  it("shows how the write-up begins", async () => {
    await open(record({ body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ribs since 1998." }] }] } }))
    expect(line("Write-up").textContent).toBe("Write-upRibs since 1998.")
  })

  it("shows the pin its address was given, and never sends that back as one placed by hand", async () => {
    await open(record())
    expect(line("Map pin").textContent).toBe("Map pinNone")
    api.saveListing.mockImplementation(async () => ({ latitude: 43.81, longitude: -79.46 }))
    await press(line("Street address"))
    const box = document.querySelector<HTMLInputElement>("#listing-address")!
    await act(async () => box.focus())
    await type(box, "1416 Centre St")
    await wait(800)
    // Half an address is never saved, because each one saved is looked up.
    expect(api.saveListing).not.toHaveBeenCalled()
    await act(async () => box.blur())
    await wait(800)
    expect(line("Map pin").textContent).toBe("Map pinPinned")
    await press(named("Unpublish"))
    await wait(800)
    for (const [sent] of api.saveListing.mock.calls) expect(sent).not.toHaveProperty("latitude")
  })

  it("shows a lone category with its star and no count", async () => {
    await open(record({}, ["food"]))
    expect(line("Categories").textContent).toBe("CategoriesPortuguese")
    expect(line("Categories").querySelector("[aria-label='Primary']")).not.toBeNull()
  })

  it("lists the owner's claim, the waiting claims and the reports", async () => {
    await open(record(), {
      owner: { id: "c1", name: "Ana" },
      waitingClaims: [{ id: "c2", name: "Rui", at: new Date("2026-12-20T12:00:00Z") }],
      reports: [{ id: "r1", reason: "closed", at: new Date("2026-12-20T12:00:00Z") }],
    })
    await openMenu()
    expect(line("Owner").textContent).toBe("OwnerAna")
    expect(host.textContent).toContain("Claims and reports · 3")
    expect(host.textContent).toContain("Rui's claim")
  })

  it("says so once when the facts cannot be read, and the fields still work", async () => {
    api.getListing.mockResolvedValue(record())
    api.loadListingRecordFacts.mockRejectedValue(new Error("nope"))
    await act(async () =>
      root.render(
        <TooltipProvider>
          <ListingRecord
            listingId="l1"
            title="Stop BBQ"
            categories={[]}
            types={[]}
            customSections={[]}
            actions={{ duplicate: vi.fn(), remove: vi.fn(), busy: false }}
            onSaved={vi.fn()}
          />
        </TooltipProvider>
      )
    )
    expect(buttons().filter((button) => button.textContent!.includes("Try again"))).toHaveLength(1)
    expect(line("Rating").textContent).toBe("RatingNone")
  })
})
