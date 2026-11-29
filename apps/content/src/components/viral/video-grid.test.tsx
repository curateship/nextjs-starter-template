// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ScrollArea } from "@/components/ui/scroll-area"
import { TooltipProvider } from "@/components/ui/tooltip"
import { VideoGrid, VideoList } from "@/components/viral/video-grid"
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

const VIDEOS = [
  video("plain", null),
  video("downloading", "downloading"),
  video("watching", "analysing"),
  video("done", "ready"),
]

const COMMON = {
  videos: VIDEOS,
  // Somebody has since clicked another video: the working ones must still say so.
  selectedKey: "youtube:plain",
  onPick: () => undefined,
  ticked: new Set<string>(),
  onTick: () => undefined,
}

let container: HTMLDivElement
let root: Root

/** jsdom has no ResizeObserver, and the scroll area measures itself. */
class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = StubResizeObserver
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function processing() {
  return [...container.querySelectorAll("[data-processing]")].map((element) =>
    element.textContent?.includes("Video downloading")
      ? "downloading"
      : element.textContent?.includes("Video watching")
        ? "watching"
        : "other"
  )
}

describe("a video being saved and broken down", () => {
  it("stands out in the grid while another video is picked, saying what it is doing", () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <VideoGrid size="medium" {...COMMON} />
        </TooltipProvider>
      )
    )
    expect(processing()).toEqual(["downloading", "watching"])
    const strips = [...container.querySelectorAll('[role="status"]')].map((one) => one.textContent)
    expect(strips).toEqual(["Downloading…", "Watching it…"])
    // A finished one is not highlighted; it carries its "Broken down" chip.
    expect(container.textContent).toContain("Broken down")
  })

  it("stands out in the list too", () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <ScrollArea>
            <VideoList {...COMMON} sort="score" direction="desc" onSort={() => undefined} />
          </ScrollArea>
        </TooltipProvider>
      )
    )
    expect(processing()).toEqual(["downloading", "watching"])
  })
})

describe("a downloaded video", () => {
  it("is finished, not amber, and carries its Downloaded chip", () => {
    act(() =>
      root.render(
        <TooltipProvider>
          <VideoGrid size="medium" {...COMMON} videos={[video("kept", "downloaded")]} />
        </TooltipProvider>
      )
    )
    expect(processing()).toEqual([])
    expect(container.textContent).toContain("Downloaded")
  })
})

describe("the Channel column", () => {
  it("opens a tallied channel's saved tally, and leaves any other channel as plain text", () => {
    const opened: string[] = []
    const tallied = { ...video("one", null), channelId: "UCtallied", channelName: "Tallied" }
    const untallied = { ...video("two", null), channelId: "UCother", channelName: "Not tallied" }
    act(() =>
      root.render(
        <TooltipProvider>
          <ScrollArea>
            <VideoList
              {...COMMON}
              ticked={undefined}
              onTick={undefined}
              videos={[tallied, untallied]}
              sort="score"
              direction="desc"
              onSort={() => undefined}
              tallyFor={(one) => (one.channelId === "UCtallied" ? "tally-1" : undefined)}
              onOpenTally={(id) => opened.push(id)}
            />
          </ScrollArea>
        </TooltipProvider>
      )
    )
    const heads = [...container.querySelectorAll("thead th")].map((one) => one.textContent?.trim())
    expect(heads.slice(0, 3)).toEqual(["Video", "Channel", "Score"])
    const rows = [...container.querySelectorAll("tbody tr")]
    const button = rows[0].querySelectorAll("td")[1].querySelector("button")
    expect(button?.textContent).toBe("Tallied")
    expect(rows[1].querySelectorAll("td")[1].querySelector("button")).toBeNull()
    expect(rows[1].querySelectorAll("td")[1].textContent).toBe("Not tallied")
    act(() => button?.click())
    expect(opened).toEqual(["tally-1"])
  })
})
