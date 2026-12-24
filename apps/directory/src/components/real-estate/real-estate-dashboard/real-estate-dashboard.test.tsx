// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const said = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }))
const went = vi.hoisted(() => ({ to: vi.fn(), search: vi.fn(), open: vi.fn() }))
const doors = vi.hoisted(() => ({
  answerRealEstate: vi.fn(),
  duplicateRealEstate: vi.fn(),
  endRealEstateNow: vi.fn(),
  loadChangesDroppedByEnding: vi.fn(),
  loadRealEstate: vi.fn(),
  loadRealEstateDeleteImpact: vi.fn(),
  markRealEstateDone: vi.fn(),
  postRealEstateAgain: vi.fn(),
  publishDraftRealEstate: vi.fn(),
  removeRealEstate: vi.fn(),
  saveRealEstate: vi.fn(),
  saveRealEstateKind: vi.fn(),
  saveRealEstateUnitList: vi.fn(),
  sendNewPrivateLink: vi.fn(),
  stopShowingRealEstateAsEnded: vi.fn(),
  takeRealEstateDown: vi.fn(),
}))
const people = vi.hoisted(() => ({
  loadRealEstateTimes: vi.fn(),
  saveRealEstateTimesFor: vi.fn(),
  removeRentalApplications: vi.fn(),
  saveNotGoingAhead: vi.fn(),
  saveRentalApplicationsStage: vi.fn(),
}))
const overview = vi.hoisted(() => ({ loadRealEstateOverview: vi.fn() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("sonner", () => ({ toast: { warning: said.warning } }))
vi.mock("@/lib/api/real-estate/real-estate", () => ({
  ...doors,
  getRealEstateErrorMessage: (error: unknown) => (error as Error).message,
}))
vi.mock("@/lib/api/real-estate/people", () => people)
vi.mock("@/lib/api/real-estate/featured", () => ({ setPropertyFeatured: vi.fn() }))
vi.mock("@/lib/api/real-estate/real-estate-dashboard", () => ({
  ...overview,
  getRealEstateDashboardErrorMessage: () => "It could not be read.",
}))
vi.mock("@/components/real-estate/real-estate-dashboard/new-real-estate-dropdown", () => ({ NewRealEstateDropdown: () => null }))
vi.mock("@/components/directory/listing-photos-row", () => ({ ListingPhotosRow: () => null }))
vi.mock("@/components/directory/listing-custom-cards", () => ({ ListingCustomCards: () => null }))
vi.mock("@/components/directory/listing-picker", () => ({ ListingPicker: () => null }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<typeof import("@/lib/nav/list-search")>()),
  useListSearchNavigate: () => went.search,
  useOpenRecord: () => went.open,
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children, search, onClick }: { children: React.ReactNode; search: unknown; onClick?: () => void }) => (
    <a
      href="/admin/real-estate"
      data-search={JSON.stringify(search)}
      onClick={(event) => {
        event.preventDefault()
        onClick?.()
      }}
    >
      {children}
    </a>
  ),
  useNavigate: () => went.to,
  useRouter: () => ({ clearCache: vi.fn(), invalidate: vi.fn() }),
}))

import type * as React from "react"

import type { CrmSectionPanels } from "@/components/crm/crm-frame"
import { RealEstateOverview } from "@/components/real-estate/real-estate-dashboard/real-estate-overview"
import {
  RealEstateRecord,
  type RealEstateRecordActions,
} from "@/components/real-estate/real-estate-dashboard/real-estate-record"
import { RealEstateListSection } from "@/components/real-estate/real-estate-dashboard/sections/real-estate-list-section"
import { RentalApplicationsSection } from "@/components/real-estate/real-estate-dashboard/sections/rental-applications-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { SiteRealEstate } from "@/lib/api/real-estate/real-estate"

/**
 * The admin's Real estate dashboard (task polish/18, Parts 3, 6, 9, 10, 15,
 * 17, 18, 26, 37 and 38): what each window names, what each line says, and
 * where each link goes.
 */

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => {}
  Element.prototype.hasPointerCapture = () => false
  for (const group of [said, went, doors, people, overview]) for (const each of Object.values(group)) each.mockReset()
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const text = () => document.body.textContent ?? ""
const title = () => document.querySelector('[data-slot="dialog-title"]')?.textContent
const named = (label: string) =>
  [...document.querySelectorAll<HTMLElement>("button, [role=menuitem], [role=checkbox]")].find(
    (each) => (each.getAttribute("aria-label") ?? each.textContent?.trim()) === label
  )
