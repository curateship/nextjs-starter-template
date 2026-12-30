// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({
    config: { dashboardRowsPerPage: 25 },
    reportSaveStatus: vi.fn(),
  }),
}))
vi.mock("@/lib/toast/error-toast", () => ({
  dismissErrorToast: vi.fn(),
  showErrorToast: vi.fn(),
}))
vi.mock("@/lib/api/trade/copy-trading", () => ({
  getCopyErrorMessage: () => "Not saved",
  readCopyAdmin: vi.fn(),
  saveCopyAdminConfig: vi.fn(async () => ({ saved: true })),
  sendAdminPayout: vi.fn(async () => ({ saved: true })),
  setAdminTradersCopyBlocked: vi.fn(),
}))

import { AdminCopyTradingPage } from "@/components/social/admin-copy-trading"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  readCopyAdmin,
  saveCopyAdminConfig,
  sendAdminPayout,
  type CopyAdmin,
} from "@/lib/api/trade/copy-trading"

const data = {
  config: { feeRate: 0.0005, traderShare: 0.5, realMoney: true },
  builderAddress: null,
  traders: [
    {
      userId: "sam",
      handle: "sam",
      email: "sam@example.test",
      blocked: false,
      allowCopying: true,
      copiers: 1,
      owedUsd: 12,
      paidUsd: 0,
      payoutAddress: null,
    },
  ],
} as unknown as CopyAdmin

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.mocked(readCopyAdmin).mockResolvedValue(data)
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

const draw = (value = data) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <AdminCopyTradingPage initial={value} />
      </TooltipProvider>
    )
  )
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (one) => one.textContent?.trim() === name
  )!
const real = () => document.querySelector<HTMLElement>("#copy-real-money")!
const type = (id: string, value: string) =>
  act(async () => {
    const input = document.querySelector<HTMLInputElement>(id)!
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
const wait = () => act(async () => vi.advanceTimersByTimeAsync(1_000))

it("saves a good number by itself, and never one that can't be used", async () => {
  await draw()
  await type("#copy-fee", "5")
  await wait()
  expect(saveCopyAdminConfig).not.toHaveBeenCalled()
  const box = document.querySelector<HTMLInputElement>("#copy-fee")!
  expect(box.value).toBe("5")
  expect(box.getAttribute("aria-invalid")).toBe("true")

  // The other number still saves, with the last good fee. The switch is never
  // sent along: it may have been turned off on another screen.
  await type("#copy-share", "40")
  await wait()
  expect(saveCopyAdminConfig).toHaveBeenCalledExactlyOnceWith({
    feeRate: 0.0005,
    traderShare: 0.4,
  })
})

it("switches real money off at once even with a bad number typed, and asks before on", async () => {
  await draw()
  await type("#copy-fee", "5")
  await act(async () => real().click())
  expect(saveCopyAdminConfig).toHaveBeenLastCalledWith({
    ...data.config,
    realMoney: false,
  })
  expect(real().getAttribute("aria-checked")).toBe("false")

  await act(async () => real().click())
  expect(saveCopyAdminConfig).toHaveBeenCalledOnce()
  await act(async () => button("Switch on").click())
  expect(saveCopyAdminConfig).toHaveBeenLastCalledWith(data.config)
})

it("keeps saying real money is on when switching it off fails", async () => {
  vi.mocked(saveCopyAdminConfig).mockRejectedValueOnce(new Error("offline"))
  await draw()
  await act(async () => real().click())
  expect(real().getAttribute("aria-checked")).toBe("true")
})

it("marks a payout in a dropdown, and keeps it open for a missing link", async () => {
  await draw()
  await act(async () => button("Mark paid").click())
  expect(
    document.querySelector<HTMLInputElement>("#payout-amount")!.value
  ).toBe("12.00")
  await act(async () => button("Mark as sent").click())
  expect(sendAdminPayout).not.toHaveBeenCalled()
  await type("#payout-link", "https://example.test/tx")
  await act(async () => button("Mark as sent").click())
  expect(sendAdminPayout).toHaveBeenCalledExactlyOnceWith({
    traderUserId: "sam",
    amountUsd: 12,
    txLink: "https://example.test/tx",
  })
  expect(document.querySelector("#payout-link")).toBeNull()
})
