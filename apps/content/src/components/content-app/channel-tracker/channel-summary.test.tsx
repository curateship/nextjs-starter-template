// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, expect, it } from "vitest"

import { ChannelSummary, NOT_READ_YET } from "@/components/content-app/channel-tracker/tally-panes"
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

function show(videos: TallyVideo[], { money = CPM, ...over }: Partial<TallyView> = {}, onList = false) {
  const tally = { runs: [{}], reading: false, readError: null, isSample: false, videos, ...over } as TallyView
  act(() => root.render(<ChannelSummary tally={tally} videos={videos} moneyMap={moneyByVideo(videos, money)} money={money} onList={onList} />))
}
/** Each group as its name and figure. */
const groups = () => [...host.querySelectorAll("section")].map((each) => [each.querySelector("h3")?.textContent, each.querySelector("h3 + span")?.textContent])

it("lists earned, then each side, in that order, with live streams only when there are some", () => {
  show([video("a"), video("b", { kind: "short" })])
  expect(groups().map(([name]) => name)).toEqual(["Earned", "Long videos", "Shorts"])
  expect(groups()[1]).toEqual(["Long videos", "1"])
  show([video("a"), video("c", { kind: "stream" })])
  expect(groups().map(([name]) => name)).toEqual(["Earned", "Long videos", "Shorts", "Live streams"])
})

it("says why a figure is missing: no CPM, nothing posted, or never read", () => {
  show([video("a")], { money: { longCpm: null, shortsCpm: null, watchedOutOf100: 5 } })
  expect(groups()[0]).toEqual(["Earned", "-"])
  expect(host.textContent).toContain("Type a CPM")
  show([])
  expect(host.textContent).toContain("The channel posted nothing in this time.")
  show([], { runs: [] })
  expect(groups()).toEqual([])
  expect(host.textContent).toBe(NOT_READ_YET)
})

it("beside the saved list, never points at the tally's own time dropdown or Money menu", () => {
  show([], { money: { longCpm: null, shortsCpm: null, watchedOutOf100: 5 } }, true)
  expect(host.textContent).toContain("The channel has no videos.")
  expect(host.textContent).toContain("Open the tally and type a CPM")
  expect(host.textContent).not.toContain("time dropdown")
})
