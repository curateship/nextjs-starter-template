// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const items = vi.hoisted(() => ({
  a: { id: "a", title: "Queen Street at dusk", description: "", captions: {}, caption: "Caption A", fileUrl: "/a.mp4", coverUrl: "", width: 1920, height: 1080, durationMs: 600_000 },
  b: { id: "b", title: "B".repeat(140), description: "", captions: {}, caption: "Caption B", fileUrl: "/b.mp4", coverUrl: "", width: 1920, height: 1080, durationMs: 600_000 },
}))
vi.mock("@/lib/api/social/youtube", () => ({
  getYoutubeErrorMessage: () => "failed",
  loadMainThumbnailFor: async () => "",
  loadRelatedVideo: async () => ({ post: null }),
  sendYoutubeUpload: vi.fn(),
  writeYoutubeUploadWords: vi.fn(),
}))
vi.mock("@/lib/api/archive/items", () => ({ getArchiveErrorMessage: () => "failed", loadArchiveItem: async (id: "a" | "b") => items[id] }))
vi.mock("@/lib/api/archive/posting", () => ({ loadArchivePicks: async () => ({ items: [], draftIds: [] }) }))
vi.mock("@/lib/archive/fit", () => ({ fitWarnings: () => [] }))
vi.mock("@/components/social/youtube/media-slot", () => ({
  MediaSlot: ({ label, onArchivePick }: { label: string; onArchivePick?: (pick: unknown) => void }) =>
    label === "Video" ? (
      <>
        {(["a", "b"] as const).map((id) => (
          <button key={id} type="button" onClick={() => onArchivePick?.({ item: items[id], mediaUrl: items[id].fileUrl, mediaUrls: [], caption: items[id].caption, warnings: [] })}>
            {`Pick ${id}`}
          </button>
        ))}
      </>
    ) : null,
}))

import { TooltipProvider } from "@/components/ui/tooltip"

import { YoutubeComposer } from "./youtube-composer"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

/** New post's words belong to the video they were written for (Polish/20 Parts 1 and 2). */
describe("YouTube's New post keeps words per video", () => {
  let root: Root
  let host: HTMLDivElement
  beforeAll(() => {
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver
  })
  beforeEach(() => {
    localStorage.clear()
    host = document.body.appendChild(document.createElement("div"))
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    host.remove()
  })

  const open = (startItemId: string | null = null) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <YoutubeComposer
            key={startItemId ?? "none"}
            projectId="p1"
            posts={[]}
            channel={null}
            templates={[]}
            channelPicker={null}
            onPosted={async () => {}}
            startItemId={startItemId}
          />
        </TooltipProvider>
      )
    )
  const press = (words: string) =>
    act(async () => ([...host.querySelectorAll("button")].find((each) => (each.textContent || each.getAttribute("aria-label")) === words) as HTMLElement).click())
  const box = (id: string) => host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#youtube-${id}`)!
  const type = (id: string, value: string) =>
    act(async () => {
      const element = box(id)
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(element, value)
      element.dispatchEvent(new Event("input", { bubbles: true }))
    })

  it("fills an empty Title with the video's name, cut at 100, and leaves a typed one", async () => {
    await open()
    await press("Pick b")
    expect(box("title").value).toBe("B".repeat(100))
    expect(box("description").value).toBe("Caption B")
    await press("Remove the video")
    await type("title", "My own title")
    await press("Pick a")
    expect(box("title").value).toBe("My own title")
    expect(box("description").value).toBe("Caption A")
  })

  it("gives another video its own boxes, and the first its words back", async () => {
    await open()
    await press("Pick a")
    await type("description", "Half written for A")
    await type("tags", "toronto")
    await press("Remove the video")
    await press("Pick b")
    expect(box("description").value).toBe("Caption B")
    expect(box("tags").value).toBe("")
    await type("title", "Named for B")
    await press("Remove the video")
    await press("Pick a")
    expect(box("title").value).toBe("Queen Street at dusk")
    expect(box("description").value).toBe("Half written for A")
    expect(box("tags").value).toBe("toronto")
  })

  it("keeps words left from before out of a video opened with Post to YouTube", async () => {
    localStorage.setItem("content-kept:youtube-description:guest:p1", JSON.stringify("Old words"))
    await open("a")
    expect(box("description").value).toBe("Caption A")
  })
})
