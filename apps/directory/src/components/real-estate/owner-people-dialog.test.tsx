// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const said = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }))
const doors = vi.hoisted(() => ({
  loadMyPropertyPeople: vi.fn(),
  saveMyEnquiryStage: vi.fn(),
  saveMyRentalApplicationStage: vi.fn(),
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: said.error, dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("sonner", () => ({ toast: { warning: said.warning } }))
vi.mock("@/lib/api/real-estate/owner", () => ({ ...doors, getOwnerRealEstateErrorMessage: (error: Error) => error.message }))
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ invalidate: vi.fn() }) }))
// The real menu needs a pointer to open. What matters here is what picking a stage does.
vi.mock("@/components/real-estate/real-estate-form-fields", () => ({
  RealEstateSelect: ({ options, onChange }: { options: { value: string; label: string }[]; onChange: (value: string) => void }) =>
    options.map((option) => (
      <button key={option.value} type="button" onClick={() => onChange(option.value)}>
        {option.label}
      </button>
    )),
}))

import type * as React from "react"

import { OwnerPeopleDialog } from "@/components/real-estate/owner-people-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"

/** An agent's windows of people on the business dashboard (task polish/18, Parts 9 and 25). */

let root: Root
beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.resetAllMocks()
})

const draw = (node: React.ReactNode) => act(async () => root.render(<TooltipProvider>{node}</TooltipProvider>))
const links = () => [...document.querySelectorAll("a")].map((each) => each.getAttribute("href"))
const click = (label: string) =>
  act(async () => [...document.querySelectorAll("button")].filter((each) => each.textContent?.trim() === label).at(-1)!.click())

const person = {
  id: "a1",
  propertyId: "p1",
  propertyTitle: "Lake flat, unit 2",
  name: "Theo Grant",
  email: "theo@example.test",
  createdAt: new Date("2026-12-20T15:00:00Z"),
}
const application = {
  ...person,
  phone: "416 555 0134",
  moveIn: "2027-02-01",
  people: 2,
  rentedBefore: "Dundas West.",
  references: "My landlord.",
  creditCheckOk: true,
  income: "",
  stage: "new",
  refusalSentAt: null,
  files: [],
}
const viewing = { ...person, when: "Sat, Jan 9, 2 PM", minutes: 30, passed: false, bookedAt: person.createdAt }
const open = async (kind: "viewings" | "applications") => {
  doors.loadMyPropertyPeople.mockResolvedValue({
    property: { id: "p1", title: "Lake flat, unit 2" },
    enquiries: [],
    viewings: [viewing],
    applications: [application],
  })
  await draw(<OwnerPeopleDialog open={{ kind, propertyId: "p1" }} onClose={vi.fn()} />)
}

describe("the agent's windows of people", () => {
  it("writes to them with the property as the subject, and calls them", async () => {
    await open("applications")
    expect(links()).toEqual(["mailto:theo@example.test?subject=Lake%20flat%2C%20unit%202", "tel:416 555 0134"])
    await open("viewings")
    expect(links()).toEqual(["mailto:theo@example.test?subject=Lake%20flat%2C%20unit%202"])
  })

  it("is amber when the stage was saved and only the email failed", async () => {
    doors.saveMyRentalApplicationStage.mockResolvedValue({ emailed: false })
    await open("applications")
    await click("Not going ahead")
    await act(async () => document.getElementById("refusal-email")!.click())
    await click("Not going ahead")
    expect(doors.saveMyRentalApplicationStage).toHaveBeenCalledWith({
      propertyId: "p1",
      applicationId: "a1",
      stage: "not_going_ahead",
      emailThem: true,
    })
    expect(said.warning).toHaveBeenCalledWith("Marked as Not going ahead, but the email could not be sent.")
    expect(said.error).not.toHaveBeenCalled()
  })
})
