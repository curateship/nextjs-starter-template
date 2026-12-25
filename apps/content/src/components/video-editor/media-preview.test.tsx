// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
} from "@/components/video-editor/editor-store"
import { StudioContextPanel } from "@/components/video-editor/studio-panels"
import { StudioStage } from "@/components/video-editor/studio-stage"
import type { VideoMediaItem } from "@/lib/api/video/media"
import { PlaybackClock } from "@/lib/video/playback-clock"
import { createEmptyTimeline } from "@/lib/video/timeline-schema"

/**
 * Content's Misc 5 on the real Media panel and the real stage, side by side
 * as the editor draws them: the list look with each file's recorded day, a
 * click that shows a file in the player with its own time bar, and the press
 * anywhere else that goes back to the timeline (media-panel.md,
 * media-preview.md). The server's answers and the timeline's own picture are
 * stood in; the browser check could not sign in while local Content runs on
 * the live database.
 */

const files = vi.hoisted(() => ({ media: [] as unknown[], unreadable: "" }))

/**
 * A stand-in for a module of server calls, whose real code reaches the
 * server's own files: the answers given, and nothing for every other call.
 */
const serverCalls = vi.hoisted(
  () => (answers: Record<string, unknown> = {}) =>
    new Proxy(answers, {
      has: () => true,
      get: (target, key: string) => (key in target ? target[key] : key === "then" ? undefined : async () => undefined),
    })
)

vi.mock("@/lib/api/video/media", () =>
  serverCalls({
    CLIP_FOOTAGE_MAX: 200,
    getVideoMediaErrorMessage: (error: unknown) => String(error),
    listVideoMedia: async () => ({
      media: files.media,
      total: files.media.length,
      page: 1,
      page_size: 30,
      total_pages: 1,
      collection_counts: { all: files.media.length, uncollected: files.media.length, this_video: files.media.length, by_collection: {} },
    }),
  })
)
// Both read from this app's own folder on load, which a test page has no address for.
vi.mock("@/server/video/stock-sound-files", () => serverCalls())
vi.mock("@/server/video/text-font-files", () => serverCalls())
vi.mock("@/components/video-editor/use-media-collections", () => ({
  useMediaCollections: () => ({ collections: [], loaded: true, reload: () => undefined }),
}))
vi.mock("@/components/video-editor/use-link-imports", () => ({
  useLinkImports: () => ({ imports: [], reload: () => undefined }),
}))
// A file's length is read by a real browser's player: every file here runs 3 seconds, but for the one named.
vi.mock("@/components/video-editor/media-clip", async () => {
  const { MediaDurationError } = await import("@/lib/video/timeline-utils")
  return {
    buildMediaClip: async (item: VideoMediaItem) => {
      if (item.original_name === files.unreadable) throw new MediaDurationError("This video could not be opened, so it was not added.")
      return {
        id: `clip-${item.id}`,
        kind: item.file_type,
        name: item.original_name,
        mediaId: item.id,
        startMs: 0,
        durationMs: 3_000,
        trimStartMs: 0,
      }
    },
  }
})
// The timeline's picture, which needs a real browser's video decoding.
vi.mock("@/components/video-editor/editor-preview", () => ({
  EditorPreview: () => (
    <div data-testid="timeline-picture">
      <div data-player-frame />
    </div>
  ),
}))
vi.mock("@/components/video-editor/project-guest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/video-editor/project-guest")>()),
  useEditorPersonKey: () => "person-1",
}))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useNavigate: () => () => Promise.resolve(),
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  // jsdom has no pointer capture and no media playback.
  window.HTMLElement.prototype.setPointerCapture = () => undefined
  window.HTMLElement.prototype.releasePointerCapture = () => undefined
  window.HTMLElement.prototype.hasPointerCapture = () => false
  window.HTMLMediaElement.prototype.play = function () {
    Object.defineProperty(this, "paused", { value: false, configurable: true })
    this.dispatchEvent(new Event("play"))
    return Promise.resolve()
  }
  window.HTMLMediaElement.prototype.pause = function () {
    Object.defineProperty(this, "paused", { value: true, configurable: true })
    this.dispatchEvent(new Event("pause"))
  }
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  localStorage.clear()
})

