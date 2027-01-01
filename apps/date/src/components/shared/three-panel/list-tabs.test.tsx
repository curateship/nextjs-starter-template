// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/components/shared/three-panels", () => ({ PanelReopenButton: () => null }))

import { ListTabs, ListTabsProvider } from "@/components/shared/three-panel/list-tabs"
import { TooltipProvider } from "@/components/ui/tooltip"

/** The tabs a dashboard hands its lists once: each list says which one it is, and its own counts win. */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

let root: Root
const pick = vi.fn()
beforeEach(() => {
  pick.mockReset()
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
})

const draw = (value: string, counts?: Record<string, number>) =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <ListTabsProvider
          value={{
            name: "Events",
            shown: 2,
            tabs: [
              { key: "upcoming", label: "Upcoming", count: 9 },
              { key: "past", label: "Past", count: 4 },
              { key: "featured", label: "Featured events", count: 1 },
            ],
            onPick: pick,
          }}
        >
          <ListTabs value={value} counts={counts} />
        </ListTabsProvider>
      </TooltipProvider>
    )
  )
const tabs = () => [...document.querySelectorAll("[role=tab]")].map((tab) => tab.textContent)

it("shows the first few, with the list's own counts over the site's", async () => {
  await draw("upcoming", { upcoming: 2 })
  expect(tabs()).toEqual(["Upcoming2", "Past4"])
})

it("draws a list from the ⋮ after the tabs while it is the one showing, and opens the rest from there", async () => {
  await draw("featured")
  expect(tabs()).toEqual(["Upcoming9", "Past4", "Featured events1"])
  await act(async () => document.querySelector<HTMLElement>('[aria-label="More for events"]')!.click())
  const row = [...document.querySelectorAll("button")].filter((each) => each.textContent?.startsWith("Past")).at(-1)!
  await act(async () => row.click())
  expect(pick).toHaveBeenCalledWith("past")
})

it("draws nothing where no dashboard handed any over", async () => {
  await act(async () => root.render(<ListTabs value="upcoming" />))
  expect(document.body.textContent).toBe("")
})
