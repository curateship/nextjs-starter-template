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
import { publishAction } from "@/components/shared/three-panel/record-actions"
import { recordWorkForTests } from "@/components/shared/three-panel/record-work-for-tests"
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

/** The list's own Publish, which the open record swaps for its own. */
const actionsOf = ({ status }: { status: string }) => [publishAction(status === "published", () => undefined)]

const FACTS: ListingRecordFacts = {
  owner: null,
  waitingClaims: [],
  reports: [],
  saves: 0,
  savedBy: 0,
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
          work={recordWorkForTests()}
          actionsOf={actionsOf}
          onSaved={vi.fn()}
          onGone={vi.fn()}
        />
      </TooltipProvider>
    )
  )
}

// The footer keeps hidden copies of its buttons, to measure them.
const buttons = () => Array.from(document.querySelectorAll<HTMLElement>("button, [role=menuitem]")).filter((button) => !button.closest("[inert]"))
/** A line by its name; the value is whatever follows it. */
const line = (label: string) =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-slot=property-rows] button, [data-slot=property-rows] > div")).find((row) =>
    row.textContent!.startsWith(label)
  )!
/** A row of the cards under Details. */
const row = (words: string) => buttons().find((button) => button.textContent!.startsWith(words))!
const named = (words: string) =>
  buttons().find((button) => button.textContent!.trim() === words || button.getAttribute("aria-label") === words)!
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
    for (const label of ["Hours", "Categories", "Description"]) {
      expect(line(label).textContent).toBe(`${label}Missing`)
      expect(line(label).innerHTML).toContain("text-amber-700")
    }
    // The same said once, behind the dot after its name.
    await press(named("Status: Published, needs a look"))
    expect(document.body.textContent).toContain("No photo, no opening hours, no description, no category")
    await press(named("Status: Published, needs a look"))
    // Nothing on the Needs work list asks for an address.
    expect(line("Address").innerHTML).not.toContain("text-amber-700")

    await press(named("Unpublish"))
    expect(line("Hours").innerHTML).not.toContain("text-amber-700")
    expect(named("Status: Draft")).toBeDefined()
  })

  it("says what the place is in the header, and saves a picked type", async () => {
    await open(record({}, ["food", "dov"]))
    expect(host.textContent).toContain("Published · Portuguese · Dovercourt Village")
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
    expect(document.body.textContent).toContain("Make a type first, under Listing types on the left.")
  })

  it("asks before closing, names the paid spot, and Cancel changes nothing", async () => {
    let answer: (ends: Date) => void = () => undefined
    api.loadCloseQuestion.mockReturnValue(new Promise((resolve) => (answer = (spotEnds) => resolve({ spotEnds, tracker: null }))))
    await open(record())
    await press(line("Status"))
    await press(buttons().find((button) => button.role === "menuitem" && button.textContent === "Closed")!)
    expect(document.body.textContent).toContain("Close Stop BBQ?")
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

  it("opens the field that stops the save from the Changes line", async () => {
    await open(record({ latitude: 43.6, longitude: -79.4 }))
    await press(line("Rating"))
    await type(document.querySelector<HTMLInputElement>("#listing-rating")!, "9")
    expect(line("Rating").textContent).toBe("RatingNot a rating")
    await press(line("Rating"))
    expect(document.querySelector("#listing-rating")).toBeNull()
    expect(line("Changes").textContent).toBe("ChangesFix the rating to save")
    await press(line("Changes"))
    expect(document.querySelector("#listing-rating")).not.toBeNull()
    await wait(800)
    expect(api.saveListing).not.toHaveBeenCalled()
  })

  it("opens the tab of Details that holds the line that stops the save", async () => {
    await open(record({ latitude: 43.6, longitude: null }))
    const tabOf = (label: string) => line(label).closest("[data-record-tab]")!
    expect(tabOf("Map pin").getAttribute("data-state")).toBe("inactive")
    expect(line("Changes").textContent).toBe("ChangesFix the map pin to save")
    await press(line("Changes"))
    expect(tabOf("Map pin").getAttribute("data-record-tab")).toBe("visit")
    expect(tabOf("Map pin").getAttribute("data-state")).toBe("active")
    expect(line("Map pin").textContent).toBe("Map pinNot finished")
  })

  it("keeps its lines in three tabs of Details, with the links under Contact in Visit", async () => {
    await open(record())
    const tabs = Array.from(document.querySelectorAll("[role=tab]")).filter((tab) => !tab.closest("[inert]"))
    expect(tabs.map((tab) => tab.textContent)).toEqual(["General", "Visit", "Page"])
    const visit = document.querySelector("[data-record-tab=visit]")!
    expect(visit.querySelector("h3")!.textContent).toBe("Contact")
    expect(line("Phone").closest("[data-record-tab]")).toBe(visit)
    expect(line("Page address").closest("[data-record-tab]")!.getAttribute("data-record-tab")).toBe("page")
  })

  it("keeps its photos under every other line of Details", async () => {
    await open(record())
    const details = document.querySelector("[data-slot=property-rows]")!
    expect(details.lastElementChild!.textContent).toMatch(/^Photos/)
  })

  it("keeps the page address until its box is left", async () => {
    await open(record())
    await press(line("Page address"))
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
    await goes("Owner", { section: "outreach", q: "Stop BBQ", open: "l1" })
    await goes("Featured", { section: "placements", q: "Stop BBQ", open: "spot" })
    expect(line("Looks like").textContent).toBe("Looks likeStop Barbecue")
    await goes("Looks like", { section: "duplicates", q: "Stop BBQ", open: "pair" })
  })

  it("keeps Not claimed as plain words without an email, and leaves out an empty card", async () => {
    await open(record())
    expect(line("Owner").textContent).toBe("OwnerNot claimed")
    expect(line("Owner").tagName).toBe("DIV")
    expect(host.textContent).not.toContain("Claims and reports")
    expect(host.textContent).not.toContain("Looks like")
    expect(host.textContent).not.toContain("Where it appears")
  })

  it("opens each post, event and deal that names it", async () => {
    await open(record(), {
      posts: [{ id: "p1", title: "Best ribs", tab: undefined }, { id: "p2", title: "Smoke", tab: "ready" }],
      events: [{ id: "e1", title: "Rib night", startDate: "2099-09-18" }],
      deals: [{ id: "d1", title: "Two for one", endDate: null }],
    })
    const goes = async (name: string, to: string, search: object) => {
      await press(row(name))
      expect(api.navigate).toHaveBeenLastCalledWith({ to, search })
    }
    await goes("Best ribs", "/admin/posts", { tab: undefined, open: "p1" })
    await goes("Smoke", "/admin/posts", { tab: "ready", open: "p2" })
    // The event's own calendar day, never the day before.
    expect(row("Rib night").textContent).toBe("Rib nightEvent, Fri, Sep 18")
    await goes("Rib night", "/admin/events", { open: "e1" })
    await goes("Two for one", "/admin/listings", { section: "promotions", open: "d1" })
  })

  it("shows the last category and how many more, and the star only on a lone primary one", async () => {
    await open(record({}, ["food", "area", "dov"]))
    expect(line("Categories").textContent).toBe("CategoriesDovercourt Village+2 more")
    expect(line("Categories").querySelector("[aria-label='Primary']")).toBeNull()
  })

  it("shows how the description begins", async () => {
    await open(record({ body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ribs since 1998." }] }] } }))
    expect(line("Description").textContent).toBe("DescriptionRibs since 1998.")
  })

  it("shows the pin its address was given, and never sends that back as one placed by hand", async () => {
    await open(record())
    expect(line("Map pin").textContent).toBe("Map pinNone")
    api.saveListing.mockImplementation(async () => ({ latitude: 43.81, longitude: -79.46 }))
    await press(line("Address"))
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
    expect(line("Owner").textContent).toBe("OwnerAna")
    expect(host.textContent).toContain("Claims and reports · 3")
    expect(host.textContent).toContain("Rui's claim")
  })

  it("puts where it appears and its claims in two tabs of one block when it has both", async () => {
    await open(record(), {
      posts: [{ id: "p1", title: "Best ribs", tab: undefined }],
      waitingClaims: [{ id: "c2", name: "Rui", at: new Date("2026-12-20T12:00:00Z") }],
    })
    const appears = document.querySelector("[data-record-tab=appears]")!
    const claims = document.querySelector("[data-record-tab=claims]")!
    const block = appears.closest("[data-slot=panel-card]")!
    expect(claims.closest("[data-slot=panel-card]")).toBe(block)
    expect(block.textContent).toContain("Linked")
    const tabs = Array.from(block.querySelectorAll("[role=tab]")).filter((tab) => !tab.closest("[inert]"))
    expect(tabs).toHaveLength(2)
    expect(tabs[0]!.textContent).toContain("Where it appears")
    expect(tabs[1]!.textContent).toContain("Claims and reports")
    expect(appears.textContent).toContain("Best ribs")
    await press(row("Rui's claim"))
    expect(api.navigate).toHaveBeenLastCalledWith({ to: "/admin/listings", search: { section: "claims", open: "c2" } })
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
            work={recordWorkForTests()}
            actionsOf={actionsOf}
            onSaved={vi.fn()}
            onGone={vi.fn()}
          />
        </TooltipProvider>
      )
    )
    expect(buttons().filter((button) => button.textContent!.includes("Try again"))).toHaveLength(1)
    expect(line("Rating").textContent).toBe("RatingNone")
  })
})
