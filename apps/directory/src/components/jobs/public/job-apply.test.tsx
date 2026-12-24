// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/jobs/public", () => ({ sendApplication: vi.fn() }))

import { JobApply } from "@/components/jobs/public/job-apply"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PublicJob } from "@/lib/api/jobs/public"

let root: Root
beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  const host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

describe("the Apply form", () => {
  it("checks a box as it is left, after something was typed in it too", async () => {
    const job = { id: "j1", title: "Line cook", placeName: "43 Down", applyBy: "form", question: "" } as unknown as PublicJob
    await act(async () =>
      root.render(
        <TooltipProvider>
          <JobApply job={job} takesResumes={false} humanCheckSiteKey={null} />
        </TooltipProvider>
      )
    )
    const email = document.getElementById("apply-email") as HTMLInputElement
    await act(async () => {
      email.focus()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(email, "sam")
      email.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(document.getElementById("apply-email-problem")).toBeNull()
    await act(async () => document.getElementById("apply-name")!.focus())
    expect(document.getElementById("apply-email-problem")?.textContent).toContain("email")
  })
})
