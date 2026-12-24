// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const doors = vi.hoisted(() => ({ loadRealEstateSettings: vi.fn(), saveRealEstateSettingsPart: vi.fn() }))
vi.mock("@/lib/api/real-estate/settings", () => doors)
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: vi.fn() }))
vi.mock("@/components/settings/collapsible-settings-card", () => ({
  CollapsibleSettingsCard: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import type * as React from "react"

import { RealEstateSettingsCard } from "@/components/real-estate/real-estate-settings-card"
import { TooltipProvider } from "@/components/ui/tooltip"

/** Settings → Directory → Real estate (task polish/18, Part 21). */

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
const box = (id: string) => document.getElementById(id) as HTMLInputElement
const problem = (id: string) => document.getElementById(`${id}-problem`)?.textContent ?? null
const type = (id: string, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box(id), value)
    box(id).dispatchEvent(new Event("input", { bubbles: true }))
  })
const leave = (id: string) =>
  act(async () => {
    box(id).focus()
    box(id).blur()
  })

const settings = {
  posterTypeIds: [],
  freeProperties: 2,
  saleFeeCents: null,
  rentFeeCents: null,
  currency: "cad",
  mortgageRateBps: null,
}
const loaded = { settings, types: [], paymentsReady: true }

describe("the Real estate settings", () => {
  it("marks a box that can't be saved until it is put right, then saves it", async () => {
    doors.loadRealEstateSettings.mockResolvedValue(loaded)
    doors.saveRealEstateSettingsPart.mockImplementation(async (patch: object) => ({ ...settings, ...patch }))
    await draw(<RealEstateSettingsCard />)
    for (const [id, wrong, words] of [
      ["real-estate-sale-price", "ten", "It has to be a price of at least $0.50, such as 40 or 39.99."],
      ["real-estate-free", "1.5", "It has to be a whole number from 0 to"],
      ["real-estate-currency", "C", "It has to be three letters, such as CAD."],
      ["real-estate-rate", "99", "It has to be a percent from 0.01 to 30, such as 4.79."],
    ]) {
      await type(id, wrong)
      expect(problem(id)).toBeNull()
      await leave(id)
      expect(problem(id)).toContain(words)
      expect(box(id).getAttribute("aria-invalid")).toBe("true")
    }
    expect(doors.saveRealEstateSettingsPart).not.toHaveBeenCalled()

    await type("real-estate-sale-price", "40")
    expect(problem("real-estate-sale-price")).toBeNull()
    await leave("real-estate-sale-price")
    expect(doors.saveRealEstateSettingsPart).toHaveBeenCalledWith({ saleFeeCents: 4000 })
  })

  it("says it could not be loaded, and reads it again on Try again", async () => {
    doors.loadRealEstateSettings.mockRejectedValueOnce(new Error("down")).mockResolvedValue(loaded)
    await draw(<RealEstateSettingsCard />)
    expect(document.body.textContent).toContain("The Real estate settings could not be loaded.")
    await act(async () => [...document.querySelectorAll("button")].find((each) => each.textContent === "Try again")!.click())
    expect(box("real-estate-free").value).toBe("2")
  })
})
