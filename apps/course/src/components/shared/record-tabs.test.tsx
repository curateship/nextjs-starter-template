// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { RecordDetails } from "@/components/shared/record-details"
import { RecordNotice, RecordStatusDot, RecordStatusProvider } from "@/components/shared/record-status"
import type { RecordTab, RecordTabList } from "@/components/shared/record-tabs"
import { TooltipProvider } from "@/components/ui/tooltip"

/** A record's Details with tabs: what shows, what is kept, and what brings a tab forward. */

/** What Settings → Styling → Dashboard tabs says. Unset is a site that never chose, which reads as pills. */
let tabStyle: "pills" | "underline" | undefined
vi.mock("@/components/shell/shell-layout", () => ({
  useOptionalShellRuntime: () => ({ config: { styling: { dashboardTabs: tabStyle } } }),
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** How wide the block is, and every word in it, which jsdom can't measure. */
let room = 1000
const WORD_PX = 60
let root: Root
beforeEach(() => {
  room = 1000
  tabStyle = "underline"
  window.localStorage.clear()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => room)
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => WORD_PX)
  root = createRoot(document.body.appendChild(document.createElement("div")))
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ""
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const THREE: [RecordTab, RecordTab, RecordTab] = [
  { key: "general", name: "General", lines: <p>Name</p> },
  { key: "numbers", name: "Numbers", lines: <p>Views</p> },
  { key: "money", name: "Money", lines: <p>Earned</p> },
]
const draw = (tabs: RecordTabList, kind = "video") =>
  act(async () =>
    root.render(
      <TooltipProvider>
        <RecordStatusProvider>
          <RecordStatusDot status={{ label: "Posted", dot: "bg-green-600" }} />
          <RecordDetails storageId={kind} tabs={tabs} />
        </RecordStatusProvider>
      </TooltipProvider>
    )
  )
const row = () => [...document.querySelectorAll<HTMLElement>("[role=tab]")]
const showing = () => document.querySelector("[data-record-tab][data-state=active]")?.textContent
// Radix picks a tab on mouse down.
const click = (tab: HTMLElement) => act(async () => void tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
const frames = () => act(async () => void (await new Promise((done) => setTimeout(done, 60))))

it("shows one tab's lines at a time and keeps the others drawn", async () => {
  await draw(THREE)
  expect(row().map((tab) => tab.textContent)).toEqual(["General", "Numbers", "Money"])
  expect(showing()).toBe("Name")
  await click(row()[1])
  expect(showing()).toBe("Views")
  expect(document.body.textContent).toContain("Name")
})

it("keeps the tab picked last for that kind of record, and shows the first where there is none", async () => {
  await draw(THREE)
  await click(row()[2])
  await draw([THREE[0], THREE[1], null])
  expect(showing()).toBe("Name")
  await draw(THREE)
  expect(showing()).toBe("Earned")
})

it("leaves out a tab with no lines, and the row when one tab is left", async () => {
  await draw([THREE[0], { key: "numbers", name: "Numbers", lines: null }, { key: "money", name: "Money", lines: [false, null] }])
  expect(row()).toEqual([])
  expect(showing()).toBe("Name")
  expect(document.querySelector("[role=tabpanel]")).toBeNull()
})

it("puts the tabs that don't fit in the ⋮, and never the one showing", async () => {
  const dots = () => document.querySelector<HTMLElement>('[aria-label="More tabs of Details"]')
  await draw(THREE)
  expect(dots()).toBeNull()
  // Room for two and the ⋮.
  room = 150
  await draw([{ ...THREE[0], name: "General " }, { ...THREE[1], name: "Numbers " }, { ...THREE[2], name: "Money " }])
  expect(row().map((tab) => tab.textContent?.trim())).toEqual(["General", "Numbers"])
  await act(async () => void dots()!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
  const rest = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")]
  expect(rest.map((each) => each.textContent?.trim())).toEqual(["Money"])
  await act(async () => rest[0].click())
  expect(showing()).toBe("Earned")
  expect(row().map((tab) => tab.textContent?.trim())).toEqual(["General", "Money"])
})

it("is one stop of the Tab key, and the right arrow goes on to the ⋮", async () => {
  room = 150
  await draw(THREE)
  await act(async () => row()[1].focus())
  await act(async () => void row()[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
  expect(document.activeElement?.getAttribute("aria-label")).toBe("More tabs of Details")
  expect((document.activeElement as HTMLElement).tabIndex).toBe(-1)
  await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })))
  expect(document.activeElement).toBe(row()[1])
})

it("opens the tab with the line that stops the save, and lets another be picked after", async () => {
  await draw(THREE)
  await draw([THREE[0], { ...THREE[1], openWhen: true }, THREE[2]])
  expect(showing()).toBe("Views")
  await click(row()[0])
  expect(showing()).toBe("Name")
})

it("tells the dot about a tab that isn't showing, and a click on it opens that tab", async () => {
  await draw([THREE[0], { key: "check", name: "Check", lines: <RecordNotice>Blocked by Reddit</RecordNotice> }])
  const dot = document.querySelector<HTMLElement>("[data-slot=record-status]")!
  expect(dot.getAttribute("aria-label")).toBe("Status: Posted, needs a look")
  await act(async () => dot.click())
  const reason = [...document.querySelectorAll<HTMLElement>("[data-slot=record-status-tip] button")].find((each) => each.textContent === "Blocked by Reddit")
  await act(async () => reason!.click())
  await frames()
  expect(document.querySelector("[data-record-tab][data-state=active]")?.getAttribute("data-record-tab")).toBe("check")
})

it("draws the row as the shell's pills when Styling says pills, or was never set", async () => {
  tabStyle = "pills"
  await draw(THREE)
  expect(row().map((tab) => tab.getAttribute("data-slot"))).toEqual(["tabs-trigger", "tabs-trigger", "tabs-trigger"])
  expect(document.querySelector("[data-slot=tabs-list]")).not.toBeNull()
  await click(row()[1])
  expect(showing()).toBe("Views")
  tabStyle = undefined
  await draw([...THREE])
  expect(document.querySelector("[data-slot=tabs-list]")).not.toBeNull()
})

it("draws the row as words with a line when Styling says underline", async () => {
  await draw(THREE)
  expect(row().map((tab) => tab.getAttribute("data-slot"))).toEqual(["record-tab", "record-tab", "record-tab"])
  expect(document.querySelector("[data-slot=tabs-list]")).toBeNull()
})

it("puts the pills that don't fit in the ⋮, and the arrows reach it", async () => {
  tabStyle = "pills"
  // Three pills of 60px need 184px with their grey track. Two and the ⋮ need 156px.
  room = 183
  await draw(THREE)
  expect(row().map((tab) => tab.textContent)).toEqual(["General", "Numbers"])
  room = 155
  // A changed name is measured again, which a changed width alone is not here.
  await draw([{ ...THREE[0], name: "General " }, THREE[1], THREE[2]])
  expect(row().map((tab) => tab.textContent?.trim())).toEqual(["General"])
  await act(async () => row()[0].focus())
  await act(async () => void row()[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })))
  expect(document.activeElement?.getAttribute("aria-label")).toBe("More tabs of Details")
  await act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })))
  expect(document.activeElement).toBe(row()[0])
})

