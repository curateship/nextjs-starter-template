// @vitest-environment jsdom

import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { NumberView } from "@/lib/api/phone-numbers"

vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
  Link: ({ children }: { children: React.ReactNode }) => <a data-link="">{children}</a>,
}))
const toasts = vi.hoisted(() => ({ shown: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (message: string) => toasts.shown.push(message),
  dismissErrorToast: () => {},
  useErrorToast: () => {},
}))
const api = vi.hoisted(() => ({
  quoteNumber: vi.fn(),
  buyNumber: vi.fn(),
  checkNumber: vi.fn(),
  cancelNumber: vi.fn(),
  stopRenewingNumber: vi.fn(),
  loadAccountNumber: vi.fn(),
}))
vi.mock("@/lib/api/phone-numbers", () => ({
  ...api,
  getNumbersErrorMessage: (error: unknown) => (error instanceof Error ? error.message : String(error)),
}))

import { NumberBox } from "./number-box"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { TooltipProvider } from "@/components/ui/tooltip"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const NUMBER: NumberView = {
  id: "n1",
  digits: "14155550123",
  country: "US",
  service: "textverified",
  kind: "one_time",
  status: "waiting",
  apps: ["reddit"],
  costCents: 65,
  endsAt: null,
  renewing: false,
  lastCode: "",
  lastCodeAt: null,
  codeTypedTo: "",
  createdAt: new Date(),
  accounts: [],
  bannedOn: {},
}

/**
 * The Get a number box (workspace/docs/phone-numbers.md), drawn from the real
 * component with the server faked: the price on the button, a refusal with
 * no button, and the code with Copy once it comes.
 */
