// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  saveNewListing: vi.fn(),
  saveNewEvent: vi.fn(),
  saveFeaturedPlanAction: vi.fn(),
  removeFeaturedPlan: vi.fn(),
  loadFeaturedAdmin: vi.fn(),
  said: vi.fn(),
}))
vi.mock("@/lib/api/directory/site-settings", () => ({ loadSiteSettings: () => new Promise<never>(() => undefined) }))
vi.mock("@/lib/api/directory/listings", () => ({ ...api, getListingErrorMessage: String }))
vi.mock("@/lib/api/events/events", () => ({ ...api, getEventErrorMessage: String }))
vi.mock("@/lib/api/directory/featured", () => ({ ...api, getFeaturedErrorMessage: String }))
vi.mock("@/lib/api/directory/categories", () => ({ loadCategories: async () => [] }))
vi.mock("@/lib/api/real-estate/real-estate", () => ({ loadRealEstateNeighbourhoods: async () => [] }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.said, dismissErrorToast: vi.fn() }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useNavigate: () => vi.fn(),
  useRouter: () => ({ invalidate: vi.fn() }),
}))

import type * as React from "react"

import { FeaturedPlanView } from "@/components/directory/listings-dashboard/featured-plans"
import { NewListingDropdown } from "@/components/directory/listings-dashboard/new-listing-dropdown"
import { NewEventDropdown } from "@/components/events/events-dashboard/new-event-dropdown"
import { SiteSettingsProvider } from "@/components/directory/dashboard-settings/site-settings"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Windows that say what is wrong under the box and put the cursor there (task polish/38, Parts 16 and 18). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
beforeEach(() => {
  for (const door of Object.values(api)) door.mockReset().mockResolvedValue({ id: "new" })
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider><SiteSettingsProvider>{node}</SiteSettingsProvider></TooltipProvider>))
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const button = (name: string) =>
  [...document.querySelectorAll("button")].filter((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name).at(-1)
const click = (name: string) =>
  act(async () => {
    const found = button(name)
    if (!found) throw new Error(`No "${name}" button`)
    found.click()
  })
const problem = (id: string) => (box(id).getAttribute("aria-invalid") === "true" ? document.getElementById(`${id}-problem`)?.textContent : null)

describe("a New … window", () => {
  it("marks the empty name, and opens again with nothing marked", async () => {
    await draw(<NewListingDropdown />)
    await click("New listing")
    expect(problem("new-listing-title")).toBeNull()
    await click("Create listing")
    expect(problem("new-listing-title")).toBe("Give the listing a name.")
    expect(document.activeElement).toBe(box("new-listing-title"))
    expect(api.said).not.toHaveBeenCalled()
    expect(api.saveNewListing).not.toHaveBeenCalled()
    await click("New listing")
    await click("New listing")
    expect(problem("new-listing-title")).toBeNull()
    await type("new-listing-title", "Cafe Uno")
    await click("Create listing")
    expect(api.saveNewListing).toHaveBeenCalledWith({ title: "Cafe Uno", slug: undefined, typeId: null, categoryId: null })
  })

  it("marks an event's title, day and time, and goes to the first one wrong", async () => {
    await draw(<NewEventDropdown />)
    await click("New event")
    await type("new-event-title", "Open mic")
    await click("Create event")
    expect([problem("new-event-title"), document.getElementById("new-event-day-problem")?.textContent, problem("new-event-time")]).toEqual([
      null,
      "Pick the day it starts.",
      "Pick the time it starts.",
    ])
    expect(document.activeElement).toBe(box("new-event-day"))
    expect(api.saveNewEvent).not.toHaveBeenCalled()
  })
})

describe("a featured plan in the ⋮", () => {
  const plan = {
    id: "p1", kind: "listing", name: "Top spot", description: "", priceCents: 4900, currency: "cad", durationDays: 30,
    categoryId: null, categoryName: null, categorySpots: null, priority: 0, active: true, renewsMonthly: false,
  } as unknown as React.ComponentProps<typeof FeaturedPlanView>["plan"]
  const open = (shown: { taken: number; sold: boolean }) =>
    draw(<FeaturedPlanView kinds={["listing", "deal"]} plan={plan} {...shown} onLeave={vi.fn()} onSaved={vi.fn()} />)

  it("says what each box takes, and goes to the first wrong one", async () => {
    await open({ taken: 0, sold: false })
    await type("featured-plan-price", "49.999")
    await type("featured-plan-currency", "dollars")
    await type("featured-plan-days", "0")
    await type("featured-plan-priority", "1.5")
    await click("What it sells")
    expect(box("featured-plan-priority")).toBeNull()
    await click("Save changes")
    await act(() => new Promise(requestAnimationFrame))
    expect(["name", "priority", "price", "currency", "days"].map((each) => problem(`featured-plan-${each}`))).toEqual([
      null,
      "Type a whole number from -10,000 to 10,000.",
      "Type a price above 0, up to 1,000,000, with at most two decimals.",
      "Type three letters, such as CAD.",
      "Type a whole number from 1 to 3650.",
    ])
    expect(document.activeElement).toBe(box("featured-plan-priority"))
    expect(api.said).not.toHaveBeenCalled()
    expect(api.saveFeaturedPlanAction).not.toHaveBeenCalled()
    for (const [id, value] of [["price", "49.99"], ["currency", "cad"], ["days", "3650"], ["priority", "-10000"]] as const) await type(`featured-plan-${id}`, value)
    await click("Save changes")
    expect(api.saveFeaturedPlanAction).toHaveBeenCalledWith(expect.objectContaining({ priceCents: 4999, durationDays: 3650, priority: -10_000 }))
  })

  it("can't delete a plan somebody bought and says why, and names one it can delete", async () => {
    await open({ taken: 1, sold: true })
    expect(button("Delete")?.disabled).toBe(true)
    await act(async () => {
      button("Delete")!.closest("span[tabindex]")!.dispatchEvent(new MouseEvent("pointermove", { bubbles: true }))
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(document.body.textContent).toContain("take it off sale instead of deleting it")
    await act(async () => root.unmount())
    root = createRoot(document.body.appendChild(document.createElement("div")))
    await open({ taken: 0, sold: false })
    await click("Delete")
    expect(document.body.textContent).toContain("Delete Top spot?")
    await click("Delete plan")
    expect(api.removeFeaturedPlan).toHaveBeenCalledWith("p1")
  })
})
