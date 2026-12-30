// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, ...props }: React.ComponentProps<"a"> & { to: string }) => (
    <a href={to} {...props} />
  ),
  useRouter: () => ({ invalidate: vi.fn() }),
}))
vi.mock("@/components/shell/shell-layout", () => ({
  useShellRuntime: () => ({ config: { dashboardRowsPerPage: 25 } }),
}))
vi.mock("@/lib/api/trade/copy-trading", () => ({
  getCopyErrorMessage: vi.fn(),
  updateCopying: vi.fn(async () => ({ saved: true })),
  resumeCopying: vi.fn(),
  setFollowing: vi.fn(),
  stopCopying: vi.fn(),
  unfollowMany: vi.fn(),
}))
vi.mock("@/lib/api/trade/card-folds", () => ({
  loadRememberedFolds: vi.fn(async () => ({ folds: {} })),
  saveRememberedFolds: vi.fn(async () => ({ saved: true })),
  getCardFoldsErrorMessage: vi.fn(),
}))

import { FollowingPage } from "@/components/social/following-page"
import { TooltipProvider } from "@/components/ui/tooltip"
import { stopCopying, updateCopying } from "@/lib/api/trade/copy-trading"
import type { FollowingRow } from "@/lib/trade/copy/copy-rules"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    // The Switch measures itself, which jsdom cannot do.
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

it("links to the traders when nobody is followed yet", async () => {
  await act(async () =>
    root.render(
      <TooltipProvider>
        <FollowingPage rows={[]} />
      </TooltipProvider>
    )
  )
  expect(host.textContent).toContain("You follow nobody yet.")
  const link = [...host.querySelectorAll("a")].find(
    (one) => one.textContent === "Open traders"
  )
  expect(link?.getAttribute("href")).toBe("/traders")
})

const copied = {
  handle: "sam",
  displayName: "Sam",
  picture: null,
  made30d: 120,
  copy: {
    id: "copy-1",
    status: "active",
    pausedWords: null,
    walletLabel: "HL1",
    walletKind: "live",
    traderVenue: "Hyperliquid",
    madeUsd: 12,
    settings: {
      walletId: "wallet",
      dollarsPerTrade: 200,
      maxOpenUsd: 1_000,
      maxLeverage: 5,
      coins: null,
      priceAllowance: 0.01,
      lossLimitUsd: null,
    },
  },
} as unknown as FollowingRow

const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (one) =>
      one.getAttribute("aria-label") === name || one.textContent?.trim() === name
  )!
const click = (name: string) => act(async () => button(name).click())
const draw = () =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <FollowingPage rows={[copied]} />
      </TooltipProvider>
    )
  )

it("asks beside the bin before a copy stops, with both answers explained", async () => {
  await draw()
  await click("Stop copying @sam")
  const box = document.querySelector('[data-slot="popover-content"]')!
  expect(document.querySelector('[data-slot="dialog-content"]')).toBeNull()
  expect(box.textContent).toContain(
    "sells each copied position with a limit order that follows the price until it fills"
  )
  expect(box.textContent).toContain("keeps them in your wallet, with any stop you set")
  // Neither answer has the keyboard, so a held Enter sends nothing.
  expect(document.activeElement).toBe(box)
  expect(stopCopying).not.toHaveBeenCalled()

  await click("Leave them open")
  expect(stopCopying).toHaveBeenCalledExactlyOnceWith("copy-1", false)
  expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
})

it("changes a copy's limits beside its cog, and opens the card a refused number is in", async () => {
  await draw()
  await click("Copy settings for @sam")
  await click("Show Which trades")
  const type = (id: string, value: string) =>
    act(async () => {
      const input = document.querySelector<HTMLInputElement>(`#${id}`)!
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value"
      )!.set!.call(input, value)
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
  await type("copy-dollars", "0")
  await click("Hide How much")
  await click("Save changes")
  expect(updateCopying).not.toHaveBeenCalled()
  expect(
    document.querySelector("#copy-dollars")?.getAttribute("aria-invalid")
  ).toBe("true")

  await type("copy-dollars", "50")
  await click("Save changes")
  expect(updateCopying).toHaveBeenCalledExactlyOnceWith("copy-1", {
    ...copied.copy!.settings,
    dollarsPerTrade: 50,
  })
  expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
})
