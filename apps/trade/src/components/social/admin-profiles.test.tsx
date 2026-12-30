// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
}))
vi.mock("@/lib/api/trade/public-profiles", () => ({
  getPublicProfileErrorMessage: () => "Not saved",
  loadAdminProfiles: vi.fn(async () => []),
  sendProfileReport: vi.fn(async () => ({ saved: true })),
  setAdminProfileHidden: vi.fn(async () => ({ saved: true })),
}))

import { AdminProfilesPage } from "@/components/social/admin-profiles"
import { ReportProfile } from "@/components/social/report-profile-dialog"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  sendProfileReport,
  setAdminProfileHidden,
  type AdminProfileRow,
} from "@/lib/api/trade/public-profiles"

const report = "Says every trade is real but the wallet is not theirs. ".repeat(4)
const row = {
  userId: "sam",
  handle: "sam",
  displayName: "Sam",
  email: "sam@example.test",
  enabled: true,
  hiddenAt: null,
  hiddenReason: null,
  reports: 1,
  lastReport: report,
  lastReportAt: null,
  updatedAt: 1_800_000_000_000,
} as unknown as AdminProfileRow

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (one) => one.textContent?.trim() === name.trim()
  )!
const click = (name: string) => act(async () => button(name).click())
const box = () => document.querySelector('[data-slot="popover-content"]')
const type = (value: string) =>
  act(async () => {
    const input = document.querySelector("textarea")!
    Object.getOwnPropertyDescriptor(
      HTMLTextAreaElement.prototype,
      "value"
    )!.set!.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })

async function on(page: React.ReactNode, check: () => Promise<void>) {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(<TooltipProvider>{page}</TooltipProvider>))
    await check()
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
}

it("shows a cut-off report in full, and hides a profile only with a reason", () =>
  on(<AdminProfilesPage initial={[row]} />, async () => {
    await click(report)
    expect(box()?.textContent).toContain("Last report")
    expect(box()?.textContent).toContain(report)
    await click(report)
    // The closed popup hands the keyboard back a moment later.
    await act(() => new Promise((done) => setTimeout(done, 20)))

    await click("Hide")
    await click("Hide profile")
    expect(setAdminProfileHidden).not.toHaveBeenCalled()
    await type("Not their wallet")
    await click("Hide profile")
    expect(setAdminProfileHidden).toHaveBeenCalledExactlyOnceWith(
      "sam",
      "Not their wallet"
    )
    expect(box()).toBeNull()
  }))

it("sends a report from beside its button", () =>
  on(<ReportProfile handle="sam" />, async () => {
    await click("Report")
    await click("Send report")
    expect(sendProfileReport).not.toHaveBeenCalled()
    await type("Fake record")
    await click("Send report")
    expect(sendProfileReport).toHaveBeenCalledExactlyOnceWith("sam", "Fake record")
    expect(box()).toBeNull()
  }))