function item(overrides: Partial<VideoMediaItem>): VideoMediaItem {
  return {
    id: "m1",
    filename: "m1_DJI_0005.MP4",
    original_name: "DJI_0005.MP4",
    alt_text: null,
    file_size: 1_524_713_390,
    mime_type: "video/mp4",
    file_type: "video",
    url: "https://files.example/m1.mp4",
    playback_url: "https://files.example/m1-smooth.mp4",
    created_at: "2026-12-05T10:00:00.000Z",
    updated_at: "2026-12-05T10:00:00.000Z",
    proxy_status: "ready",
    proxy_note: null,
    proxy_stage: null,
    proxy_progress: null,
    filmstrip_status: "ready",
    filmstrip_stage: null,
    filmstrip_progress: null,
    collection_ids: [],
    recorded_on: null,
    recorded_at: null,
    ...overrides,
  }
}

async function mountEditor() {
  const store = createEditorStore(createInitialEditorState(createEmptyTimeline()), "Test video")
  const clock = new PlaybackClock()
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock,
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <div className="studio-root">
            <div data-screen-label="Panel">
              <StudioContextPanel panel="media" soundsTab="music" onSoundsTabChange={() => undefined} toolsView="list" onToolsViewChange={() => undefined} />
            </div>
            <StudioStage />
            <div data-timeline-drop data-testid="timeline">Timeline</div>
          </div>
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  // The list request's answer.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
  return { store, clock }
}

const byLabel = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLElement
const player = () => document.querySelector("[data-media-preview-player]")
const press = (element: Element) =>
  act(async () => {
    element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: 10, clientY: 10, pointerId: 1 }))
    element.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, clientX: 10, clientY: 10, pointerId: 1 }))
  })

describe("the Media panel's list and grid (Misc 5)", () => {
  it("has one icon for the other look before +, and lists each file's name, size and recorded day", async () => {
    files.media = [
      item({ id: "m1", original_name: "DJI_0005.MP4", recorded_on: "2026-03-03" }),
      item({ id: "m2", original_name: "Screenshot.png", file_type: "image", mime_type: "image/png", file_size: 53_248, recorded_on: null }),
    ]
    await mountEditor()
    const order = [...document.querySelectorAll("button[aria-label]")]
      .map((each) => each.getAttribute("aria-label"))
      .filter((label) => ["Show as a grid", "Show as a list", "Add media or collection"].includes(label!))
    expect(order).toEqual(["Show as a list", "Add media or collection"])

    await act(async () => byLabel("Show as a list").click())
    expect(byLabel("Show as a list")).toBeNull()
    expect(byLabel("Show as a grid")).not.toBeNull()
    const rows = [...document.querySelectorAll('[data-screen-label="Panel"] [data-keeps-media-preview] button[aria-pressed]')].map((each) => each.textContent)
    expect(rows[0]).toContain("DJI_0005.MP4")
    expect(rows[0]).toContain("1.42 GB · Recorded Mar 3, 2026")
    // A screenshot says nothing about when it was taken, so its row says when it was added.
    expect(rows[1]).toContain("52 KB · Added Dec 5, 2026")
    // The pick is kept for the next visit.
    expect(localStorage.getItem("editor-media-layout")).toContain("list")
  })
})

