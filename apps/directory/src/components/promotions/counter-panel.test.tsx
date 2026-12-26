// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

const api = vi.hoisted(() => ({ checkCodeAtCounter: vi.fn(), said: vi.fn() }))
vi.mock("@/lib/api/promotions/claims", () => ({ ...api, markCodeUsedAtCounter: vi.fn(), getClaimErrorMessage: String }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: api.said, dismissErrorToast: vi.fn() }))

import { CounterPanel } from "@/components/promotions/counter-panel"
import { TooltipProvider } from "@/components/ui/tooltip"
import { dealProblems, firstDealProblem } from "@/lib/promotions/deal-problems"
import { blankListingHours } from "@/lib/directory/listing-details"
import type { DealContentFields } from "@/lib/promotions/deal-content"

/** What is wrong with a code typed at the counter, and with each of a deal's boxes (task polish/38, Parts 8 and 35). */

it("says what a code looks like under its box, and goes there", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  await act(async () => root.render(<TooltipProvider><CounterPanel promotionId="p1" dealTitle="Free cookie" onClaims={vi.fn()} /></TooltipProvider>))
  const box = document.getElementById("counter-code") as HTMLInputElement
  const words = () => document.getElementById("counter-code-problem")?.textContent
  const type = (value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value)
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
  const check = () => act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent?.trim() === "Check code")!.click())
  await type("K7QX")
  expect(words()).toBeUndefined()
  await check()
  expect(words()).toContain("A code is eight characters, like K7QX-P2MD.")
  expect(document.activeElement).toBe(box)
  expect(api.said).not.toHaveBeenCalled()
  expect(api.checkCodeAtCounter).not.toHaveBeenCalled()
  await type("K7QX-P2MD")
  expect(words()).toBeUndefined()
  api.checkCodeAtCounter.mockResolvedValue({ state: "unknown", claim: null, claims: null, justUsed: false })
  await check()
  expect(api.checkCodeAtCounter).toHaveBeenCalledTimes(1)
  await act(async () => root.unmount())
})

it("finds each wrong box of a deal, from the top down", () => {
  const good = {
    title: "Free cookie", dealType: "free_item", amount: "", headline: "Free cookie", startDate: "2099-01-01", endDate: "",
    times: blankListingHours(), takesClaims: false, claimLimit: "",
  } as unknown as DealContentFields
  expect(Object.values(dealProblems(good)).filter(Boolean)).toEqual([])
  expect(firstDealProblem("deal", dealProblems(good), good.times)).toBeNull()
  const bad = { ...good, title: " ", headline: "", startDate: "2099-02-01", endDate: "2099-01-01", takesClaims: true, claimLimit: "lots" } as DealContentFields
  const problems = dealProblems(bad)
  expect([problems.title, problems.headline, problems.endDate]).toEqual([
    "Give the deal a title.",
    "Type the few words a card shows in big type.",
    "The deal ends before it starts. Pick a later end day.",
  ])
  expect(problems.claimLimit).toBeTruthy()
  expect(firstDealProblem("deal", problems, bad.times)).toBe("deal-title")
  expect(firstDealProblem("deal", { ...problems, title: undefined, headline: undefined }, bad.times)).toBe("deal-end")
})
