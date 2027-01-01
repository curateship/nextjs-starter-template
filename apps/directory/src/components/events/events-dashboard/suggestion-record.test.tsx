// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ decideSuggestedEvent: vi.fn(), setListSearch: vi.fn(), navigate: vi.fn() }))
vi.mock("@/lib/api/events/submissions", () => api)
vi.mock("@/lib/api/directory/submissions", () => ({ getAdminSubmissionErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/components/shared/three-panel/list-tabs", () => ({ ListTabs: () => null }))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useNavigate: () => api.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock("@/lib/nav/list-search", async (original) => ({
  ...(await original<object>()),
  useListSearchNavigate: () => api.setListSearch,
  useOpenRecord: () => vi.fn(),
}))

import * as React from "react"

import { NeedsSection } from "@/components/events/events-dashboard/sections/needs-section"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { EventSubmission } from "@/lib/api/events/submissions"

/** Needs you on Events: what each kind says, and where a yes leads (task polish/41, Part 21). */

const suggestion: EventSubmission = {
  id: "one", status: "pending", title: "Jazz night", startDate: "2027-02-01", startTime: "19:00", endTime: null, placeName: "The Rex", placeAddress: "",
  description: "A trio.", photoUrl: null, fromOwner: false, listingId: null, submitterName: "Alex", submitterEmail: "alex@example.com", reviewedAt: null,
  reviewNote: "", eventId: null, changes: null, duplicateOf: null, createdAt: new Date(),
}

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
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.resetAllMocks()
})

const draw = (row: EventSubmission) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <NeedsSection
          data={{ submissions: [row], total: 1, page: 1, pageSize: 50 }}
          search={{ section: "needs", open: row.id }}
          frame={({ right }) => <>{right?.content}</>}
          onChanged={async () => undefined}
        />
      </TooltipProvider>
    )
  )
/** What can be clicked. A footer keeps hidden copies of its buttons to measure them. */
const button = (words: string) =>
  [...document.querySelectorAll("button")].find((each) => !each.closest("[inert]") && (each.getAttribute("aria-label") ?? each.textContent)?.startsWith(words))!
const press = (words: string) => act(async () => button(words).click())

it("opens the draft the public's suggestion becomes", async () => {
  api.decideSuggestedEvent.mockResolvedValue({ emailed: true, eventId: "made" })
  await draw(suggestion)
  expect(document.body.textContent).toContain("Suggested event")
  await press("Approve")
  expect(api.decideSuggestedEvent).toHaveBeenCalledWith({ id: "one", decision: "approve", note: "" })
  expect(api.setListSearch).toHaveBeenCalledWith(expect.objectContaining({ section: undefined, tab: "draft", open: "made" }))
})

it("asks before it rejects, and says who is emailed", async () => {
  api.decideSuggestedEvent.mockResolvedValue({ emailed: true, eventId: null })
  await draw(suggestion)
  await press("Reject")
  expect(api.decideSuggestedEvent).not.toHaveBeenCalled()
  expect(document.body.textContent).toContain("Alex gets the rejection email. Nothing becomes an event.")
})

it("shows an owner's change as what moves, and asks whether to tell the people on its list", async () => {
  api.decideSuggestedEvent.mockResolvedValue({ emailed: true, eventId: "event" })
  await draw({
    ...suggestion,
    fromOwner: true,
    startTime: "20:00",
    changes: {
      eventId: "event",
      asked: { title: false, when: true, description: false, photo: false },
      lastDescription: "A trio.",
      tell: { signedUp: 12, waiting: 0 },
      current: { title: "Jazz night", slug: "jazz", startDate: "2027-02-01", startTime: "19:00", endTime: null, summary: "", coverImage: "" },
    },
  })
  const words = document.body.textContent!
  expect(words).toContain("Change to an event")
  expect(words).toContain("12 people")
  expect(words).not.toContain("DescriptionA trio.")
  await act(async () => document.querySelector<HTMLElement>("[role=checkbox]")!.click())
  await press("Approve")
  expect(api.decideSuggestedEvent).toHaveBeenCalledWith({ id: "one", decision: "approve", note: "", tellPeople: false })
  // It is up already, so the next one opens and no draft does.
  expect(api.setListSearch).not.toHaveBeenCalledWith(expect.objectContaining({ tab: "draft" }))
})