it("draws how many a tab holds after its name, in both styles, and says it out loud", async () => {
  const counted: RecordTabList = [THREE[0], { ...THREE[1], name: "Open tasks", count: 1204 }]
  for (const style of ["pills", "underline"] as const) {
    tabStyle = style
    await draw(counted)
    expect(row()[1].querySelector("[data-slot=tabs-count]")?.textContent).toBe((1204).toLocaleString())
    expect(row()[1].getAttribute("aria-label")).toBe(`Open tasks, ${(1204).toLocaleString()}`)
    expect(row()[0].querySelector("[data-slot=tabs-count]")).toBeNull()
  }
})

it("draws a tab's tip as an \"i\" at the end of the row while it shows, and in the heading when one tab is left", async () => {
  const tipped: RecordTabList = [THREE[0], { ...THREE[1], tip: "Counted once a day." }]
  const about = (name: string) => document.querySelector<HTMLElement>(`[aria-label="About ${name}"]`)
  for (const style of ["pills", "underline"] as const) {
    tabStyle = style
    window.localStorage.clear()
    await draw(tipped)
    expect(about("Numbers")).toBeNull()
    await click(row()[1])
    expect(about("Numbers")?.closest("[data-slot=record-tabs-row]")).not.toBeNull()
    await click(row()[0])
    expect(about("Numbers")).toBeNull()
  }

  await draw([null, { ...THREE[1], tip: "Counted once a day." }])
  expect(row()).toEqual([])
  expect(about("Details")).not.toBeNull()
  expect(about("Details")?.closest("[data-slot=record-tabs-row]")).toBeNull()
})
