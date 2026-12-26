// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({
  submitClaim: vi.fn(),
  sendClaimLinkAgain: vi.fn(),
  loadMyUnconfirmedClaim: vi.fn(),
  askAboutThisJob: vi.fn(),
  showErrorToast: vi.fn(),
}))
vi.mock("@/lib/api/directory/claims", () => ({ ...api, getClaimErrorMessage: (error: Error) => error.message }))
vi.mock("@/lib/api/jobs/public", () => ({ askAboutThisJob: api.askAboutThisJob }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.showErrorToast, dismissErrorToast: vi.fn() }))

import { ClaimButton } from "@/components/directory/public/claim-button"
import { AskAboutJob } from "@/components/jobs/public/ask-about-job"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { PublicClaimState } from "@/lib/api/directory/public"
import type { PublicJob } from "@/lib/api/jobs/public"

/** A claim whose email got lost can be finished, and two forms mark their own boxes (task polish/38, Parts 1 and 9). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.createElement("div")
document.body.append(host)
let root = createRoot(host)
beforeEach(() => vi.resetAllMocks())
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
})

const state = (mine: PublicClaimState["mine"]) =>
  ({ enabled: true, signedIn: true, claimed: false, mine, buttonLabel: "Is this your business?", pendingMessage: "Waiting.", approvedMessage: "Yours." }) as PublicClaimState
const draw = (mine: PublicClaimState["mine"], asRow = false) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <ClaimButton listingId="l1" listingSlug="joes" listingTitle="Joe's Diner" claim={state(mine)} asRow={asRow} />
      </TooltipProvider>
    )
  )
const click = (name: string) =>
  act(async () => [...document.querySelectorAll("button")].filter((each) => each.textContent?.trim() === name).at(-1)!.click())
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box(id)), "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const TYPED = { contactEmail: "joe@joesdinr.test", claimantName: "Joe", roleTitle: "Owner", phone: "", message: "Hi", proofUrl: "" }

it.each([false, true])("sends the link again and says where, as a row: %s", async (asRow) => {
  api.sendClaimLinkAgain.mockResolvedValue({ sentTo: "joe@joesdiner.test" })
  await draw("pending_verification", asRow)
  expect(host.textContent).toContain("Check your email for a link")
  await click("Send it again")
  expect(api.sendClaimLinkAgain).toHaveBeenCalledWith({ listingId: "l1" })
  expect(host.textContent).toContain("Sent again to joe@joesdiner.test.")
})

it("opens the claim with what was typed, and sends it to another email", async () => {
  api.loadMyUnconfirmedClaim.mockResolvedValue(TYPED)
  api.sendClaimLinkAgain.mockResolvedValue({ sentTo: "joe@joesdiner.test" })
  await draw("pending_verification")
  await click("Use another email")
  expect(box("claim-email").value).toBe("joe@joesdinr.test")
  expect(box("claim-message").value).toBe("Hi")
  await type("claim-email", "joe@joesdiner.test")
  await click("Send a new link")
  expect(api.sendClaimLinkAgain).toHaveBeenCalledWith({ listingId: "l1", change: { ...TYPED, contactEmail: "joe@joesdiner.test" } })
  expect(api.submitClaim).not.toHaveBeenCalled()
  expect(host.textContent).toContain("Sent again to joe@joesdiner.test.")
})

it("has neither button once an admin has the claim", async () => {
  await draw("pending_review")
  expect(host.querySelector("button")).toBeNull()
})

it("takes the cursor to the first wrong box of a claim, with no pop-up", async () => {
  await draw(null)
  await click("Is this your business?")
  await click("Send my request")
  expect(document.activeElement).toBe(box("claim-email"))
  expect(document.getElementById("claim-name-problem")!.textContent).toBe("Your name is needed.")
  await type("claim-email", "joe@joesdiner.test")
  await click("Send my request")
  expect(document.activeElement).toBe(box("claim-name"))
  expect(api.showErrorToast).not.toHaveBeenCalled()
  expect(api.submitClaim).not.toHaveBeenCalled()
})

it("does the same in Ask about this job", async () => {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <AskAboutJob job={{ id: "j1", title: "Cook", placeName: "Joe's Diner" } as PublicJob} humanCheckSiteKey={null} />
      </TooltipProvider>
    )
  )
  await click("Ask about this job")
  expect(document.querySelector("[aria-invalid=true]")).toBeNull()
  await type("ask-name", "Ana")
  await click("Send question")
  expect(document.activeElement).toBe(box("ask-email"))
  expect(document.getElementById("ask-email-problem")!.textContent).toBe("Enter a valid email address.")
  expect(document.getElementById("ask-message-problem")).not.toBeNull()
  expect(document.getElementById("ask-name-problem")).toBeNull()
  expect(api.askAboutThisJob).not.toHaveBeenCalled()
  expect(api.showErrorToast).not.toHaveBeenCalled()
})
