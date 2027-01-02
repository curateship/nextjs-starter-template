// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { SectionTabs } from "@/components/shared/section-tabs"
import { TodayChip } from "@/components/shared/today-chip"

/** A header's tabs in a wide panel and a narrow one, and the Today chip. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

vi.mock("@/components/shell/shell-layout", () => ({ useOptionalShellRuntime: () => null }))

let root: Root
beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const TABS = [
  { value: "mine", label: "Mine", count: 3 },
  { value: "shared", label: "Shared" },
]

it("draws the tabs and the dropdown, and shows one of them by the header's width", async () => {
  const pick = vi.fn()
  await act(async () => root.render(<SectionTabs value="mine" onValueChange={pick} tabs={TABS} label="Which trips" />))
  const tabs = document.querySelector("[data-slot=section-tabs]")!
  const menu = document.querySelector("[data-slot=section-tabs-menu]")!
  expect(tabs.className).toBe("hidden @2xl:contents")
  expect(menu.className).toBe("shrink-0 @2xl:hidden")
  expect([...tabs.querySelectorAll("[role=tab]")].map((tab) => tab.textContent)).toEqual(["Mine3", "Shared"])
  expect(menu.querySelector("button")?.getAttribute("aria-label")).toContain("Which trips")
})

it("waits for a wider header when told the tabs need one", async () => {
  await act(async () =>
    root.render(<SectionTabs value="mine" onValueChange={() => undefined} tabs={TABS} label="Which programs" wideAt="5xl" />)
  )
  expect(document.querySelector("[data-slot=section-tabs]")!.className).toBe("hidden @5xl:contents")
  expect(document.querySelector("[data-slot=section-tabs-menu]")!.className).toBe("shrink-0 @5xl:hidden")
})

it("says Today in the green every live status has", async () => {
  await act(async () => root.render(<TodayChip />))
  const chip = document.querySelector("[data-tone=live]")!
  expect(chip.textContent).toBe("Today")
})