const click = (label: string) =>
  act(async () => {
    const found = named(label)
    if (!found) throw new Error(`No "${label}" button in: ${[...document.querySelectorAll("button")].map((each) => each.getAttribute("aria-label") ?? each.textContent).join(" | ")}`)
    found.click()
  })
/** A dropdown opens on the keyboard here, since jsdom has no pointer. */
const openMenu = (label: string) =>
  act(async () => {
    const found = named(label)
    if (!found) throw new Error(`No "${label}" menu`)
    found.focus()
    found.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
const frame = (panels: CrmSectionPanels) => (
  <>
    {panels.middle}
    {panels.right?.content}
    {panels.windows}
  </>
)

const property = (changes: Partial<SiteRealEstate> = {}) =>
  ({
    id: "p1",
    title: "Quay Lofts",
    slug: "quay-lofts",
    status: "active",
    deal: "sale",
    priceCents: 90_000_000,
    endReason: null,
    showAsEnded: false,
    submittedAt: new Date("2026-12-20T15:00:00Z"),
    reviewedAt: null,
    endsAt: new Date("2027-03-01T15:00:00Z"),
    endedAt: null,
    createdAt: new Date("2026-12-20T15:00:00Z"),
    updatedAt: new Date("2026-12-20T15:00:00Z"),
    source: "listing",
    changesPropertyId: null,
    kind: null,
    kindId: null,
    neighbourhood: null,
    neighbourhoodId: null,
    lister: { name: "Harbour Realty" },
    listingId: null,
    address: "12 Quay St",
    unit: "",
    hideAddress: false,
    beds: 2,
    baths: 1,
    sizeSqft: 900,
    freeFrom: null,
    leaseKind: null,
    leaseMonths: null,
    furnished: null,
    pets: null,
    includes: [],
    applicationsOn: false,
    videoUrl: "",
    enquiryEmail: "agent@owner.test",
    brokerageName: "",
    agentTitle: null,
    description: "",
    featuredImage: "",
    gallery: [],
    floorPlans: [],
    customValues: {},
    units: [],
    pays: false,
    feeCents: null,
    feeCurrency: null,
    reviewNote: "",
    ...changes,
  }) as unknown as SiteRealEstate

const record = (changes: Record<string, unknown> = {}, of: Partial<SiteRealEstate> = {}) => ({
  property: property(of),
  typedListerName: "",
  postedBy: { name: "Ana Reyes", email: "ana@owner.test" },
  live: null,
  waitingChangeId: null,
  same: null,
  sections: [],
  neighbourhoods: [],
  featured: { on: false, paid: null },
  counts: null,
  timesToCome: { openHouses: 0, viewingTimes: 0 },
  ...changes,
})

const actions = () =>
  ({
    busy: false,
    duplicate: vi.fn(),
    remove: vi.fn(),
    moved: vi.fn().mockResolvedValue(undefined),
    reread: vi.fn().mockResolvedValue(undefined),
    followed: vi.fn(),
  }) satisfies RealEstateRecordActions
const openRecord = async (found: ReturnType<typeof record>) => {
  doors.loadRealEstate.mockResolvedValue(found)
  const tools = actions()
  await draw(<RealEstateRecord propertyId="p1" title="Quay Lofts" kinds={[]} actions={tools} onSaved={vi.fn()} />)
  return tools
}

describe("the open property", () => {
  it("says who sent a waiting property, with their email to write to", async () => {
    await openRecord(record({}, { status: "waiting" }))
    expect(text()).toContain("Posted byAna Reyesana@owner.test")
    expect(document.querySelector('a[href="mailto:ana@owner.test"]')).not.toBeNull()
  })

  it("says who sent a change, above what it changes", async () => {
    await openRecord(record({ live: property() }, { status: "waiting", changesPropertyId: "live", priceCents: 95_000_000 }))
    expect(text().indexOf("Ana Reyes")).toBeGreaterThan(-1)
    expect(text().indexOf("Ana Reyes")).toBeLessThan(text().indexOf("$950,000"))
    await click("Don't approve")
    expect(title()).toBe("Don't approve the change to Quay Lofts?")
  })

  it("opens the property a note names, on the tab its row is on", async () => {
    const tools = await openRecord(
      record({ same: { id: "twin", title: "Quay Lofts again", status: "unpaid" } }, { status: "waiting" })
    )
    const twin = [...document.querySelectorAll("a")].find((each) => each.textContent === "Quay Lofts again")!
    expect(JSON.parse(twin.dataset.search!)).toEqual({ tab: "waiting", open: "twin" })
    await act(async () => twin.click())
    expect(tools.followed).toHaveBeenCalledWith("twin")
  })

  it("opens the change that waits, and says taking the property down drops it", async () => {
    await openRecord(record({ waitingChangeId: "change" }))
    const change = [...document.querySelectorAll("a")].find((each) => each.textContent === "A change to this property")!
    expect(JSON.parse(change.dataset.search!)).toEqual({ tab: "waiting", open: "change" })
    await click("Take it down")
    expect(title()).toBe("Take Quay Lofts down?")
    expect(text()).toContain("The change that is waiting is dropped.")
  })

  it("is amber when the answer was saved and only its email failed", async () => {
    await openRecord(record({}, { status: "waiting" }))
    doors.answerRealEstate.mockResolvedValue({ propertyId: "p1", approved: true, change: false, unpaid: false, emailed: false })
    await click("Approve and publish")
    expect(said.warning).toHaveBeenCalledWith(
      "That is saved, but the email to whoever sent it did not go. Tell them yourself."
    )
    expect(said.error).not.toHaveBeenCalled()
  })

  it("calls the switch Apply form and keeps Applications for the people", async () => {
    await openRecord(
      record({ counts: { views: 4, enquiries: 1, viewings: 0, applications: 3 } }, { deal: "rent", applicationsOn: true })
    )
    expect(text()).toContain("Apply formOn its page")
    expect(text()).toContain("Applications3")
    expect(text()).not.toContain("Rental applications")
  })
})

describe("the Properties list", () => {
  const list = (rows: SiteRealEstate[], search: Record<string, unknown> = {}) =>
    draw(
      <RealEstateListSection
        data={{
          section: "properties",
          kinds: [],
          page: {
            properties: rows,
            counts: {},
            tabCounts: { active: 2, waiting: 1, ended: 0, draft: 0 },
            total: rows.length,
            page: 1,
            pageSize: 50,
          } as never,
        }}
        search={search as never}
        frame={frame}
        onChanged={vi.fn().mockResolvedValue(undefined)}
      />
    )

  it("says a property waits for payment, with the day it was approved and no amber", async () => {
    const approved = new Date("2026-12-02T15:00:00Z")
    await list(
      [property({ status: "unpaid", submittedAt: new Date("2026-11-20T15:00:00Z"), reviewedAt: approved }), property({ id: "p2", title: "Shaw", status: "waiting" })],
      { tab: "waiting" }
    )
    const [unpaid, waiting] = [...document.querySelectorAll("tbody tr")]
    expect(unpaid.textContent).toContain("Waiting for payment")
    expect(unpaid.textContent).toContain("Approved Dec 2")
    expect(unpaid.innerHTML).not.toContain("amber")
    expect(waiting.textContent).toContain("New property")
  })

  it("names the property a delete is about", async () => {
    doors.loadRealEstateDeleteImpact.mockResolvedValue({ properties: 1, changes: 0 })
    await list([property()])
    await click("Delete Quay Lofts")
    expect(title()).toBe("Delete Quay Lofts?")
  })

  it("names the property a change is to", async () => {
    doors.loadRealEstateDeleteImpact.mockResolvedValue({ properties: 0, changes: 1 })
    await list([property({ changesPropertyId: "live", status: "waiting" })], { tab: "waiting" })
    await click("Delete Quay Lofts")
    expect(title()).toBe("Delete the change to Quay Lofts?")
  })

  it("names the one property End is about, and counts the changes that go with several", async () => {
    doors.loadChangesDroppedByEnding.mockResolvedValue(1)
    await list([property(), property({ id: "p2", title: "Shaw" })])
    await click("Mass select")
    await click("Tick Quay Lofts")
    await click("1 selected")
    await click("End")
    expect(title()).toBe("End Quay Lofts?")
    expect(text()).toContain("The change that is waiting is dropped.")
    await click("Cancel")
    await click("Tick Shaw")
    await click("2 selected")
    await click("End")
    expect(doors.loadChangesDroppedByEnding).toHaveBeenLastCalledWith(["p1", "p2"])
    expect(title()).toBe("End 2 properties?")
    expect(text()).toContain("1 change that is waiting is dropped.")
  })
})

describe("Rental applications", () => {
  const application = (changes: Record<string, unknown> = {}) => ({
    id: "a1",
    propertyId: "p1",
    propertyTitle: "Lake flat",
    propertyEnded: false,
    propertyEndedAt: null,
    name: "Theo Grant",
    email: "theo@example.test",
    phone: "416 555 0134",
    moveIn: "2027-02-01",
    people: 2,
    rentedBefore: "Dundas West.",
    references: "My landlord.",
    creditCheckOk: true,
    income: "",
    stage: "contacted",
    refusalSentAt: null,
    files: [],
    createdAt: new Date("2026-12-20T15:00:00Z"),
    ...changes,
  })
  const list = (changes: Record<string, unknown> = {}) =>
    draw(
      <RentalApplicationsSection
        data={{
          section: "applications",
          page: { applications: [application(changes)], total: 1, page: 1, pageSize: 50, property: null } as never,
        }}
        search={{ section: "applications", open: "a1" } as never}
        frame={frame}
        onChanged={vi.fn().mockResolvedValue(undefined)}
      />
    )
  const refuse = async () => {
    await openMenu("StageContacted")
    await click("Not going ahead")
  }

  it("names the person a delete is about", async () => {
    await list()
    await click("Delete Theo Grant")
    expect(title()).toBe("Delete the rental application from Theo Grant?")
  })

  it("gives the day it is deleted once the rental has ended", async () => {
    await list()
    expect(text()).toContain("Deleted 30 days after the property ends, with its files.")
    await list({ propertyEnded: true, propertyEndedAt: new Date("2027-01-04T15:00:00Z") })
    expect(text()).toContain("Deleted on Feb 3, 2027, with its files.")
  })

  it("shows somebody already emailed the day, and offers no second email", async () => {
    await list({ refusalSentAt: new Date("2026-12-21T15:00:00Z") })
    await refuse()
    expect(text()).toContain("They were emailed on Dec 21, 2026, and are not emailed again.")
    expect(document.getElementById("not-going-ahead-email")).toBeNull()
  })

  it("is amber when the stage was saved and only the email failed", async () => {
    people.saveNotGoingAhead.mockResolvedValue({ emailed: false })
    await list()
    await refuse()
    await act(async () => document.getElementById("not-going-ahead-email")!.click())
    await act(async () =>
      [...document.querySelectorAll<HTMLButtonElement>('[data-slot="dialog-footer"] button')].at(-1)!.click()
    )
    expect(people.saveNotGoingAhead).toHaveBeenCalledWith({ id: "a1", emailThem: true })
    expect(said.warning).toHaveBeenCalledWith("Marked as Not going ahead, but the email could not be sent.")
    expect(said.error).not.toHaveBeenCalled()
  })
})

describe("Overview", () => {
  it("opens the list each number counts", async () => {
    overview.loadRealEstateOverview.mockResolvedValue({
      waiting: 3,
      oldestWaiting: null,
      active: 12,
      forSale: 7,
      forRent: 5,
      ending: [],
      enquiriesThisWeek: 9,
      mostViewed: [],
    })
    await draw(
      <RealEstateOverview
        layout={{
          top: { columns: 3, spots: ["waiting-properties", "active-properties", "enquiries-this-week"] },
          bottom: { columns: 1, spots: [null] },
        }}
        onChange={vi.fn()}
      />
    )
    const press = (words: string) =>
      act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.includes(words))!.click())
    await press("Properties and changes to answer")
    await press("7 for sale, 5 for rent")
    await press("People who asked about a property")
    expect(went.to.mock.calls.map(([to]) => to)).toEqual([
      { to: "/admin/real-estate", search: { tab: "waiting" } },
      { to: "/admin/real-estate", search: {} },
      { to: "/admin/real-estate", search: { section: "enquiries" } },
    ])
  })
})
