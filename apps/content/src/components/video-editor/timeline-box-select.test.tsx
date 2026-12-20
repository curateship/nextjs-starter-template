// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { forgetServerViewsForTest } from "@/lib/video/editor-view-memory"
import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { StudioTimeline } from "@/components/video-editor/studio-timeline"
import { PlaybackClock } from "@/lib/video/playback-clock"

/**
 * Picking clips with a box on the timeline and dragging them together
 * (`workspace/docs/timeline-box-select.md`), pressed through the real lanes.
 * The page here has no layout, so each lane is given the place it has on
 * screen: lanes 52 pixels tall under a 28 pixel ruler, time zero 120 pixels
 * in, past the lane names.
 */

// The clip menu asks whether the Media panel is on screen, for Show in Media (Polish/14 Part 27).
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@tanstack/react-router", () => ({
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
  useNavigate: () => () => undefined,
  useRouter: () => ({ invalidate: () => undefined }),
}))
// The timeline reaches the export's server code, which reads files off disk.
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
const toasts = vi.hoisted(() => ({ said: [] as string[] }))
vi.mock("@/lib/toast/error-toast", async (original) => ({
  ...(await original<typeof import("@/lib/toast/error-toast")>()),
  showErrorToast: (message: string) => toasts.said.push(message),
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const GUTTER = 120
const RULER_H = 28
const ROW_H = 52

beforeAll(() => {
  window.HTMLElement.prototype.setPointerCapture ??= () => undefined
  window.HTMLElement.prototype.releasePointerCapture ??= () => undefined
  window.HTMLElement.prototype.hasPointerCapture ??= () => false
  // The timeline puts back where it was last scrolled to.
  window.HTMLElement.prototype.scrollTo ??= () => undefined
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const lanes = [...document.querySelectorAll("[data-track-lane]")]
    const lane = lanes.indexOf(this)
    const top = lane === -1 ? 0 : RULER_H + lane * ROW_H
    const height = lane === -1 ? 600 : ROW_H
    return { left: 0, top, right: 1600, bottom: top + height, width: 1600, height, x: 0, y: top, toJSON() {} } as DOMRect
  }
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  localStorage.clear()
  // The server's copy of the view is kept in memory too: left over, the next test's timeline would open
  // where this one was left, its playhead stopped at this one's end.
  forgetServerViewsForTest()
})

function words(id: string, startMs: number): EditorClip {
  return { id, kind: "text", name: id, text: id, fontId: "inter", startMs, durationMs: 1_000, trimStartMs: 0 }
}

async function mount() {
  // Top lane: a at 0s, b at 4s. Bottom lane: c at 0s, d at 8s.
  const store = createEditorStore(
    createInitialEditorState({
      aspect: "16:9",
      tracks: [
        { id: "top", muted: false, clips: [words("a", 0), words("b", 4_000)] },
        { id: "bottom", muted: false, clips: [words("c", 0), words("d", 8_000)] },
      ],
    }),
    "Test video"
  )
  const clock = new PlaybackClock()
  clock.setDuration(60_000)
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
          <StudioTimeline />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  // Ten pixels a second, so each second below is easy to place.
  await act(async () => store.dispatch({ type: "SET_ZOOM", pxPerSecond: 10 }))
  return { store, clock }
}

const xAt = (seconds: number) => GUTTER + seconds * 10
const yIn = (lane: number) => RULER_H + lane * ROW_H + ROW_H / 2

function pointer(target: Element, type: string, clientX: number, clientY: number, extra: PointerEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY, ...extra })
  Object.assign(event, { pointerId: 1, pointerType: "mouse" })
  target.dispatchEvent(event)
}

const lane = (index: number) => document.querySelectorAll("[data-track-lane]")[index]!
// The chips are drawn lane by lane, in time order: a, b, then c, d.
const chip = (id: "a" | "b" | "c" | "d") =>
  document.querySelectorAll<HTMLElement>("[data-clip]")["abcd".indexOf(id)]!

