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
  loadPaidAdIn: vi.fn(async () => false),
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
import { loadPaidAdIn, sendYoutubeUpload, writeYoutubeUploadWords } from "@/lib/api/social/youtube"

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

  const open = (startItemId: string | null = null, channel: unknown = null) =>
    act(async () =>
      root.render(
        <TooltipProvider>
          <YoutubeComposer
            key={startItemId ?? "none"}
            projectId="p1"
            posts={[]}
            channel={channel as never}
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

  it("puts back what Write with AI wrote over, also after a second try, and offers nothing on empty boxes (Polish/21 Part 2)", async () => {
    const written = (words: string) => ({ titles: [`${words} one`, `${words} two`], description: `${words} description`, tags: [words] })
    const write = vi.mocked(writeYoutubeUploadWords)
    const undo = () => [...host.querySelectorAll("button")].find((each) => each.textContent === "Undo rewrite")
    await open(null, { id: "c1", handle: "walks", phone: false })
    await act(async () => host.querySelector<HTMLElement>("#youtube-ai-tools, [aria-label='AI']")!.click())
    await type("about", "A walk")
    write.mockResolvedValueOnce(written("empty") as never)
    await press("Write with AI")
    expect(box("title").value).toBe("empty one")
    expect(undo()).toBeUndefined()

    await press("Pick a")
    await type("tags", "toronto, dusk")
    let land: (words: never) => void = () => undefined
    write.mockImplementationOnce(() => new Promise((resolve) => (land = resolve)))
    await press("Write with AI")
    // Typed while the AI is still writing.
    await type("description", "My own words")
    await act(async () => land(written("first") as never))
    await press("first two")
    write.mockResolvedValueOnce(written("second") as never)
    await press("Write with AI")
    expect([box("title").value, box("description").value, box("tags").value]).toEqual(["second one", "second description", "second"])
    write.mockRejectedValueOnce(new Error("busy"))
    await press("Write with AI")
    expect(box("description").value).toBe("second description")
    await press("Undo rewrite")
    expect([box("description").value, box("tags").value]).toEqual(["My own words", "toronto, dusk"])
    expect(undo()).toBeUndefined()
  })

  it("starts Paid promotion from the picked video's export, until it is ticked by hand (Features 18, Part 6)", async () => {
    const paidIn = vi.mocked(loadPaidAdIn)
    paidIn.mockImplementation(async (id) => id === "a")
    const tick = () => host.querySelector<HTMLElement>("#youtube-paid-promotion")!
    const on = () => tick().getAttribute("aria-checked") === "true"
    const says = () => host.textContent!.includes("This video has a paid ad in it.")
    await open(null, { id: "c1", handle: "walks", profileName: "Walks" })
    expect([on(), says()]).toEqual([false, false])
    await press("Pick a")
    expect([on(), says()]).toEqual([true, true])
    await press("Remove the video")
    await press("Pick b")
    expect([on(), says()]).toEqual([false, false])
    await press("Remove the video")
    await press("Pick a")
    await act(async () => tick().click())
    expect([on(), says()]).toEqual([false, true])
    await press("Remove the video")
    await press("Pick a")
    // His own untick stays, and goes out as he left it.
    expect(on()).toBe(false)
    await press("Upload")
    expect(sendYoutubeUpload).toHaveBeenLastCalledWith(expect.objectContaining({ paidPromotion: false }))
    // The next upload starts again.
    await press("Pick a")
    expect(on()).toBe(true)
  })

  it("asks again on Upload when the first look failed, and sends nothing while it can't be told", async () => {
    const paidIn = vi.mocked(loadPaidAdIn)
    const send = vi.mocked(sendYoutubeUpload)
    send.mockClear()
    paidIn.mockRejectedValue(new Error("down"))
    await open(null, { id: "c1", handle: "walks", profileName: "Walks" })
    await press("Pick a")
    await press("Upload")
    expect(send).not.toHaveBeenCalled()
    paidIn.mockResolvedValue(true)
    await press("Upload")
    expect(send).toHaveBeenLastCalledWith(expect.objectContaining({ paidPromotion: true }))
    paidIn.mockResolvedValue(false)
  })

  it("keeps words left from before out of a video opened with Post to YouTube", async () => {
    localStorage.setItem("content-kept:youtube-description:guest:p1", JSON.stringify("Old words"))
    await open("a")
    expect(box("description").value).toBe("Caption A")
  })
})
