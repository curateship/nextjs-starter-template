// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const lead = {
  id: "lead-1",
  email: "sam@example.test",
  name: "Sam",
  company: "",
  contactId: null,
  tags: [],
  stage: "new",
  created_at: "2099-01-01T00:00:00.000Z",
}
vi.mock("@/lib/api/crm/leads", () => ({
  addLeadToContactList: vi.fn(),
  getLeadErrorMessage: String,
  loadLead: async () => ({ lead, siteTags: [], thread: null }),
}))
vi.mock("@/components/crm/lead-details", () => ({ LeadDetails: () => null }))

import { LeadRecord } from "@/components/crm/lead-record"
import { TooltipProvider } from "@/components/ui/tooltip"

/** On a phone the row's bin is hidden, so the ⋮ is the only place left to delete a lead one at a time. */
it("deletes a lead from the ⋮ of its record", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const onDelete = vi.fn()
  const container = document.body.appendChild(document.createElement("div"))
  await act(async () =>
    createRoot(container).render(
      <TooltipProvider>
        <LeadRecord leadId="lead-1" onOpenContact={() => {}} onDelete={onDelete} onChanged={async () => {}} />
      </TooltipProvider>
    )
  )
  const click = (element: Element) =>
    act(async () => {
      for (const type of ["pointerdown", "pointerup", "click"]) element.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }))
    })
  await click(container.querySelector('[aria-label="More for this lead"]')!)
  await click([...document.querySelectorAll("button")].find((button) => button.textContent === "Delete lead")!)
  expect(onDelete).toHaveBeenCalledOnce()
})