describe("a box drawn on the timeline", () => {
  it("picks every clip it touches, across lanes", async () => {
    const { store } = await mount()
    // From the empty top lane at 6s, down into the bottom lane and back to 0.5s:
    // b and c are touched; d at 8s is not.
    await act(async () => {
      pointer(lane(0), "pointerdown", xAt(6), yIn(0) - 10)
      pointer(lane(0), "pointermove", xAt(3), yIn(1))
      pointer(lane(0), "pointermove", xAt(0.5), yIn(1))
      pointer(lane(0), "pointerup", xAt(0.5), yIn(1))
    })
    expect([...store.getSnapshot().state.selectedClipIds].sort()).toEqual(["a", "b", "c"])
  })

  it("replaces the picks with a second box", async () => {
    const { store } = await mount()
    await act(async () => {
      pointer(lane(0), "pointerdown", xAt(6), yIn(0))
      pointer(lane(0), "pointermove", xAt(3), yIn(0))
      pointer(lane(0), "pointerup", xAt(3), yIn(0))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["b"])
    await act(async () => {
      pointer(lane(1), "pointerdown", xAt(12), yIn(1))
      pointer(lane(1), "pointermove", xAt(8.5), yIn(1))
      pointer(lane(1), "pointerup", xAt(8.5), yIn(1))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["d"])
  })

  it("starts from the blank space under the last lane, drawn bottom up", async () => {
    const { store } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["a"] }))
    // The timeline's content box, under the lanes: 40 pixels below the last one.
    const under = lane(0).closest("[data-timeline-drop]")!.firstElementChild!
    const below = RULER_H + 2 * ROW_H + 40
    await act(async () => {
      pointer(under, "pointerdown", xAt(9.5), below)
      pointer(under, "pointermove", xAt(7), below - 20)
      pointer(under, "pointermove", xAt(3.5), yIn(1))
      pointer(under, "pointerup", xAt(3.5), yIn(1))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["d"])
  })

  it("adds to what was picked when Shift is held", async () => {
    const { store } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIP", clipId: "d" }))
    await act(async () => {
      pointer(lane(0), "pointerdown", xAt(6), yIn(0), { shiftKey: true })
      pointer(lane(0), "pointermove", xAt(3), yIn(0))
      pointer(lane(0), "pointerup", xAt(3), yIn(0))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["d", "b"])
  })

  it("moves the playhead and drops the picks on a click", async () => {
    const { store, clock } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["a", "b"] }))
    await act(async () => {
      pointer(lane(1), "pointerdown", xAt(20), yIn(1))
      pointer(lane(1), "pointerup", xAt(20), yIn(1))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual([])
    expect(clock.getTime()).toBe(20_000)
  })

  it("moves the playhead on a click while the video plays, and plays on", async () => {
    const { clock } = await mount()
    await act(async () => clock.play())
    await act(async () => {
      pointer(lane(1), "pointerdown", xAt(30), yIn(1))
      pointer(lane(1), "pointerup", xAt(30), yIn(1))
    })
    expect(clock.getTime()).toBe(30_000)
    expect(clock.playing).toBe(true)
    await act(async () => clock.pause())
  })

  it("stops drawing the box when Escape is pressed", async () => {
    const { store } = await mount()
    await act(async () => {
      pointer(lane(0), "pointerdown", xAt(6), yIn(0))
      pointer(lane(0), "pointermove", xAt(3), yIn(0))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["b"])
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
      store.dispatch({ type: "SELECT_CLIP", clipId: null })
      pointer(lane(0), "pointermove", xAt(0.5), yIn(0))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual([])
  })

  it("moves every picked clip when one of them is dragged", async () => {
    const { store } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["b", "d"] }))
    // b dragged 20 pixels later: two seconds, with Alt held so nothing snaps.
    const b = chip("b")
    await act(async () => {
      pointer(b, "pointerdown", xAt(4.5), yIn(0))
      pointer(b, "pointermove", xAt(6.5), yIn(0), { altKey: true })
      pointer(b, "pointerup", xAt(6.5), yIn(0), { altKey: true })
    })
    const starts = Object.fromEntries(
      store.getSnapshot().state.tracks.flatMap((track) => track.clips.map((clip) => [clip.id, clip.startMs]))
    )
    expect(starts).toEqual({ a: 0, b: 6_000, c: 0, d: 10_000 })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["b", "d"])
  })

  it("snaps the group against a clip it would land on", async () => {
    const { store } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["a", "c"] }))
    // Four seconds later, a would land on b, so the group stops just before b (Tyler, 8 Dec 2026).
    const a = chip("a")
    await act(async () => {
      pointer(a, "pointerdown", xAt(0.5), yIn(0))
      pointer(a, "pointermove", xAt(4.5), yIn(0), { altKey: true })
    })
    expect(a.style.outline).not.toContain("dashed")
    toasts.said.length = 0
    await act(async () => pointer(a, "pointerup", xAt(4.5), yIn(0), { altKey: true }))
    const starts = Object.fromEntries(store.getSnapshot().state.tracks.flatMap((track) => track.clips.map((clip) => [clip.id, clip.startMs])))
    expect(starts).toMatchObject({ a: 3_000, b: 4_000, c: 3_000 })
    expect(toasts.said).toEqual([])
  })

  it("picks the pressed clip alone when it is clicked without dragging", async () => {
    const { store } = await mount()
    await act(async () => store.dispatch({ type: "SELECT_CLIPS", clipIds: ["a", "b"] }))
    const b = chip("b")
    await act(async () => {
      pointer(b, "pointerdown", xAt(4.5), yIn(0))
      pointer(b, "pointerup", xAt(4.5), yIn(0))
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["b"])
  })
})

