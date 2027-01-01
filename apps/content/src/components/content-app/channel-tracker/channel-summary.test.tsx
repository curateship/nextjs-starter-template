// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest"

import { channelTabs } from "@/components/content-app/channel-tracker/tally-panes"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { TallyView } from "@/lib/api/content-app/channel-tracker"
import { moneyByVideo, type TallyVideo } from "@/lib/content-app/channel-tracker/tally"

let root: Root
let host: HTMLElement
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
beforeEach(() => {
  host = document.createElement("div")
  root = createRoot(host)
})
afterEach(() => act(() => root.unmount()))

const video = (id: string, over: Partial<TallyVideo> = {}): TallyVideo => ({
  id,
  title: id,
  thumbnailUrl: null,
  kind: "long",
  durationSeconds: 600,
  views: 1000,
  likes: null,
  comments: null,
  postedAt: "2026-01-01T00:00:00Z",
  roughDate: false,
  monthKnown: true,
  ...over,
})
const CPM = { longCpm: 4, shortsCpm: 0.05, watchedOutOf100: 5 }

function show(videos: TallyVideo[], { money = CPM, ...over }: Partial<TallyView> = {}) {
  const tally = { runs: [{}], reading: false, readError: null, isSample: false, videos, ...over } as TallyView
  const read = channelTabs({ tally, videos, moneyMap: moneyByVideo(videos, money), money, cpms: <p>CPMs</p> })
  const tabs = [read.numbers, read.money].filter((tab) => tab !== null)
  act(() =>
    root.render(
      <TooltipProvider>
        {tabs.map((tab) => (
          <div key={tab.key} id={tab.key}>
            {tab.lines}
          </div>
        ))}
      </TooltipProvider>
    )
  )
  return tabs.map((tab) => tab.name)
}
const words = (tab: string) => host.querySelector(`#${tab}`)?.textContent ?? ""

it("has Numbers with each side's videos, then Money, with live streams only when there are some", () => {
  expect(show([video("a"), video("b", { kind: "short" })])).toEqual(["Numbers", "Money"])
  expect(words("numbers")).toContain("Long videos1")
  expect(words("numbers")).toContain("Shorts1")
  expect(words("numbers")).not.toContain("stream")
  expect(words("money")).toContain("Earned")
  expect(words("money")).toContain("CPMs")
  show([video("a"), video("c", { kind: "stream" })])
  expect(words("numbers")).toContain("streams1")
})

it("says why a figure is missing: no CPM or nothing posted", () => {
  show([video("a")], { money: { longCpm: null, shortsCpm: null, watchedOutOf100: 5 } })
  expect(words("money")).toContain("EarnedNone")
  expect(words("money")).toContain("Type a CPM")
  show([], { videos: [video("a")] })
  expect(words("numbers")).toContain("The channel posted nothing in this time.")
})

it("has only the CPMs for a channel no run has read", () => {
  expect(show([], { runs: [] })).toEqual(["Money"])
  expect(host.textContent).toBe("CPMs")
})

it("never points at the time dropdown for a channel with no videos at all", () => {
  show([])
  expect(words("numbers")).toContain("The channel has no videos.")
  expect(host.textContent).not.toContain("time dropdown")
})
