// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  decideSubmission: vi.fn(),
  decideClaim: vi.fn(),
  decideEditRequest: vi.fn(),
  decidePromotionRequestFor: vi.fn(),
  sendOutreach: vi.fn(),
}))
vi.mock("@/lib/api/directory/submissions", () => ({ ...api, getAdminSubmissionErrorMessage: String }))
vi.mock("@/lib/api/directory/claims", () => ({ ...api, getClaimErrorMessage: String }))
vi.mock("@/lib/api/promotions/requests", () => ({ ...api, getPromotionRequestErrorMessage: String }))
vi.mock("@/lib/api/directory/outreach", () => ({ ...api, getOutreachErrorMessage: String }))
vi.mock("@/lib/api/directory/listings", () => ({ loadListingForEdit: async () => null, getListingErrorMessage: String }))
vi.mock("@/lib/api/directory/listings-dashboard", () => ({ loadListingSends: async () => [], getListingsDashboardErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/directory/listings-dashboard/listings-tabs", () => ({ ListingsTabs: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({ ...(await original<object>()), useNavigate: () => vi.fn() }))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => vi.fn(),
  useOpenRecord: () => vi.fn(),
}))

import * as React from "react"

import { ChangesSection } from "@/components/directory/listings-dashboard/sections/changes-section"
import { ClaimsSection } from "@/components/directory/listings-dashboard/sections/claims-section"
import { DealRequestsSection } from "@/components/directory/listings-dashboard/sections/deal-requests-section"
import { OutreachSection } from "@/components/directory/listings-dashboard/sections/outreach-section"
import { SubmissionsSection } from "@/components/directory/listings-dashboard/sections/submissions-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import { blankListingHours } from "@/lib/directory/listing-details"

/** The four lists' notes back, and who an invitation goes to (task polish/21, Parts 13 and 14). */

let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  Element.prototype.scrollIntoView = () => {}
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.localStorage.clear()
  for (const door of Object.values(api)) door.mockReset().mockResolvedValue({ emailed: true })
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const waiting = { status: "pending", createdAt: new Date(), reviewNote: "", reviewedAt: null }
const page = { page: 1, pageSize: 50, total: 2 }
const deal = {
  title: "Free cookie", description: "", coverImage: "", startDate: "2026-12-26", endDate: null, code: "", smallPrint: "", dealType: "free_item",
  amount: null, headline: "Free cookie", times: blankListingHours(), takesClaims: false, claimLimit: null, membersOnly: false,
}
const rows = (more: object) => ["one", "two"].map((id) => ({ ...waiting, id, ...more }))

type Section = React.ComponentType<never>
const LISTS: [string, Section, object, string, keyof typeof api, string][] = [
  ["Submissions", SubmissionsSection as Section, { ...page, submissions: rows({ status: "pending_review", businessName: "Joe's", contactEmail: "joe@x.com", address: "", phone: "", website: "", description: "", categoryNames: [], verifiedAt: null, listingId: null }), duplicates: {}, listings: {} }, "submission-note", "decideSubmission", "Approve"],
  ["Claims", ClaimsSection as Section, { ...page, claims: rows({ status: "pending_review", listingTitle: "Joe's", claimantName: "Joe", contactEmail: "joe@x.com", role: "", proofUrl: "", message: "" }) }, "claim-review-note", "decideClaim", ""],
  ["Owner changes", ChangesSection as Section, { ...page, requests: rows({ listingId: "l1", listingTitle: "Joe's", ownerName: "Joe", ownerEmail: "joe@x.com", changes: { title: "Joe's Cafe" } }) }, "edit-request-note", "decideEditRequest", ""],
  ["Deals from owners", DealRequestsSection as Section, { ...page, requests: rows({ kind: "new", listingId: "l1", listingTitle: "Joe's", ownerName: "Joe", ownerEmail: "joe@x.com", content: deal, live: null, promotionId: null }) }, "deal-request-note", "decidePromotionRequestFor", "Approve"],
]