describe("the playhead's line (Misc 6)", () => {
  const line = () => document.querySelector<HTMLElement>("[data-playhead-line]")

  it("drags the playhead from over the clips, and keeps what is picked", async () => {
    const { store, clock } = await mount()
    await act(async () => {
      clock.seek(20_000)
      store.dispatch({ type: "SELECT_CLIP", clipId: "a" })
    })
    // Taken hold of 3 pixels right of the line: it moves as far as the pointer does.
    await act(async () => {
      pointer(line()!, "pointerdown", xAt(20) + 3, yIn(1))
      pointer(line()!, "pointermove", xAt(30) + 3, yIn(1))
      pointer(line()!, "pointerup", xAt(30) + 3, yIn(1))
    })
    expect(clock.getTime()).toBe(30_000)
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["a"])
  })

  it("stays where it is when pressed without dragging", async () => {
    const { clock } = await mount()
    await act(async () => clock.seek(20_000))
    await act(async () => {
      pointer(line()!, "pointerdown", xAt(20) + 4, yIn(0))
      pointer(line()!, "pointerup", xAt(20) + 4, yIn(0))
    })
    expect(clock.getTime()).toBe(20_000)
  })

  it("lets the cut tool's presses through", async () => {
    const { store } = await mount()
    expect(line()).not.toBeNull()
    await act(async () => store.dispatch({ type: "SET_CUT_MODE", on: true }))
    expect(line()).toBeNull()
  })

  it("steps aside while scrolled behind the track names", async () => {
    const { clock } = await mount()
    await act(async () => clock.seek(5_000))
    const scroll = document.querySelector<HTMLElement>("[data-timeline-drop]")!
    await act(async () => {
      scroll.scrollLeft = 100
      scroll.dispatchEvent(new Event("scroll"))
    })
    expect(line()!.style.display).toBe("none")
    await act(async () => {
      scroll.scrollLeft = 0
      scroll.dispatchEvent(new Event("scroll"))
    })
    expect(line()!.style.display).toBe("block")
  })
})

describe("the mouse wheel over the timeline (Misc 6)", () => {
  const zoom = (store: Awaited<ReturnType<typeof mount>>["store"]) => store.getSnapshot().state.pxPerSecond
  async function wheel(extra: WheelEventInit) {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, clientX: xAt(20), clientY: yIn(0), ...extra })
    await act(async () => void lane(0).dispatchEvent(event))
    return event
  }

  it("zooms in and out, around the second under the pointer", async () => {
    const { store } = await mount()
    const event = await wheel({ deltaY: -60 })
    const zoomed = zoom(store)
    expect(zoomed).toBeCloseTo(10 * Math.exp(0.24), 5)
    expect(event.defaultPrevented).toBe(true)
    // 20 seconds is still 200 pixels past the track names.
    const scroll = document.querySelector<HTMLElement>("[data-timeline-drop]")!
    expect(scroll.scrollLeft).toBeCloseTo(20 * zoomed - 200, 0)
    await wheel({ deltaY: 60 })
    expect(zoom(store)).toBeCloseTo(10, 5)
  })

  it.each([
    ["sideways", { deltaX: 40, deltaY: 5 }],
    ["with Shift", { deltaY: 40, shiftKey: true }],
    ["with a button held", { deltaY: 40, buttons: 1 }],
    ["over the track names", { deltaY: 40, clientX: GUTTER - 10 }],
  ])("scrolls as before %s", async (_, extra) => {
    const { store } = await mount()
    const event = await wheel(extra)
    expect(zoom(store)).toBe(10)
    expect(event.defaultPrevented).toBe(false)
  })

  it("does not zoom on a wobble in a sideways swipe", async () => {
    const { store } = await mount()
    await wheel({ deltaX: 40, deltaY: 5 })
    await wheel({ deltaX: 2, deltaY: 6 })
    expect(zoom(store)).toBe(10)
  })

  it("still zooms on a pinch over the track names", async () => {
    const { store } = await mount()
    await wheel({ deltaY: -10, ctrlKey: true, clientX: GUTTER - 10 })
    expect(zoom(store)).toBeGreaterThan(10)
  })
})