describe("a Media file in the player (Misc 5)", () => {
  it("shows a clicked video in the player with its own time bar, and the bar under it drives the file", async () => {
    files.media = [item({ id: "m1", original_name: "DJI_0005.MP4" })]
    const { clock } = await mountEditor()
    const pause = vi.spyOn(clock, "pause")
    await press(byLabel("DJI_0005.MP4"))

    const video = player()?.querySelector("video")
    expect(video?.getAttribute("src")).toBe("https://files.example/m1-smooth.mp4")
    expect(byLabel("DJI_0005.MP4").getAttribute("aria-pressed")).toBe("true")
    expect(player()?.querySelector('[role="slider"]')?.getAttribute("aria-label")).toBe("Where in DJI_0005.MP4")
    // The timeline stops and its picture hides under the file's.
    expect(pause).toHaveBeenCalled()
    expect(document.querySelector(".studio-stage-preview")?.hasAttribute("data-media-preview")).toBe(true)
    // The bar under the picture is the file's now: no thumbnail button and no shape.
    expect(byLabel("Make a thumbnail from this frame")).toBeNull()
    expect(byLabel("Shape")).toBeNull()

    // Its time bar jumps the file: 60s of a 120s file.
    Object.defineProperty(video!, "duration", { value: 120, configurable: true })
    await act(async () => video!.dispatchEvent(new Event("loadedmetadata")))
    const thumb = player()!.querySelector('[role="slider"]') as HTMLElement
    expect(thumb.getAttribute("aria-valuetext")).toBe("0:00 of 2:00")
    await act(async () => {
      thumb.focus()
      thumb.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }))
    })
    expect(video!.currentTime).toBe(120)

    // Space plays and pauses the file, never the timeline.
    const timelinePlay = vi.spyOn(clock, "toggle")
    await act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", key: " ", bubbles: true })))
    expect(timelinePlay).not.toHaveBeenCalled()
  })

  it("goes back to the timeline on a press on the timeline, anywhere else, or Escape, and stays on a press on the player", async () => {
    files.media = [item({ id: "m1", original_name: "DJI_0005.MP4" })]
    await mountEditor()

    await press(byLabel("DJI_0005.MP4"))
    await press(player()!)
    expect(player()).not.toBeNull()
    await press(document.querySelector('[data-testid="timeline"]')!)
    expect(player()).toBeNull()
    expect(byLabel("Make a thumbnail from this frame")).not.toBeNull()

    await press(byLabel("DJI_0005.MP4"))
    await press(byLabel("Add media or collection"))
    expect(player()).toBeNull()

    await press(byLabel("DJI_0005.MP4"))
    await act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    expect(player()).toBeNull()
  })

  it("shows a picture still, with no time bar and nothing to play; a sound stays in its card", async () => {
    files.media = [
      item({ id: "m2", original_name: "Poster.jpg", file_type: "image", mime_type: "image/jpeg", url: "https://files.example/poster.jpg" }),
      item({ id: "m3", original_name: "Voice.m4a", file_type: "audio", mime_type: "audio/mp4" }),
    ]
    await mountEditor()
    await press(byLabel("Poster.jpg"))
    expect(player()?.querySelector("img")?.getAttribute("src")).toBe("https://files.example/poster.jpg")
    expect(player()?.querySelector('[role="slider"]')).toBeNull()
    expect(document.querySelector("[data-stage-play]")).toBeNull()

    await press(document.querySelector('[aria-label="Play Voice.m4a"]')!.closest('[data-slot="card"]') ?? byLabel("Play Voice.m4a"))
    // A press on a sound goes back to the timeline; a sound never shows in the player.
    expect(player()).toBeNull()
  })

  it("has no small play button on a video tile any more", async () => {
    files.media = [item({ id: "m1", original_name: "DJI_0005.MP4" })]
    await mountEditor()
    expect(byLabel("Play DJI_0005.MP4")).toBeNull()
  })
})

describe("a press round the player (Misc 6)", () => {
  it("lets go of the picked clips on the empty part, and keeps them on the picture, Play and the bar", async () => {
    files.media = []
    const { store } = await mountEditor()
    const picks = () => store.getSnapshot().state.selectedClipIds
    const pick = () => act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["a", "b"] }))
    const frame = document.querySelector("[data-player-frame]")!

    for (const kept of [frame, document.querySelector("[data-stage-play]")!, byLabel("Shape")]) {
      await pick()
      await press(kept)
      expect(picks()).toEqual(["a", "b"])
    }
    for (const empty of [frame.parentElement!, document.querySelector('[data-screen-label="Preview stage"]')!]) {
      await pick()
      await press(empty)
      expect(picks()).toEqual([])
    }
  })
})

