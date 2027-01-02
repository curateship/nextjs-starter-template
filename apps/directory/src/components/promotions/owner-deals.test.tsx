// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const doors = vi.hoisted(() => ({
  withdrawMyDeal: vi.fn(),
  sendMyDealAgain: vi.fn(),
  sendChangeToMyDeal: vi.fn(),
  sendDealForMyListing: vi.fn(),
  endMyDeal: vi.fn(),
  loadMyListingHours: vi.fn(),
  changeMyListingEvent: vi.fn(),
}))
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ invalidate: vi.fn() }) }))
vi.mock("@/lib/api/directory/featured", () => ({ getFeaturedErrorMessage: String }))
vi.mock("@/lib/api/promotions/claims", () => ({}))
vi.mock("@/lib/api/promotions/owner", () => ({ ...doors, getOwnerDealErrorMessage: String }))
vi.mock("@/lib/api/events/submissions", () => ({ ...doors, getEventSubmissionErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

import { OwnerEventsCard } from "@/components/events/owner-events"
import { OwnerDealsCard } from "@/components/promotions/owner-deals"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { OwnedListing } from "@/lib/api/directory/claims"
import type { OwnerEvent } from "@/lib/api/events/submissions"
import type { OwnerDeal } from "@/lib/api/promotions/owner"
import { blankListingHours } from "@/lib/directory/listing-details"

/** Withdraw and Fix on an owner's deals and events, on the business dashboard (polish/21, Part 3). */

const listing = { claimId: "claim", listingId: "l1", siteId: "s1", title: "Café Luna", siteName: "Alpha", siteUrl: "" } as OwnedListing
const content = {
  title: "Free cookie",
  description: "All week.",
  coverImage: "",
  startDate: "2026-12-26",
  endDate: null,
  code: "",
  smallPrint: "",
  dealType: "free_item",
  amount: null,
  headline: "Free cookie",
  times: blankListingHours(),
  takesClaims: false,
  claimLimit: null,
  membersOnly: false,
}
const live = {
  id: "p1",
  slug: "free-cookie",
  stage: "on" as const,
  endedEarly: false,
  featured: false,
  changeWaiting: false,
  changeRefused: null,
  views: 0,
  codeTaps: null,
  content,
}
const deal = (over: Partial<OwnerDeal>): OwnerDeal => ({
  requestId: "r1",
  status: "pending",
  title: "Free cookie",
  headline: "Free cookie",
  startDate: "2026-12-26",
  endDate: null,
  reviewNote: "",
  refusedAt: null,
  sent: null,
  live: null,
  ...over,
})

let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  for (const door of Object.values(doors)) door.mockReset()
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const show = (one: OwnerDeal, dealsOn = true) =>
  draw(<OwnerDealsCard listing={listing} owner={{ deals: { l1: [one] }, sites: { s1: { dealsOn, zone: "Eastern Time" } }, sellsMemberships: false }} featuredOnSale />)
const rowButtons = () => [...document.querySelectorAll<HTMLButtonElement>("li button")].map((each) => each.getAttribute("aria-label") ?? each.textContent)
const click = (name: string, within = "button") =>
  act(async () =>
    [...document.querySelectorAll<HTMLButtonElement>(within)].filter((each) => (each.getAttribute("aria-label") ?? each.textContent) === name).at(-1)!.click()
  )

it("gives each state its own buttons, each naming the deal", async () => {
  await show(deal({}))
  expect(rowButtons()).toEqual(["Withdraw Free cookie"])
  await show(deal({ status: "approved", live }))
  expect(rowButtons()).toEqual(["Feature this deal, Free cookie", "Change Free cookie", "End Free cookie now", "Copy link"])
  await show(deal({ status: "approved", live: { ...live, changeWaiting: true } }))
  expect(rowButtons()).toEqual(["Feature this deal, Free cookie", "End Free cookie now", "Withdraw your change to Free cookie", "Copy link"])
  await show(deal({ status: "approved", live: { ...live, stage: "ended" } }))
  expect(rowButtons()).toEqual(["Run Free cookie again"])
  await show(deal({ status: "rejected", reviewNote: "Say which days.", sent: content }))
  expect(rowButtons()).toEqual(["Fix Free cookie"])
  // With the Deals page off there is nowhere to send a fix, and Withdraw still works.
  await show(deal({ status: "rejected", sent: content }), false)
  expect(rowButtons()).toEqual([])
  await show(deal({}), false)
  expect(rowButtons()).toEqual(["Withdraw Free cookie"])
})

it("asks before withdrawing, and says what stays", async () => {
  doors.withdrawMyDeal.mockResolvedValue({ withdrawn: true })
  await show(deal({ status: "approved", live: { ...live, changeWaiting: true } }))
  await click("Withdraw your change to Free cookie")
  expect(doors.withdrawMyDeal).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Withdraw your change to Free cookie?")
  expect(document.body.textContent).toContain("The change is dropped, and the live deal stays exactly as it is.")
  await click("Withdraw")
  expect(doors.withdrawMyDeal).toHaveBeenCalledWith("r1")
})

it("opens Fix filled in with what was sent, and sends the same request again", async () => {
  doors.sendMyDealAgain.mockResolvedValue({ sent: true })
  await show(deal({ status: "rejected", sent: content }))
  await click("Fix Free cookie")
  expect(document.querySelector<HTMLInputElement>("#owner-deal-title")?.value).toBe("Free cookie")
  await click("Send for approval")
  expect(doors.sendMyDealAgain).toHaveBeenCalledWith(expect.objectContaining({ requestId: "r1", title: "Free cookie", description: "All week." }))
  expect(doors.sendDealForMyListing).not.toHaveBeenCalled()
})

it("fixes an event that was not approved the same way", async () => {
  doors.changeMyListingEvent.mockResolvedValue({ sent: true })
  const event = {
    id: "e1",
    status: "rejected",
    title: "Open mic",
    startDate: "2026-12-30",
    startTime: "20:00",
    endTime: null,
    description: "Bring a song.",
    coverImage: "",
    reviewNote: "Which stage?",
    eventId: null,
    eventSlug: null,
  } as unknown as OwnerEvent
  await draw(<OwnerEventsCard listing={listing} owner={{ events: { l1: [event] }, sites: { s1: { eventsOn: true, today: "2026-12-25" } } }} featuredOnSale />)
  expect(rowButtons()).toEqual(["Fix Open mic"])
  await click("Fix Open mic")
  expect(document.body.textContent).toContain("Fix Open mic")
  await click("Send for approval")
  expect(doors.changeMyListingEvent).toHaveBeenCalledWith(expect.objectContaining({ id: "e1", title: "Open mic", startTime: "20:00" }))
})
