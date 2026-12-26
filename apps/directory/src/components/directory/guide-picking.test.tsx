// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  findListingChoices: vi.fn(),
  loadGuideForEdit: vi.fn(),
  saveGuide: vi.fn(),
  said: vi.fn(),
}))
vi.mock("@/lib/api/posts/posts", () => ({ findListingChoices: api.findListingChoices, getPostErrorMessage: String }))
vi.mock("@/lib/api/directory/guides", () => ({ ...api, saveNewGuide: vi.fn(), removeGuides: vi.fn(), getGuideErrorMessage: (error: Error) => error.message }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.said, dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listings-dashboard/listings-tabs", () => ({ ListingsTabs: () => null }))
vi.mock("@/components/shared/image-upload", () => ({ ImageUpload: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => vi.fn(), useRouter: () => ({ invalidate: vi.fn() }) }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))

import * as React from "react"

import { GuideListings } from "@/components/directory/guide-listings"
import { ListingPicker } from "@/components/directory/listing-picker"
import { GuidesSection } from "@/components/directory/listings-dashboard/sections/guides-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { GuideListing } from "@/lib/api/directory/guides"
import { MAX_GUIDE_LISTINGS } from "@/lib/directory/guides"

/** Picking a guide's listings, and publishing one (task polish/38, Parts 7, 12 and 15). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
Element.prototype.scrollIntoView = () => {}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const choice = (id: string, address = "", status: GuideListing["status"] = "published") => ({ id, title: "Pizza Nova", status, featuredImage: "", address })
let root: Root
beforeEach(() => {
  vi.useFakeTimers()
  window.localStorage.clear()
  for (const door of Object.values(api)) door.mockReset()
  api.findListingChoices.mockResolvedValue([choice("king", "1 King St"), choice("queen", "9 Queen St"), choice("none")])
  api.saveGuide.mockImplementation(async (sent: object) => ({ slug: "best-pizza", ...sent }))
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.useRealTimers()
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const wait = (ms = 1000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const click = async (target: HTMLElement | undefined) => {
  await act(async () => target!.click())
  await wait(20)
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((each) => each.getAttribute("aria-label") === name || each.textContent?.trim() === name)
const choices = () => [...document.querySelectorAll<HTMLButtonElement>("[data-radix-popper-content-wrapper] li button")]
const type = (id: string, words: string) =>
  act(async () => {
    const box = document.getElementById(id) as HTMLInputElement
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, words)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })

function Guide({ start = [] }: { start?: GuideListing[] }) {
  const [listings, setListings] = React.useState(start)
  return (
    <>
      <output>{listings.map((row) => row.id).join(",")}</output>
      <GuideListings listings={listings} disabled={false} onChange={setListings} />
    </>
  )
}
const inGuide = () => document.querySelector("output")!.textContent

it("keeps a guide's list open with the words typed, ticks what is in, and takes a ticked one out", async () => {
  await draw(<Guide />)
  await click(button("Add a listing"))
  await type("guide-listing-search", "pizza")
  await wait()
  await click(choices()[0])
  await click(choices()[1])
  expect(inGuide()).toBe("king,queen")
  expect((document.getElementById("guide-listing-search") as HTMLInputElement).value).toBe("pizza")
  expect(choices().map((each) => each.getAttribute("aria-pressed"))).toEqual(["true", "true", "false"])
  await click(choices()[0])
  expect(inGuide()).toBe("queen")
  expect(api.said).not.toHaveBeenCalled()
})

it("says when the guide is full, and still takes one out", async () => {
  const rest = Array.from({ length: MAX_GUIDE_LISTINGS - 1 }, (_, index) => ({ ...choice(`x${index}`), title: `Place ${index}` }))
  await draw(<Guide start={[choice("king"), ...rest]} />)
  await click(button("Add a listing"))
  await wait()
  expect(document.querySelector("[data-radix-popper-content-wrapper]")!.textContent).toContain(`it holds up to ${MAX_GUIDE_LISTINGS} listings`)
  expect(choices().map((each) => each.disabled)).toEqual([false, true, true])
  await click(choices()[0])
  expect(inGuide()!.split(",")).toHaveLength(MAX_GUIDE_LISTINGS - 1)
  expect(choices()[1]!.disabled).toBe(false)
})

it("shows each address, and everywhere else one pick closes the list", async () => {
  const picked = vi.fn()
  await draw(<ListingPicker label="Pick a listing" inputId="post-listing" onPick={picked} />)
  await click(button("Pick a listing"))
  await wait()
  expect(choices().map((each) => each.textContent)).toEqual(["Pizza Nova1 King St", "Pizza Nova9 Queen St", "Pizza Nova"])
  expect(choices()[0]!.hasAttribute("aria-pressed")).toBe(false)
  await click(choices()[1])
  expect(picked).toHaveBeenCalledWith(expect.objectContaining({ id: "queen" }))
  expect(choices()).toHaveLength(0)
})

const openGuide = async (listings: object[], status = "draft") => {
  const guide = { id: "g1", title: "Best pizza", slug: "best-pizza", intro: "", coverImage: "", status, publishedAt: null, updatedAt: new Date(), createdAt: new Date() }
  api.loadGuideForEdit.mockResolvedValue({ guide, listings })
  const Section = GuidesSection as unknown as React.ComponentType<Record<string, unknown>>
  await draw(
    <Section
      data={{ guides: [{ ...guide, listings: listings.length, published: 0 }], total: 1, page: 1, pageSize: 50 }}
      search={{ open: "g1" }}
      onChanged={async () => undefined}
      frame={(parts: { right: { content: React.ReactNode } }) => <>{parts.right.content}</>}
    />
  )
  await wait(20)
}

it("won't publish a guide that holds nothing but drafts", async () => {
  await openGuide([choice("king", "", "draft")])
  await click(button("Publish"))
  await wait()
  expect(api.said).toHaveBeenCalledWith("Add a published listing first.")
  expect(api.saveGuide).not.toHaveBeenCalled()
  expect(button("Add a listing")).toBeTruthy()

  // One a visitor can see is enough.
  await click(button("Add a listing"))
  await wait()
  await click(choices()[1])
  await click(button("Publish"))
  await wait()
  expect(api.saveGuide).toHaveBeenLastCalledWith(expect.objectContaining({ id: "g1", status: "published", listingIds: ["king", "queen"] }))
})

it("goes back to a draft, with the reason, when a listing was taken down since the guide opened", async () => {
  await openGuide([choice("king")])
  // The server counts for itself, as `updateGuide` does.
  api.saveGuide.mockImplementation(async (sent: { status?: string }) => {
    if (sent.status === "published") throw new Error("Add a published listing first.")
    return { slug: "best-pizza", ...sent }
  })
  await type("guide-title", "Best pizza in town")
  await click(button("Publish"))
  await wait()
  await wait()
  expect(api.said).toHaveBeenCalledTimes(1)
  expect(api.saveGuide).toHaveBeenLastCalledWith(expect.objectContaining({ status: "draft", title: "Best pizza in town" }))
  expect(button("Publish")).toBeTruthy()
  expect(document.body.textContent).toContain("Saved")
})

it("reads a guide again after Guides was left, so a listing published since counts", async () => {
  await openGuide([choice("king", "", "draft")])
  await draw(null)
  await openGuide([choice("king")])
  await click(button("Publish"))
  await wait()
  expect(api.said).not.toHaveBeenCalled()
  expect(api.saveGuide).toHaveBeenLastCalledWith(expect.objectContaining({ status: "published" }))
})
