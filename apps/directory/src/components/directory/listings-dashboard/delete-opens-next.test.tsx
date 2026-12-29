// @vitest-environment jsdom

import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router"
import { act, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const { gone, remove, never } = vi.hoisted(() => {
  const gone = new Set<string>()
  return {
    gone,
    remove: async (ids: string[]) => {
      ids.forEach((id) => gone.add(id))
      return { done: ids, kept: [] }
    },
    never: () => new Promise<never>(() => undefined),
  }
})

vi.mock("@/lib/api/directory/listings", async (original) => ({
  ...(await original<object>()),
  loadListingDeleteImpact: async () => ({}),
  removeListings: remove,
}))
vi.mock("@/lib/api/directory/guides", async (original) => ({
  ...(await original<object>()),
  loadGuideForEdit: never,
  removeGuides: remove,
}))
vi.mock("@/lib/api/directory/awards", async (original) => ({
  ...(await original<object>()),
  loadAwardForEdit: never,
  removeAwards: remove,
}))
vi.mock("@/lib/api/promotions/promotions", async (original) => ({
  ...(await original<object>()),
  loadPromotionForEdit: never,
  removePromotions: remove,
}))
vi.mock("@/lib/api/events/events", async (original) => ({
  ...(await original<object>()),
  loadEventDeleteImpact: async () => ({ going: 0, waiting: 0 }),
  removeEvents: remove,
}))
vi.mock("@/lib/api/events/festivals", async (original) => ({ ...(await original<object>()), removeFestivals: remove }))
vi.mock("@/lib/api/jobs/jobs", async (original) => ({
  ...(await original<object>()),
  loadJobDeleteImpact: async () => ({ jobs: 1, changes: 0, applications: 0 }),
  removeApplications: remove,
  removeJobs: remove,
}))
vi.mock("@/lib/api/directory/categories", async (original) => ({ ...(await original<object>()), loadCategories: never }))
vi.mock("@/lib/api/directory/listings-dashboard", async (original) => ({
  ...(await original<object>()),
  loadListingsCounts: never,
  loadListingsDashboardPage: never,
  loadListingsWidgets: never,
}))
vi.mock("@/lib/api/events/events-dashboard", async (original) => ({
  ...(await original<object>()),
  loadEventsCounts: never,
  loadEventsDashboardPage: never,
  loadEventsWidgets: never,
}))
vi.mock("@/lib/api/jobs/jobs-dashboard", async (original) => ({
  ...(await original<object>()),
  loadJobsCounts: never,
  loadJobsDashboardPage: never,
  loadJobsWidgets: never,
}))
vi.mock("@/components/directory/listings-dashboard/delete-words", () => ({ deleteWords: () => "It goes for good." }))
vi.mock("@/components/directory/listings-dashboard/listings-tabs", async (original) => ({
  ...(await original<object>()),
  ListingsTabs: () => null,
}))
// The records on the right are not what is tested. Needs work is deleted from its record's ⋮.
vi.mock("@/components/directory/listings-dashboard/records/listing-record", () => ({
  ListingRecord: ({ title, actions }: { title: string; actions: { remove: () => void } }) => (
    <button onClick={actions.remove}>Delete {title}</button>
  ),
}))
vi.mock("@/components/events/events-dashboard/event-record", () => ({ EventRecord: () => null }))
vi.mock("@/components/events/events-dashboard/festival-record", () => ({ FestivalRecord: () => null }))
// Rejecting an owner's job takes it out of every list, as a delete does.
vi.mock("@/components/jobs/jobs-dashboard/job-record", () => ({
  JobRecord: ({ jobId, title, actions }: { jobId: string; title: string; actions: { moved: (to: null) => Promise<void> } }) => (
    <button onClick={() => void remove([jobId]).then(() => actions.moved(null))}>Reject {title}</button>
  ),
}))
vi.mock("@/components/shared/three-panels", async (original) => ({
  ...(await original<object>()),
  ThreePanels: ({ middle, right }: { middle: { content: ReactNode }; right?: { content: ReactNode } }) => (
    <>
      {middle.content}
      {right?.content}
    </>
  ),
}))

import { ListingsDashboard } from "@/components/directory/listings-dashboard/listings-dashboard"
import type { ListingsLoaded } from "@/components/directory/listings-dashboard/load-section"
import { EventsDashboard } from "@/components/events/events-dashboard/events-dashboard"
import type { EventsLoaded } from "@/components/events/events-dashboard/load-section"
import { JobsDashboard } from "@/components/jobs/jobs-dashboard/jobs-dashboard"
import type { JobsLoaded } from "@/components/jobs/jobs-dashboard/load-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { ListingsSearch } from "@/lib/directory/listings-dashboard-search"
import type { EventsSearch } from "@/lib/events/events-dashboard-search"
import type { JobsSearch } from "@/lib/jobs/jobs-dashboard-search"

/**
 * Deleting the open record takes its row out of the list and opens the next
 * one. It runs on a real router with a list that takes a moment to read,
 * because both halves of the fault were about that moment: the deleted row
 * stayed in the list, or the right panel opened the deleted record again
 * (Tyler, 26 Dec 2026: "Test and fix them").
 */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = vi.fn()
Element.prototype.hasPointerCapture = () => false
window.scrollTo = vi.fn() as never
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const at = new Date("2026-12-01T12:00:00Z")
/** Enough of every kind of record for its row to be drawn. */
const row = (id: string, title: string) => ({
  id,
  title,
  name: title,
  slug: id,
  status: "published",
  coverImage: "",
  featuredImage: "",
  intro: "",
  summary: "",
  createdAt: at,
  updatedAt: at,
  views: 0,
  categories: [],
  gaps: [],
  listings: 0,
  shown: 0,
  events: 0,
  dates: "",
  questions: 0,
  stage: "open",
  opensDate: "2026-12-01",
  opensTime: "09:00",
  closesDate: "2026-12-31",
  closesTime: "17:00",
  resultsAt: null,
  listingTitle: "Azul",
  listingStatus: "published",
  dealType: "",
  endedAt: null,
  times: {},
  ownerUserId: null,
  featured: false,
  featuredNow: false,
  visibility: "public",
  placeName: "The Rex",
  startDate: "2026-12-30",
  startTime: "19:00",
  nextStart: "2026-12-30T19:00",
  endDate: null,
  endTime: null,
  seriesDates: { total: 0, upcoming: 0 },
  repeat: null,
  festival: null,
  scheduleStatus: "scheduled",
  kind: null,
  place: { name: "Azul", image: "" },
  applications: 0,
  changesJobId: null,
  submittedAt: at,
  closesAt: null,
  closedAt: null,
  email: "someone@example.test",
  jobTitle: "Line cook",
})

function page(list: string) {
  const rows = [row("first", "First one"), row("second", "Second one"), row("third", "Third one")].filter((each) => !gone.has(each.id))
  return {
    [list]: rows,
    total: rows.length,
    page: 1,
    pageSize: 50,
    now: "2026-12-26T12:00",
    today: "2026-12-26",
    statusCounts: { published: rows.length, draft: 0, closed: 0 },
    tabCounts: { upcoming: rows.length, past: 0, draft: 0, open: rows.length, waiting: 0, closed: 0 },
  }
}

let root: Root
let host: HTMLDivElement
beforeEach(() => {
  gone.clear()
  window.localStorage.clear()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const wait = (ms = 120) => act(async () => void (await new Promise((done) => setTimeout(done, ms))))
const click = (name: string) =>
  act(async () =>
    [...document.querySelectorAll("button")]
      .filter((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
      .at(-1)!
      .click()
  )

it.each([
  ["Listings", "listings", undefined, "listings", "Delete listing"],
  ["Needs work", "listings", "needsWork", "listings", "Delete listing"],
  ["Guides", "listings", "guides", "guides", "Delete guide"],
  ["Awards", "listings", "votes", "awards", "Delete award"],
  ["Promotions", "listings", "promotions", "promotions", "Delete deal"],
  ["Events", "events", undefined, "events", "Delete event"],
  ["Festivals", "events", "festivals", "festivals", "Delete festival"],
  ["Jobs", "jobs", undefined, "jobs", "Delete job"],
  ["Applications", "jobs", "applications", "applications", "Delete application"],
  ["A rejected job", "jobs", undefined, "jobs", null],
])("%s: the deleted row goes and the next record opens", async (_name, dashboard, section, list, confirm) => {
  const rootRoute = createRootRoute()
  // The signed-in layer the dashboards sit in, whose data the rows read.
  const signedIn = createRoute({ getParentRoute: () => rootRoute, id: "_authenticated", loader: () => ({ user: { id: "u1" }, workspaces: { workspaces: [] } }) })
  const route = createRoute({
    getParentRoute: () => signedIn,
    path: `/admin/${dashboard}`,
    validateSearch: (search: Record<string, unknown>) => search,
    // The same as the real routes: opening a record does not read the list again.
    loaderDeps: ({ search: { open: _open, ...rest } }) => rest,
    loader: async () => {
      const loaded = { section: section ?? dashboard, page: page(list), categories: [], types: [], customSections: [], kinds: [] }
      await new Promise((done) => setTimeout(done, 30))
      return loaded
    },
    component: function Shown() {
      const loaded = route.useLoaderData() as unknown
      const search = route.useSearch() as unknown
      return dashboard === "events" ? (
        <EventsDashboard loaded={loaded as EventsLoaded} search={search as EventsSearch} />
      ) : dashboard === "jobs" ? (
        <JobsDashboard loaded={loaded as JobsLoaded} search={search as JobsSearch} />
      ) : (
        <ListingsDashboard loaded={loaded as ListingsLoaded} search={search as ListingsSearch} />
      )
    },
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([signedIn.addChildren([route])]),
    history: createMemoryHistory({ initialEntries: [`/admin/${dashboard}?open=first${section ? `&section=${section}` : ""}`] }),
  })
  await act(async () =>
    root.render(
      <TooltipProvider>
        <RouterProvider router={router as never} />
      </TooltipProvider>
    )
  )
  await wait()
  expect(host.querySelector("tbody")?.textContent).toContain("First one")

  await click(confirm ? "Delete First one" : "Reject First one")
  if (confirm) await click(confirm)
  await wait(200)

  expect(host.querySelector("tbody")?.textContent).not.toContain("First one")
  expect(host.querySelector("tbody")?.textContent).toContain("Second one")
  expect(router.state.location.search).toMatchObject({ open: "second" })
})