describe("dragging several ticked files (Features/18 Part 1)", () => {
  const at = (type: string, x: number, y: number) => new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y, pointerId: 1 })

  /** Drags from the tile's tick box to the first track, as far as letting go. */
  async function dragToTrack(name: string, trackId: string) {
    const lane = document.createElement("div")
    lane.dataset.trackLane = ""
    lane.dataset.trackId = trackId
    document.elementsFromPoint = () => [lane]
    const box = byLabel(`Select ${name}`)
    await act(async () => {
      box.dispatchEvent(at("pointerdown", 10, 10))
      box.dispatchEvent(at("pointermove", 300, 300))
    })
    const label = [...document.querySelectorAll<HTMLElement>("[aria-hidden]")].find((each) => each.style.position === "fixed")?.textContent
    await act(async () => {
      box.dispatchEvent(at("pointerup", 300, 300))
      // The click a browser sends after the drag.
      box.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }))
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
    return label
  }

  const ticked = (name: string) => byLabel(`Select ${name}`)?.getAttribute("aria-checked")
  async function openWithThree() {
    files.media = [
      item({ id: "m3", original_name: "DJI_0003.MP4", recorded_at: "2026-12-04T20:10:00.000Z" }),
      item({ id: "m1", original_name: "DJI_0001.MP4", recorded_at: "2026-12-04T20:00:00.000Z" }),
      item({ id: "m2", original_name: "DJI_0002.MP4", recorded_at: "2026-12-04T20:05:00.000Z" }),
    ]
    const { store } = await mountEditor()
    await act(async () => byLabel("Select").click())
    return { store, trackId: store.getSnapshot().state.tracks[0].id, clips: () => store.getSnapshot().state.tracks.flatMap((track) => track.clips) }
  }

  it("carries every ticked file, lays them in the order they were filmed, and closes Select", async () => {
    files.unreadable = ""
    const { store, trackId, clips } = await openWithThree()
    for (const name of ["DJI_0003.MP4", "DJI_0001.MP4"]) await act(async () => byLabel(`Select ${name}`).click())
    expect(await dragToTrack("DJI_0003.MP4", trackId)).toBe("2 files")
    expect(clips().map((clip) => [clip.name, clip.startMs])).toEqual([
      ["DJI_0001.MP4", 0],
      ["DJI_0003.MP4", 3_000],
    ])
    expect(byLabel("Select DJI_0001.MP4")).toBeNull()
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(clips()).toEqual([])
  })

  it("carries an unticked file alone, and leaves the ticks as they were", async () => {
    files.unreadable = ""
    const { trackId, clips } = await openWithThree()
    for (const name of ["DJI_0003.MP4", "DJI_0001.MP4"]) await act(async () => byLabel(`Select ${name}`).click())
    expect(await dragToTrack("DJI_0002.MP4", trackId)).toBe("DJI_0002.MP4")
    expect(clips().map((clip) => clip.name)).toEqual(["DJI_0002.MP4"])
    expect([ticked("DJI_0001.MP4"), ticked("DJI_0002.MP4"), ticked("DJI_0003.MP4")]).toEqual(["true", "false", "true"])
  })

  it("adds nothing and keeps the ticks when one file's length can't be read", async () => {
    files.unreadable = "DJI_0001.MP4"
    const { trackId, clips } = await openWithThree()
    for (const name of ["DJI_0003.MP4", "DJI_0001.MP4"]) await act(async () => byLabel(`Select ${name}`).click())
    await dragToTrack("DJI_0003.MP4", trackId)
    expect(clips()).toEqual([])
    expect(ticked("DJI_0003.MP4")).toBe("true")
  })
})
