// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("@/components/shared/widgets/widget-card", () => ({
  WidgetCard: ({ title, tip, children }: { title: string; tip?: string; children: React.ReactNode }) => (
    <section aria-label={title} data-tip={tip}>
      {children}
    </section>
  ),
}))
vi.mock("@/components/shared/widgets/widget-menus", () => ({ WidgetMenu: () => null }))
vi.mock("@/components/shared/widgets/widget-grid", () => ({
  WidgetGrid: ({ offer, drawWidget }: { offer: { choices: readonly { id: string }[] }; drawWidget: (id: string) => React.ReactNode }) => (
    <>
      {offer.choices.map((widget) => (
        <div key={widget.id}>{drawWidget(widget.id)}</div>
      ))}
    </>
  ),
}))

import type * as React from "react"
import { InboxIcon } from "lucide-react"

import { NumberCard } from "@/components/shared/three-panel/number-card"
import { DashboardOverview, NeedsYouCard, OverviewList, weekAgainstLast } from "@/components/shared/three-panel/overview"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})
const draw = (node: React.ReactNode) => act(async () => root.render(node))
const button = (text: string) => [...host.querySelectorAll("button")].find((each) => each.textContent?.includes(text))

type Read = { rows: string[] }
const retry = vi.fn()
const overview = (read: { data: Read | null; error: string | null }) => (
  <DashboardOverview<"needs", Read>
    offer={{ choices: [{ id: "needs", label: "Needs you", icon: InboxIcon, tip: "Samples are not counted." }] }}
    layout={{} as never}
    onChange={vi.fn()}
    read={{ ...read, retry }}
    draw={{ needs: (data) => <p>{data.rows.join(", ")}</p> }}
  />
)

it("waits, says a failed read with a way to try again, and then draws the card with its title", async () => {
  await draw(overview({ data: null, error: null }))
  expect(host.textContent).toBe("Reading…")
  await draw(overview({ data: null, error: "That did not work." }))
  expect(host.textContent).toContain("That did not work.")
  await act(async () => host.querySelector("button")!.click())
  expect(retry).toHaveBeenCalledTimes(1)
  await draw(overview({ data: { rows: ["One", "Two"] }, error: null }))
  expect(host.querySelector("[aria-label='Needs you']")!.textContent).toBe("One, Two")
})

it("opens a row's record, and the whole list from the last row", async () => {
  const [open, all] = [vi.fn(), vi.fn()]
  await draw(<OverviewList empty="Nothing yet." rows={[{ key: "a", title: "Café Luna", value: "3 saves", onOpen: open }]} onSeeAll={all} />)
  await act(async () => button("Café Luna")!.click())
  await act(async () => button("See all")!.click())
  expect([open.mock.calls.length, all.mock.calls.length]).toEqual([1, 1])
  await draw(<OverviewList empty="Nothing yet." rows={[]} onSeeAll={all} />)
  expect(host.textContent).toBe("Nothing yet.")
})

it("is a button only when a number has a list to open", async () => {
  await draw(<NumberCard value={1204} line="Views" />)
  expect(host.querySelector("button")).toBeNull()
  expect(host.textContent).toBe("1,204Views")
})

it("says how long the oldest has waited, and that nothing waits", async () => {
  await draw(<NeedsYouCard waiting={2} oldest={new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)} onOpen={vi.fn()} />)
  expect(host.textContent).toBe("2Waiting for your answer. The oldest: 3 days.")
  await draw(<NeedsYouCard waiting={2} oldest={null} onOpen={vi.fn()} />)
  expect(host.textContent).toBe("2Waiting for your answer")
  await draw(<NeedsYouCard waiting={0} oldest={null} onOpen={vi.fn()} />)
  expect(host.textContent).toBe("0Nothing is waiting for your answer")
})

it("compares a week with the one before", () => {
  expect(weekAgainstLast(1500, 1294)).toBe("Last 7 days, up 206 on the week before")
  expect(weekAgainstLast(1, 3)).toBe("Last 7 days, down 2 on the week before")
  expect(weekAgainstLast(4, 4)).toBe("Last 7 days, the same as the week before")
})
