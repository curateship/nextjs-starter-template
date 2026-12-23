// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { NumbersPage, NumberView } from "@/lib/api/phone-numbers"

const navigation = vi.hoisted(() => ({ navigate: vi.fn(), invalidate: vi.fn(async () => {}) }))
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => navigation.navigate,
  useRouter: () => ({ invalidate: navigation.invalidate, navigate: navigation.navigate }),
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
}))
vi.mock("@/components/shell/shell-layout", () => {
  const runtime = { config: { dashboardRowsPerPage: 25, styling: { dashboardTabs: "pills" } } }
  return { useShellRuntime: () => runtime, useOptionalShellRuntime: () => runtime }
})
const toasts = vi.hoisted(() => ({ errors: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: (message: string) => toasts.errors.push(message), dismissErrorToast: () => {}, useErrorToast: () => {} }))
const api = vi.hoisted(() => ({ actOnTickedNumbers: vi.fn(), cancelNumber: vi.fn(), loadNumbersPage: vi.fn(), stopRenewingNumber: vi.fn(async () => {}) }))
vi.mock("@/lib/api/phone-numbers", () => ({ ...api, getNumbersErrorMessage: () => "failed" }))

import { NumbersSection } from "@/components/anti-detect/numbers-section"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const number = (patch: Partial<NumberView>): NumberView => ({
  id: "n1", digits: "14155550123", country: "US", service: "textverified", kind: "one_time", status: "waiting", apps: ["reddit"], costCents: 65, endsAt: null,
  renewing: false, lastCode: "", lastCodeAt: null, codeTypedTo: "", createdAt: new Date(), accounts: [], bannedOn: {}, ...patch,
})
const RENTAL = number({ id: "n2", digits: "14155550100", kind: "rented", status: "active", renewing: true, endsAt: new Date(2026, 11, 22) })
const page = (...numbers: NumberView[]) => ({ numbers, services: [] }) as unknown as NumbersPage

const frame: CrmFrame = (panels) => (
  <>
    <div data-panel="middle">{panels.middle}</div>
    <div data-panel="right">{panels.right?.content}</div>
    {panels.windows}
  </>
)

/** Numbers (workspace/docs/phone-numbers.md), with the server faked. */
describe("Numbers", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    toasts.errors = []
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })
  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    document.body.innerHTML = ""
    vi.useRealTimers()
  })

  const draw = (data: NumbersPage, open?: string) =>
    act(async () => {
      api.loadNumbersPage.mockResolvedValue(data)
      root.render(
        <TooltipProvider>
          <NumbersSection initial={data} search={{ section: "numbers", open }} projectId="" frame={frame} />
        </TooltipProvider>
      )
    })
  const words = () => document.body.textContent ?? ""
  const click = (label: string, inside: ParentNode = document) =>
    act(async () => {
      const found = Array.from(inside.querySelectorAll<HTMLElement>("button, [role=menuitem]")).find(
        (one) => one.textContent?.trim() === label || one.getAttribute("aria-label") === label
      )
      if (!found) throw new Error(`No button "${label}"`)
      found.click()
    })
  const dialog = () => document.querySelector("[role=dialog]") as HTMLElement
  const tickAll = async () => {
    const more = document.querySelector("[aria-label='More for numbers']") as HTMLElement
    await act(async () => {
      more.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 }))
      more.click()
    })
    await click("Select")
    await act(async () => (container.querySelector("thead [role=checkbox]") as HTMLElement).click())
  }

  it("shows a code that arrives with no reload, and stops reading once nothing waits", async () => {
    await draw(page(number({})), "n1")
    expect(words()).not.toContain("482913")
    api.loadNumbersPage.mockRejectedValueOnce(new Error("no answer"))
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1)
    api.loadNumbersPage.mockResolvedValue(page(number({ status: "got_code", lastCode: "482913", lastCodeAt: new Date() })))
    await act(async () => vi.advanceTimersByTimeAsync(5_000))
    expect(words()).toContain("482913")
    expect(document.querySelector("[aria-label='Copy the code']")).not.toBeNull()
    const reads = api.loadNumbersPage.mock.calls.length
    await act(async () => vi.advanceTimersByTimeAsync(30_000))
    expect(api.loadNumbersPage).toHaveBeenCalledTimes(reads)
  })

  it("asks before one rental stops renewing, and Cancel keeps it", async () => {
    await draw(page(RENTAL), "n2")
    expect(words()).toContain("Renews Dec 22, 2026")
    await click("Stop renewing")
    expect(dialog().textContent).toContain("ends on Dec 22, 2026 and cannot be renewed again")
    await click("Cancel", dialog())
    expect(api.stopRenewingNumber).not.toHaveBeenCalled()
    await click("Stop renewing")
    await click("Stop renewing", dialog())
    expect(api.stopRenewingNumber).toHaveBeenCalledWith("n2")
  })

  it("asks about the ticked rentals only, then says which numbers it left", async () => {
    api.actOnTickedNumbers.mockResolvedValue({ completed: ["n2"], skipped: ["n1"], unconfirmed: [] })
    await draw(page(number({}), RENTAL), "n1")
    await tickAll()
    await openSelected()
    await click("Stop renewing")
    expect(api.actOnTickedNumbers).not.toHaveBeenCalled()
    expect(dialog().textContent).toContain("Stop renewing this number?")
    await click("Stop renewing", dialog())
    expect(api.actOnTickedNumbers).toHaveBeenCalledWith(["n1", "n2"], "stop")
    expect(toasts.errors).toEqual(["1 number stopped renewing. 1 was not a rental that renews."])
  })

  it("says when a cancel's money was not confirmed, for one and for the ticked ones", async () => {
    api.cancelNumber.mockResolvedValue({ refunded: false })
    await draw(page(number({}), number({ id: "n3", digits: "14155550199", service: "smspool" })), "n1")
    await click("Cancel", container.querySelector("[data-panel=right]")!)
    expect(toasts.errors).toEqual(["TextVerified did not say the money went back. Check its balance."])
    toasts.errors = []
    api.actOnTickedNumbers.mockResolvedValue({ completed: ["n1", "n3"], skipped: [], unconfirmed: ["n1", "n3"] })
    await tickAll()
    await openSelected()
    await act(async () => Array.from(document.querySelectorAll<HTMLElement>("[data-radix-popper-content-wrapper] button")).find((one) => one.textContent?.trim() === "Cancel")!.click())
    expect(toasts.errors).toEqual(["TextVerified and SMSPool did not say the money went back for 2 numbers. Check their balances."])
  })

  it("says None for no ban", async () => {
    await draw(page(number({ status: "got_code" })), "n1")
    expect(container.querySelector("[data-panel=middle] tbody")?.textContent).toContain("None")
  })

  it("says click in its empty line", async () => {
    await draw(page())
    expect(words()).toContain("click Get a number on an account's right panel")
    expect(words()).not.toMatch(/press get a number/i)
  })

  const openSelected = async () => {
    const trigger = Array.from(document.querySelectorAll<HTMLElement>("button")).find((one) => /selected/.test(one.textContent ?? ""))
    if (!trigger) throw new Error("No selected menu")
    await act(async () => trigger.click())
  }
})
