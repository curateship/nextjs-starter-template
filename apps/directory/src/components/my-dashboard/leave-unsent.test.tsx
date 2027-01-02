// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

type Place = { pathname: string; search?: { listing?: string } }
type Move = { current: Place; next: Place }
const router = vi.hoisted(() => ({
  options: null as null | { disabled: boolean; enableBeforeUnload: boolean; shouldBlockFn: (move: Move) => boolean },
  status: "idle",
  proceed: vi.fn(),
  reset: vi.fn(),
}))
vi.mock("@tanstack/react-router", async (actual) => ({
  ...(await actual<object>()),
  useRouter: () => ({ invalidate: vi.fn() }),
  useNavigate: () => vi.fn(),
  useBlocker: (options: NonNullable<typeof router.options>) => {
    router.options = options
    return { status: router.status, proceed: router.proceed, reset: router.reset }
  },
}))
vi.mock("@/components/events/owner-events", () => ({ OwnerEventsCard: () => null }))
vi.mock("@/components/promotions/owner-deals", () => ({ OwnerDealsCard: () => null }))
vi.mock("@/components/jobs/owner-jobs", () => ({ OwnerJobsCard: () => null }))
vi.mock("@/components/jobs/owner-applicants-dialog", () => ({ OwnerApplicantsDialog: () => null }))
vi.mock("@/components/real-estate/owner-people-dialog", () => ({ OwnerPeopleDialog: () => null }))
vi.mock("@/components/directory/listing-views-panel", () => ({ ListingViewsPanel: () => null }))

import { BusinessContext } from "@/components/my-dashboard/business-layout"
import { BusinessListing } from "@/components/my-dashboard/business-pages"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { OwnedListing } from "@/lib/api/directory/claims"
import { blankListingHours } from "@/lib/directory/listing-details"
import type { BusinessData } from "@/lib/my-dashboard/business"

/** Leaving the business dashboard with changes nobody sent asks first (task polish/38, Part 32). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)

const owned = (claimId: string, title: string, more: object = {}) => ({
  claimId,
  listingId: claimId,
  title,
  slug: claimId,
  metaDescription: "",
  featuredImage: "/media/a.jpg",
  status: "published",
  featured: { active: false, endsAt: null, monthly: null },
  contactLinks: { address: "", menuLinks: [], socialLinks: [] },
  gallery: [],
  customValues: {},
  category: null,
  body: { type: "doc", content: [] },
  hours: blankListingHours(),
  siteName: "Alpha",
  siteId: "alpha",
  siteUrl: "http://alpha.test",
  badgesEnabled: false,
  pendingRequestId: null,
  pendingChanges: null,
  changeRefused: null,
  rank: null,
  awards: { open: [], badges: [] },
  ...more,
})
const diner = owned("diner", "Joe's Diner")
const bar = owned("bar", "Joe's Bar", { pendingRequestId: "r1", pendingChanges: { title: "Joe's Wine Bar" } })
const data = { desk: { words: { title: "", intro: "" }, inbox: [], form: { sections: [], categories: [] }, changes: [], questions: [], saidClosed: [] } } as unknown as BusinessData
const draw = (listing: object = diner) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <BusinessContext.Provider value={{ data, listing: listing as OwnedListing, search: {} }}>
          <BusinessListing />
        </BusinessContext.Provider>
      </TooltipProvider>
    )
  )
const type = (id: string, value: string) =>
  act(async () => {
    const input = document.getElementById(id) as HTMLInputElement
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
const button = (name: string) => [...document.querySelectorAll("button")].find((each) => each.textContent === name)!

beforeEach(async () => {
  router.status = "idle"
  vi.clearAllMocks()
  await draw()
})
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
})

it("asks nothing while the boxes are as they opened, a waiting change too", async () => {
  await draw(bar)
  expect(router.options!.disabled).toBe(true)
  await draw()
  expect(router.options!.disabled).toBe(true)
  await type("owner-title-diner", "Joe's Cafe")
  expect(router.options!.disabled).toBe(false)
  expect(router.options!.enableBeforeUnload).toBe(true)
  await type("owner-title-diner", "Joe's Diner")
  expect(router.options!.disabled).toBe(true)
})

it("asks for another entry or another listing, and never for this page's own address", async () => {
  await type("owner-title-diner", "Joe's Cafe")
  const here = "/my/business/listing"
  const move = (pathname: string, listing?: string) =>
    router.options!.shouldBlockFn({ current: { pathname: here }, next: { pathname, search: { listing } } })
  expect(move(here)).toBe(false)
  expect(move(here, "diner")).toBe(false)
  expect(move(here, "bar")).toBe(true)
  expect(move("/my/business/deals", "diner")).toBe(true)
})

it("names the listing with changes, and leaves only on Leave", async () => {
  await type("owner-title-diner", "Joe's Cafe")
  router.status = "blocked"
  await draw()
  expect(document.querySelector("[role=dialog]")!.textContent).toContain("Leave without sending?")
  expect(document.querySelector("[role=dialog]")!.textContent).toContain("Your changes to Joe's Diner have not been sent")
  await act(async () => button("Keep editing").click())
  expect(router.reset).toHaveBeenCalled()
  expect(router.proceed).not.toHaveBeenCalled()
  await act(async () => button("Leave").click())
  expect(router.proceed).toHaveBeenCalled()
})
