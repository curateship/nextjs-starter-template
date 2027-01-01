// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  markPairNotDuplicate: vi.fn(),
  mergeDuplicateListings: vi.fn(),
  revokeFeatured: vi.fn(),
  loadAdminSavedList: vi.fn(),
  adminRemoveSavedItem: vi.fn(),
  adminDeleteSavedLists: vi.fn(),
  sendOutreach: vi.fn(),
}))
vi.mock("@/lib/api/directory/duplicates", () => ({ ...api, getDuplicateErrorMessage: String, getDuplicatesErrorMessage: String }))
vi.mock("@/lib/api/directory/featured", () => ({ ...api, getFeaturedErrorMessage: String }))
vi.mock("@/lib/api/directory/saves", () => ({ ...api, getSaveErrorMessage: String, SAVED_COLLECTION_SORT_COLUMNS: ["name"] }))
vi.mock("@/lib/api/directory/outreach", () => ({ ...api, getOutreachErrorMessage: String }))
vi.mock("@/lib/api/directory/listings-dashboard", () => ({ loadListingSends: async () => [] }))
vi.mock("@/lib/api/directory/dashboard-pages", () => ({ getDashboardErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/shared/three-panel/list-tabs", () => ({ ListTabs: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))

import * as React from "react"

import { DuplicatesSection } from "@/components/directory/listings-dashboard/sections/duplicates-section"
import { OutreachSection } from "@/components/directory/listings-dashboard/sections/outreach-section"
import { PlacementsSection } from "@/components/directory/listings-dashboard/sections/placements-section"
import { SavedSection } from "@/components/directory/listings-dashboard/sections/saved-section"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The questions that name what is about to go, and a right-click that offers what the panel does (task polish/38, Parts 10, 24, 25 and 38). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(() => {
  window.localStorage.clear()
  for (const door of Object.values(api)) door.mockReset().mockResolvedValue({})
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const page = { page: 1, pageSize: 50, total: 1 }
const draw = (Section: unknown, data: object, open: string) =>
  act(async () => {
    const Drawn = Section as React.ComponentType<Record<string, unknown>>
    root.render(
      <TooltipProvider>
        <Drawn
          data={data}
          search={{ open }}
          onChanged={async () => undefined}
          frame={(parts: { middle: React.ReactNode; right: { content: React.ReactNode }; windows: React.ReactNode }) => (
            <>
              <div id="middle">{parts.middle}</div>
              <div id="right">{parts.right.content}</div>
              {parts.windows}
            </>
          )}
        />
      </TooltipProvider>
    )
  })
/** The question that is up, never a line's own box. */
const asked = () => document.querySelector("[role=dialog] h2")?.closest("[role=dialog]")?.textContent ?? null
const button = (name: string, within = "body") =>
  [...document.querySelectorAll<HTMLButtonElement>(`${within} button, ${within} [role=menuitem]`)].find(
    (each) => !each.closest("[inert]") && (each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
  )
const click = (name: string, within?: string) =>
  act(async () => {
    const found = button(name, within)
    if (!found) throw new Error(`No "${name}" in: ${[...document.querySelectorAll("button")].map((each) => each.getAttribute("aria-label") ?? each.textContent).join(" | ")}`)
    found.click()
  })
const rightClick = () =>
  act(async () => void document.querySelector("#middle tbody tr")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 5, clientY: 5 })))

const side = (id: string, title: string, address: string) => ({
  id, title, slug: id, address, status: "published", featuredImage: "", phone: "", website: "", owner: null,
  saves: 0, events: 0, deals: 0, jobs: 0, properties: 0, createdAt: new Date("2026-05-01T12:00:00Z"),
})
const pairs = { ...page, pairs: [{ id: "pair", first: side("a", "Joe's", "1 King St"), second: side("b", "Joes", "9 Queen St"), matched: [] }] }

it("asks before two listings are said to be different places, from the footer and from a right-click", async () => {
  await draw(DuplicatesSection, pairs, "pair")
  await click("Not a duplicate", "#right")
  expect(asked()).toContain("Are these two different places?")
  expect(asked()).toContain("Joe's, 1 King St, and Joes, 9 Queen St, both stay as they are. They won't show here as a pair again.")
  expect(api.markPairNotDuplicate).not.toHaveBeenCalled()
  await click("Cancel", "[role=dialog]")
  expect(api.markPairNotDuplicate).not.toHaveBeenCalled()

  // The question gives the keyboard back a moment after it shuts, which would shut the menu.
  await act(async () => void (await new Promise((done) => setTimeout(done, 20))))
  await rightClick()
  await click("Not a duplicate", "[role=menu]")
  expect(api.markPairNotDuplicate).not.toHaveBeenCalled()
  await click("Not a duplicate", "[role=dialog]")
  expect(api.markPairNotDuplicate).toHaveBeenCalledWith("a", "b")
  expect(asked()).toBeNull()
})

it("names the featured spot about to end, and who bought it", async () => {
  const spot = {
    id: "p1", kind: "listing", listingId: "l1", eventId: null, promotionId: null, propertyId: null, planId: "plan", title: "Cafe Uno",
    buyerEmail: "ana@x.com", planName: "Top spot", amountTotal: 4900, currency: "cad", status: "active",
    startsAt: new Date("2099-01-01T12:00:00Z"), endsAt: new Date("2099-02-01T12:00:00Z"), revokeNote: "", renewal: null, paidThrough: null, revokedAt: null,
  }
  await draw(PlacementsSection, { ...page, plans: [], entitlements: [spot], entitlementsTotal: 1, activeCount: 1, revenue: [], spotsTaken: {}, soldPlanIds: [] }, "p1")
  await rightClick()
  await click("End the spot", "[role=menu]")
  expect(asked()).toContain("End the spot for Cafe Uno?")
  expect(asked()).toContain("ana@x.com paid for it. Nothing is refunded.")
  expect(api.revokeFeatured).not.toHaveBeenCalled()
})

const savedList = { id: "s1", name: "Date night", ownerId: "u1", ownerName: "Ana", ownerEmail: "ana@x.com", isPublic: true, itemCount: 2, profileUrl: "https://x.test/ana" }

it("asks before a place comes out of a visitor's list, and names the list about to be deleted", async () => {
  api.loadAdminSavedList.mockResolvedValue({
    ...savedList,
    items: [{ id: "l1", title: "Cafe Uno", address: "1 King St" }],
    properties: [{ id: "h1", title: "Lake flat", address: "" }],
    people: [], places: [],
  })
  await draw(SavedSection, { savedLists: { ...page, collections: [savedList] } }, "s1")
  await click("Take Cafe Uno out of the list")
  expect(asked()).toContain("Take Cafe Uno out of this list?")
  await click("Cancel", "[role=dialog]")
  expect(api.adminRemoveSavedItem).not.toHaveBeenCalled()
  await click("Take Cafe Uno out of the list")
  await click("Take it out", "[role=dialog]")
  expect(api.adminRemoveSavedItem).toHaveBeenCalledWith("s1", { listingId: "l1" })
  expect(button("Take Cafe Uno out of the list")).toBeUndefined()
  await click("Take Lake flat out of the list")
  await click("Take it out", "[role=dialog]")
  expect(api.adminRemoveSavedItem).toHaveBeenLastCalledWith("s1", { propertyId: "h1" })

  await rightClick()
  await click("Delete", "[role=menu]")
  expect(asked()).toContain("Delete Date night?")
  expect(asked()).toContain("Ana made it and loses it, and its public page stops existing. What is saved in it stays on the site.")
})

it("offers a right-clicked listing the invitations its panel does", async () => {
  const row = (id: string, over: object) => ({
    id, title: `Place ${id}`, slug: id, image: "", email: `${id}@x.com`, status: "ready", sentAt: null, sendStatus: null, error: "", property: null, ...over,
  })
  await draw(OutreachSection, { ...page, listings: [row("a", { property: { sentAt: null, sendStatus: null } })] }, "a")
  await rightClick()
  await click("Invite to post properties", "[role=menu]")
  expect(asked()).toContain("Invite Place a to post properties?")
  expect(api.sendOutreach).not.toHaveBeenCalled()
  await click("Send invitation", "[role=dialog]")
  expect(api.sendOutreach).toHaveBeenCalledWith(["a"], "property")
})
