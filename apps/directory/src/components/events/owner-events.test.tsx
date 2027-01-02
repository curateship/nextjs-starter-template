// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate: vi.fn() }),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/api/directory/featured", () => ({
  loadEventFeaturedPurchase: vi.fn(),
  startEventFeaturedCheckout: vi.fn(),
  getFeaturedErrorMessage: String,
}))
vi.mock("@/lib/api/events/submissions", () => ({
  sendEventForMyListing: vi.fn(),
  loadMyEventPeople: async () => ({ signedUp: 12, waiting: 1 }),
  getEventSubmissionErrorMessage: (error: unknown) => String(error),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: vi.fn(),
  dismissErrorToast: vi.fn(),
}))

import { TooltipProvider } from "@/components/ui/tooltip"
import { sendEventForMyListing } from "@/lib/api/events/submissions"
import { showErrorToast } from "@/lib/toast/error-toast"
import { OwnerEventsCard } from "@/components/events/owner-events"
import type { OwnerEvent, OwnerEvents } from "@/lib/api/events/submissions"
import type { OwnedListing } from "@/lib/api/directory/claims"

/**
 * The views line under an owner's own event on the business dashboard: both counts on a
 * published event, and nothing at all while it has no page.
 */

const listing = {
  claimId: "claim-1",
  listingId: "listing-1",
  title: "Café Luna",
  slug: "cafe-luna",
  metaDescription: "",
  featuredImage: "",
  status: "published",
  featured: { active: false, endsAt: null },
  contactLinks: { address: "", menuLinks: [], socialLinks: [] },
  body: { type: "doc", content: [] },
  siteName: "Alpha",
  siteId: "site-1",
  siteUrl: "https://alpha.example.test",
  badgesEnabled: false,
  pendingRequestId: null,
} as unknown as OwnedListing

function ownerEvent(overrides: Partial<OwnerEvent>): OwnerEvent {
  return {
    id: "submission-1",
    status: "approved",
    title: "Open mic",
    startDate: "2026-09-25",
    startTime: "20:00",
    endTime: "23:00",
    description: "",
    coverImage: "",
    reviewNote: "",
    changeRefused: null,
    refusedAt: null,
    missing: [],
    eventSlug: "open-mic",
    eventId: "event-1",
    featured: false,
    views: { recent: 12, all: 48 },
    changeWaiting: false,
    withdrawn: false,
    ended: false,
    signUps: null,
    createdAt: new Date("2026-09-20T12:00:00.000Z"),
    ...overrides,
  }
}

function owner(events: OwnerEvent[]): OwnerEvents {
  return {
    events: { "listing-1": events },
    sites: { "site-1": { eventsOn: true, today: "2026-09-24" } },
  }
}

let host: HTMLDivElement
let root: Root

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.clearAllMocks()
})

async function show(events: OwnerEvent[], featuredOnSale = true) {
  await act(async () =>
    root.render(<TooltipProvider><OwnerEventsCard listing={listing} owner={owner(events)} featuredOnSale={featuredOnSale} /></TooltipProvider>)
  )
}

describe("where an owner's event stands", () => {
  it.each([
    ["Approved", {}],
    ["Ended", { ended: true }],
    ["Withdrawn", { ended: true, withdrawn: true }],
    ["Waiting for approval", { ended: true, status: "pending" as const }],
  ])("says %s", async (words, over) => {
    await show([ownerEvent(over)])
    expect(host.querySelector("li [data-slot=badge]")?.textContent).toBe(words)
  })

  it("has a Feature button only with a plan on sale, or a spot it already has", async () => {
    await show([ownerEvent({})], false)
    expect(host.textContent).not.toContain("Feature")
    // Over already, so there is nothing to sell.
    await show([ownerEvent({ ended: true })])
    expect(host.textContent).not.toContain("Feature")
    await show([ownerEvent({ featured: true })], false)
    expect(host.textContent).toContain("Featured now")
    await show([ownerEvent({})], true)
    expect(host.textContent).toContain("Feature this event")
  })
})

describe("an owner's view counts", () => {
  it("shows the last 30 days and all time on a published event", async () => {
    await show([ownerEvent({})])
    expect(host.textContent).toContain("12 views in 30 days · 48 all time")
  })

  it("says one view rather than 1 views", async () => {
    await show([ownerEvent({ views: { recent: 1, all: 1 } })])
    expect(host.textContent).toContain("1 view in 30 days · 1 all time")
  })

  it("shows 0 for a page nobody has opened yet", async () => {
    await show([ownerEvent({ views: { recent: 0, all: 0 } })])
    expect(host.textContent).toContain("0 views in 30 days · 0 all time")
  })

  it("shows no count at all while the event is still waiting", async () => {
    await show([
      ownerEvent({
        status: "pending",
        eventSlug: null,
        eventId: null,
        views: null,
      }),
    ])
    expect(host.textContent).toContain("Waiting for approval")
    expect(host.textContent).not.toContain("all time")
  })
})

const button = (name: string) =>
  [...document.querySelectorAll("button")].filter((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name).at(-1)
const click = (name: string) => act(async () => button(name)!.click())

describe("who's coming", () => {
  const people = (count: number) => Array.from({ length: count }, (_, index) => ({ name: `Guest ${index}`, email: `g${index}@x.com`, answer: "", signedUpAt: new Date(0) }))
  const names = () => [...host.querySelectorAll("li li")].length

  it("opens on five of a long list, and shows them all on a click", async () => {
    await show([ownerEvent({ signUps: { seats: null, people: people(80) } })])
    expect(host.textContent).toContain("Who's coming: 80 signed up")
    expect(names()).toBe(5)
    await click("Show all 80")
    expect(names()).toBe(80)
    await click("Show fewer")
    expect(names()).toBe(5)
  })

  it("shows five or fewer with no button", async () => {
    await show([ownerEvent({ signUps: { seats: null, people: people(5) } })])
    expect(names()).toBe(5)
    expect(button("Show all 5")).toBeUndefined()
  })
})

it("says how many people Withdraw leaves untold", async () => {
  await show([ownerEvent({})])
  await click("Withdraw Open mic")
  expect(document.querySelector("[role=dialog]")?.textContent).toContain("Open mic comes off the Events page at once.")
  expect(document.querySelector("[role=dialog]")?.textContent).toContain("12 people are signed up")
})

it("puts the cursor in the first wrong box of Add event, with no pop-up", async () => {
  await show([])
  await click("Add event")
  await act(async () => [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((each) => each.textContent?.includes("Send"))!.click())
  const wrong = [...document.querySelectorAll<HTMLElement>("[role=dialog] [aria-invalid=true]")]
  expect(wrong.length).toBeGreaterThan(1)
  expect(document.activeElement).toBe(wrong[0])
  expect(showErrorToast).not.toHaveBeenCalled()
  expect(sendEventForMyListing).not.toHaveBeenCalled()
})
