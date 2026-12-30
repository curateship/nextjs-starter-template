// @vitest-environment jsdom
import { act } from "react"
import type * as React from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

type Move = { current: { pathname: string }; next: { pathname: string } }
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

import { MyListings } from "@/components/directory/my-listings"
import { TooltipProvider } from "@/components/ui/tooltip"
import { blankListingHours } from "@/lib/directory/listing-details"

/** Leaving My listings with changes nobody sent asks first (task polish/38, Part 32). */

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
const draw = () =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <MyListings
          {...({
            listings: [owned("diner", "Joe's Diner"), owned("bar", "Joe's Bar", { pendingRequestId: "r1", pendingChanges: { title: "Joe's Wine Bar" } })],
            people: { pages: [], claimable: [] },
            ownerEvents: {},
            ownerDeals: {},
            ownerJobs: {},
            ownerProperties: { mayPost: [], properties: {} },
            onSale: { listingIds: [], propertyIds: [], eventSiteIds: [], dealSiteIds: [] },
            directoryOn: true,
          } as unknown as React.ComponentProps<typeof MyListings>)}
        />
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

it("asks nothing while every card is as it opened, a waiting change too", async () => {
  expect(router.options!.disabled).toBe(true)
  await type("owner-title-diner", "Joe's Cafe")
  expect(router.options!.disabled).toBe(false)
  expect(router.options!.enableBeforeUnload).toBe(true)
  await type("owner-title-diner", "Joe's Diner")
  expect(router.options!.disabled).toBe(true)
})

it("asks for another page, and never for this page's own windows", async () => {
  await type("owner-title-diner", "Joe's Cafe")
  const move = (pathname: string) => router.options!.shouldBlockFn({ current: { pathname: "/my-listings" }, next: { pathname } })
  expect(move("/my-listings")).toBe(false)
  expect(move("/saved-listings")).toBe(true)
})

it("names each listing with changes, and leaves only on Leave", async () => {
  await type("owner-title-diner", "Joe's Cafe")
  await type("owner-title-bar", "Joe's Pub")
  router.status = "blocked"
  await draw()
  expect(document.querySelector("[role=dialog]")!.textContent).toContain("Leave without sending?")
  expect(document.querySelector("[role=dialog]")!.textContent).toContain("Your changes to Joe's Diner and Joe's Bar have not been sent")
  await act(async () => button("Keep editing").click())
  expect(router.reset).toHaveBeenCalled()
  expect(router.proceed).not.toHaveBeenCalled()
  await act(async () => button("Leave").click())
  expect(router.proceed).toHaveBeenCalled()
})