const draw = (List: Section, data: object, open: string, middle = false) =>
  act(async () => {
    const Drawn = List as unknown as React.ComponentType<Record<string, unknown>>
    root.render(
      <TooltipProvider>
        <Drawn
          data={data}
          search={{ open }}
          onChanged={async () => undefined}
          frame={(parts: { middle: React.ReactNode; right: { content: React.ReactNode }; windows: React.ReactNode }) => (
            <>
              {middle ? parts.middle : null}
              <div id="right">{parts.right.content}</div>
              {parts.windows}
            </>
          )}
        />
      </TooltipProvider>
    )
  })
const note = (id: string) => document.getElementById(id) as HTMLTextAreaElement
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(note(id), value)
    note(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const click = (button: HTMLButtonElement | undefined) => act(async () => button!.click())
const buttons = (within = "button") => [...document.querySelectorAll<HTMLButtonElement>(within)]

it.each(LISTS)("%s keeps each request's own note while the list is open, and drops it once answered", async (_name, List, data, box, door) => {
  await draw(List, data, "one")
  await type(box, "Send a photo")
  await draw(List, data, "two")
  expect(note(box).value).toBe("")
  await type(box, "Which street?")
  await draw(List, data, "one")
  expect(note(box).value).toBe("Send a photo")

  // The footer's last button is the yes.
  await click(buttons("#right button").at(-1))
  expect(api[door]).toHaveBeenCalledWith(expect.objectContaining({ id: "one", decision: "approve", note: "Send a photo" }))
  expect(note(box).value).toBe("")
  await draw(List, data, "two")
  expect(note(box).value).toBe("Which street?")
})

it("keeps the note when the answer was refused", async () => {
  const [, List, data, box, door] = LISTS[3]!
  api[door].mockRejectedValue(new Error("Somebody has already dealt with this one."))
  await draw(List, data, "one")
  await type(box, "Send a photo")
  await click(buttons("#right button").at(-1))
  expect(note(box).value).toBe("Send a photo")
})

const listing = (id: string, over: object = {}) => ({
  id, title: `Place ${id}`, slug: id, email: `${id}@x.com`, status: "ready", sentAt: null, sendStatus: null, error: "", property: null, ...over,
})

it("names the listing and the email an invitation goes to", async () => {
  await draw(OutreachSection as Section, { ...page, listings: [listing("a", { property: { sentAt: null, sendStatus: null } })] }, "a")
  await click(buttons().find((each) => each.textContent === "Send invitation"))
  const asked = () => document.querySelector("[role=dialog]")?.textContent
  expect(asked()).toContain("Invite Place a?")
  expect(asked()).toContain("a@x.com gets one email, asking them to claim their listing. It can't be taken back.")
  await click(buttons("[role=dialog] button").find((each) => each.textContent === "Cancel"))
  await click(buttons().find((each) => each.textContent === "Invite to post properties"))
  expect(asked()).toContain("Invite Place a to post properties?")
  await click(buttons("[role=dialog] button").find((each) => each.textContent === "Send invitation"))
  expect(api.sendOutreach).toHaveBeenCalledWith(["a"], "property")
})

it("shows how far a send of more than 50 has got, in the window", async () => {
  const many = Array.from({ length: 60 }, (_, index) => listing(String(index)))
  const answers: (() => void)[] = []
  api.sendOutreach.mockImplementation(() => new Promise<void>((done) => answers.push(done)))
  await draw(OutreachSection as Section, { ...page, total: 60, listings: many }, "0", true)
  const pick = (words: string) => click(buttons().filter((each) => each.textContent?.includes(words)).at(-1))
  await click(buttons().find((each) => each.getAttribute("aria-label") === "Mass select"))
  await click(buttons("[role=checkbox]")[0])
  await pick("60 selected")
  await pick("Send invitations")
  const status = () => document.querySelector("[role=dialog] [role=status]")?.textContent
  expect(document.querySelector("[role=dialog]")?.textContent).toContain("Send 60 invitations?")
  expect(status()).toBe("")
  await click(buttons("[role=dialog] button").find((each) => each.textContent === "Send 60"))
  expect(status()).toBe("Sending 50 of 60")
  await act(async () => answers[0]!())
  expect(status()).toBe("Sending 60 of 60")
  await act(async () => answers[1]!())
  expect(document.querySelector("[role=dialog]")).toBeNull()
})
