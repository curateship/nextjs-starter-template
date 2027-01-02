// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { FindCard, findCell, findColumns } from "@/components/viral/find-parts"
import type { ViralVideo } from "@/lib/viral/viral"
import { scoreViralVideo } from "@/lib/viral/viral-score"

function video(id: string, savedStatus: string | null): ViralVideo {
  return {
    key: `youtube:${id}`,
    platform: "youtube",
    platformVideoId: id,
    url: `https://www.youtube.com/shorts/${id}`,
    title: `Video ${id}`,
    channelId: "UCchannel",
    channelName: "Channel",
    subscribers: 1_000,
    views: 10_000,
    likes: 100,
    comments: 10,
    postedAt: "2099-01-01T00:00:00Z",
    durationSeconds: 30,
    thumbnailUrl: null,
    keywords: [],
    isNew: false,
    topicMatch: null,
    source: "search",
    sample: false,
    savedVideoId: savedStatus ? `saved-${id}` : null,
    savedStatus,
    hook: null,
    outlier: { times: null, typicalViews: null },
    vaultItemId: null,
    analysed: false,
    seen: false,
    growth: { times: null, gained: null },
    kind: "reel",
    slides: [],
    caption: "",
    sound: null,
    score: scoreViralVideo({
      views: 10_000,
      likes: 100,
      comments: 10,
      postedAt: "2099-01-01T00:00:00Z",
      followers: 1_000,
      breakdown: null,
      now: new Date("2099-01-02T00:00:00Z"),
    }),
  }
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const draw = (node: React.ReactNode) => act(() => root.render(<TooltipProvider>{node}</TooltipProvider>))

describe("a find being saved and watched", () => {
  it("says what it is doing on its card, where a finished one has a chip", () => {
    draw(<FindCard video={video("downloading", "downloading")} />)
    expect(container.querySelector('[role="status"]')?.textContent).toBe("Downloading…")
    draw(<FindCard video={video("done", "ready")} />)
    expect(container.querySelector("[data-processing]")).toBeNull()
    expect(container.textContent).toContain("Broken down")
    draw(<FindCard video={video("kept", "downloaded")} />)
    expect(container.querySelector("[data-processing]")).toBeNull()
    expect(container.textContent).toContain("Downloaded")
  })

  it("says it under the title in its row", () => {
    draw(findCell(video("watching", "analysing")).line)
    expect(container.querySelector("[data-processing]")?.textContent).toBe("Watching it…")
    expect(findCell(video("plain", null)).line).toBeUndefined()
  })
})

describe("the columns", () => {
  it("name who posted each find before its score, and leave Outlier out while none is one", () => {
    const one = { ...video("one", null), channelName: "@deskfit" }
    const columns = findColumns([one])
    expect(columns.slice(0, 2).map((column) => column.label)).toEqual(["Creator", "Score"])
    draw(columns[0].cell?.({ ...one, id: one.key }))
    expect(container.textContent).toBe("@deskfit")
    expect(columns.some((column) => column.key === "outlier")).toBe(false)
    expect(findColumns([{ ...one, outlier: { times: 12, typicalViews: 800 } }]).some((column) => column.key === "outlier")).toBe(true)
  })
})