describe("Get a number box", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  async function render(numberId: string | null = null) {
    await act(async () => {
      root.render(
        <TooltipProvider>
          <NumberBox target={{ accountId: "a1" }} platform="reddit" numberId={numberId} where="this account's proxy" />
        </TooltipProvider>
      )
    })
    // The price is asked after a short pause, then answers in a later tick.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
  }

  const text = () => container.textContent ?? ""
  const dropdowns = () => Array.from(container.querySelectorAll("button[role=combobox]"))
  const button = (words: string) => Array.from(container.querySelectorAll("button")).find((one) => one.textContent?.includes(words))

  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    toasts.shown = []
    for (const fn of Object.values(api)) fn.mockReset()
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
    vi.useRealTimers()
  })

  it("shows the balance, the proxy's country and the price on the button, and buys at that price", async () => {
    api.quoteNumber.mockResolvedValue({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1240 })
    api.buyNumber.mockResolvedValue(NUMBER)
    await render()
    // App and Kind sit one under the other, so they fit the narrow right panel.
    expect(dropdowns().map((one) => one.textContent)).toEqual(["Reddit", "One-time"])
    expect(dropdowns()[0].closest(".grid")?.className).not.toContain("grid-cols-2")
    expect(text()).toContain("TextVerified balance $12.40")
    expect(text()).toContain("United States, from this account's proxy.")
    const get = button("Get a number")!
    expect(get.textContent).toContain("Get a number · $0.65")
    await act(async () => {
      get.click()
      await Promise.resolve()
    })
    expect(api.buyNumber).toHaveBeenCalledWith({ target: { accountId: "a1" }, app: "reddit", kind: "one_time", shownCents: 65, purchaseKey: expect.any(String) })
    expect(text()).toContain("+1 415 555 0123")
    expect(text()).toContain("Waiting for the code")
    expect(button("Cancel")).toBeDefined()
  })

  it("says why it can't buy, with no button to press", async () => {
    api.quoteNumber.mockRejectedValue(new Error("Paste your TextVerified API key first, in the ⋮ of Anti Detect, under Numbers."))
    await render()
    expect(text()).toContain("Paste your TextVerified API key first, in the ⋮ of Anti Detect, under Numbers.")
    expect(text()).toContain("Open Numbers' settings")
    expect(button("Get a number")).toBeUndefined()
    // A real refusal: asking again changes nothing, so there is no Try again.
    expect(button("Try again")).toBeUndefined()
  })

  // Polish/18 Part 9: a failed read said "Try again in a moment." and had nothing to click.
  it("offers Try again under a read that failed, and a click brings the price and the buy button back", async () => {
    api.quoteNumber.mockRejectedValue(new Error("fetch failed"))
    await render()
    expect(text()).toContain("Something went wrong with the numbers. Check your connection and try again.")
    expect(button("Get a number")).toBeUndefined()
    // The dropdowns stay: a failed read is not a no to this app or kind.
    expect(dropdowns()).toHaveLength(2)
    api.quoteNumber.mockResolvedValue({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1240 })
    await act(async () => button("Try again")?.click())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(api.quoteNumber).toHaveBeenCalledTimes(2)
    expect(button("Try again")).toBeUndefined()
    expect(button("Get a number")?.textContent).toContain("Get a number · $0.65")
  })

  it("offers it when the service faltered too", async () => {
    api.quoteNumber.mockRejectedValue(new Error("SMSPool is asking Content to slow down. Try again in a minute."))
    await render()
    expect(text()).toContain("SMSPool is asking Content to slow down.")
    expect(button("Try again")).toBeDefined()
  })

  it("shows only the sentence when no app or kind would change the answer, and nothing else while it waits", async () => {
    let refuse = (_error: Error) => {}
    api.quoteNumber.mockReturnValue(new Promise((_resolve, reject) => (refuse = reject)))
    await render()
    // Before the answer: a loading line, never dropdowns or a button the answer might take away.
    expect(text()).toContain("Reading the price")
    expect(dropdowns()).toHaveLength(0)
    expect(button("Get a number")).toBeUndefined()
    await act(async () => {
      refuse(new Error("Pick a proxy for it first. The number comes from the proxy's country."))
      await Promise.resolve()
    })
    expect(text()).toContain("Pick a proxy for it first.")
    expect(dropdowns()).toHaveLength(0)
  })

  it("shows the code large with Copy once it came, and keeps that number on the account", async () => {
    api.loadAccountNumber.mockResolvedValue({ ...NUMBER, status: "got_code", lastCode: "482913", lastCodeAt: new Date(), codeTypedTo: "browser" })
    api.quoteNumber.mockResolvedValue({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1240 })
    await render("n1")
    expect(text()).toContain("482913")
    expect(text()).toContain("Sent to its browser to be typed")
    expect(container.querySelector('[aria-label="Copy the code"]')).not.toBeNull()
    // The account signed up with it, so the box offers no other (Part 1).
    expect(button("Get a new number")).toBeUndefined()
    expect(button("Get a number")).toBeUndefined()
  })

  // Polish/19 Part 24: a failed read looked like no number, and a second one was offered for sale.
  it("never offers a number when the one it has could not be read, and Try again brings it back", async () => {
    api.loadAccountNumber.mockRejectedValueOnce(new Error("fetch failed"))
    api.quoteNumber.mockResolvedValue({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1240 })
    await render("n1")
    expect(text()).toContain("Its number could not be read.")
    expect(text()).not.toContain("$")
    expect(button("Get a number")).toBeUndefined()
    api.loadAccountNumber.mockResolvedValue(NUMBER)
    await act(async () => button("Try again")!.click())
    expect(text()).toContain("+1 415 555 0123")
    expect(api.quoteNumber).not.toHaveBeenCalled()
  })

  it("keeps saying the money was not confirmed after the toast", async () => {
    api.loadAccountNumber.mockResolvedValue(NUMBER)
    api.quoteNumber.mockResolvedValue({ service: "textverified", country: "US", priceCents: 65, balanceCents: 1240 })
    api.cancelNumber.mockResolvedValue({ refunded: false })
    await render("n1")
    await act(async () => button("Cancel")!.click())
    const words = "TextVerified did not say the money went back. Check its balance."
    expect(toasts.shown).toEqual([words])
    expect(text()).toContain("Cancelled")
    expect(text()).toContain(words)
  })

  it("asks before it stops renewing, inside the strip's pop-up too", async () => {
    api.loadAccountNumber.mockResolvedValue({ ...NUMBER, kind: "rented", status: "active", renewing: true, endsAt: new Date(2026, 11, 22) })
    api.stopRenewingNumber.mockResolvedValue(undefined)
    await act(async () => {
      root.render(
        <TooltipProvider>
          <Popover>
            <PopoverTrigger>Phone number</PopoverTrigger>
            <PopoverContent>
              <NumberBox target={{ accountId: "a1" }} platform="reddit" numberId="n1" where="this account's proxy" />
            </PopoverContent>
          </Popover>
        </TooltipProvider>
      )
    })
    // Opened by its own button, as on the strip, so the question could shut it.
    await act(async () => button("Phone number")!.click())
    const all = (words: string) => Array.from(document.querySelectorAll("button")).filter((one) => one.textContent?.trim() === words)
    const dialog = () => document.querySelector("[role=dialog] h2")?.closest("[role=dialog]")
    expect(document.body.textContent).toContain("Dec 22, 2026")
    await act(async () => all("Stop renewing")[0].click())
    expect(document.body.textContent).toContain("It ends on Dec 22, 2026 and can't be renewed again.")
    await act(async () => all("Cancel").at(-1)!.click())
    expect(api.stopRenewingNumber).not.toHaveBeenCalled()
    await act(async () => all("Stop renewing")[0].click())
    await act(async () => (Array.from(dialog()!.querySelectorAll("button")).find((one) => one.textContent === "Stop renewing") as HTMLElement).click())
    expect(api.stopRenewingNumber).toHaveBeenCalledWith("n1")
    // The pop-up under the question is still there, now saying it ends.
    expect(document.body.textContent).toContain("Not renewing")
  })
})
