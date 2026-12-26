// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { EndScreenBackdropLayer } from "@/components/video-editor/end-screen-backdrop-layer"
import { EndScreenTool } from "@/components/video-editor/end-screen-tool"
import { ProjectSettingsContext, type ProjectSettingsValue } from "@/components/video-editor/project-settings-context"
import { showErrorToast } from "@/lib/toast/error-toast"
import type { AspectRatio } from "@/lib/video/timeline-schema"
import { PlaybackClock } from "@/lib/video/playback-clock"

/** Tools → End screen and the backdrop on the player (youtube/end-screen.md), with the server stood in. */

const server = vi.hoisted(() => ({ outroMs: 0, words: { video: "Watch next", subscribe: "Subscribe" }, save: vi.fn(async () => undefined) }))
vi.mock("@/lib/api/video/project-videos", () => ({ readIntroOutroLengths: async () => ({ introMs: 0, outroMs: server.outroMs }) }))
vi.mock("@/lib/api/video/end-screen", () => ({ loadEndScreenWords: async () => server.words, saveEndScreenWordsSetting: server.save }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})
let root: Root | null = null
beforeEach(() => {
  server.outroMs = 0
  server.save.mockClear()
  vi.mocked(showErrorToast).mockClear()
})
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
})

const clip = (id: string, extra: Partial<EditorClip> = {}): EditorClip => ({
  id, kind: "video", name: id, mediaId: "walk", startMs: 0, durationMs: 60_000, trimStartMs: 0, ...extra,
})
const walk: EditorTrack[] = [
  { id: "words", muted: false, clips: [clip("words", { kind: "text", text: "Hi", fontId: "inter" })] },
  { id: "walk", muted: false, clips: [clip("walk")] },
]
let videos = 0
async function mount({ aspect = "16:9", tracks = walk, on = false }: { aspect?: AspectRatio; tracks?: EditorTrack[]; on?: boolean } = {}) {
  const locked = vi.fn()
  const store = createEditorStore(
    createInitialEditorState({ aspect, tracks, ...(on ? { endScreenBackdrop: { video: "Watch next", subscribe: "" } } : {}) }),
    "Walk",
    locked
  )
  const clock = new PlaybackClock()
  clock.setDuration(60_000)
  const runtime = {
    store, dispatch: store.dispatch, clock, projectId: "project-1", videoId: `video-${(videos += 1)}`, saveNow: async () => undefined, setVideoName: () => undefined,
  }
  function Player() {
    const backdrop = store.getSnapshot().state.endScreenBackdrop
    return backdrop ? <EndScreenBackdropLayer backdrop={backdrop} textScale={0.5} /> : null
  }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <ProjectSettingsContext.Provider value={{ project: { intro_media_id: null, outro_media_id: null }, isShort: false } as ProjectSettingsValue}>
          <EditorContext.Provider value={runtime}>
            <EndScreenTool back={{ label: "Back to Tools", onClick: () => undefined }} />
            {on ? <Player /> : null}
          </EditorContext.Provider>
        </ProjectSettingsContext.Provider>
      </TooltipProvider>
    )
  )
  return { store, clock, locked, backdrop: () => store.getSnapshot().state.endScreenBackdrop }
}
const button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.trim() === name)
const press = (name: string) => act(async () => button(name)!.click())
const input = (id: string) => document.querySelector<HTMLInputElement>(`#${id}`)!
const type = (id: string, words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(id), words)
    input(id).dispatchEvent(new Event("input", { bubbles: true }))
  })

describe("Tools → End screen", () => {
  it("adds the backdrop with the words kept, shows it on the player, and takes it off", async () => {
    server.words = { video: "More walks", subscribe: "Join" }
    const { backdrop, clock, store } = await mount()
    // In the heading, not in the body under it.
    expect(button("Add the backdrop")!.closest("[data-side-panel-body]")).toBeNull()
    await press("Add the backdrop")
    expect(backdrop()).toEqual(server.words)
    expect(clock.getTime()).toBe(40_500)
    await press("Take it off")
    expect(backdrop()).toBeNull()
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(backdrop()).toEqual(server.words)
  })

  it("changes the words as one undo step, and keeps them for the next video", async () => {
    vi.useFakeTimers()
    try {
      const { backdrop, store } = await mount({ on: true })
      await act(async () => input("end-screen-video").focus())
      await type("end-screen-video", "Next")
      await type("end-screen-video", "Next walk")
      expect(backdrop()).toEqual({ video: "Next walk", subscribe: "" })
      await act(async () => input("end-screen-video").blur())
      expect(store.getSnapshot().state.past).toHaveLength(1)
      await act(async () => vi.advanceTimersByTime(1_000))
      expect(server.save.mock.calls).toEqual([[{ video: "Next walk", subscribe: "" }]])
      await act(async () => store.dispatch({ type: "UNDO" }))
      expect(backdrop()).toEqual({ video: "Watch next", subscribe: "" })
    } finally {
      vi.useRealTimers()
    }
    // The next video starts with them, whatever the server still says.
    act(() => root?.unmount())
    document.body.innerHTML = ""
    const next = await mount()
    await press("Add the backdrop")
    expect(next.backdrop()).toEqual({ video: "Next walk", subscribe: "" })
  })

  it("brings the player to the end screen when a box is clicked, and leaves it alone when it is there", async () => {
    const { clock } = await mount({ on: true })
    await act(async () => clock.seek(5_000))
    await act(async () => input("end-screen-video").focus())
    expect(clock.getTime()).toBe(40_500)
    await act(async () => clock.seek(50_000))
    await act(async () => input("end-screen-subscribe").focus())
    expect(clock.getTime()).toBe(50_000)
  })

  it("says why there is nothing to add: another shape, a long outro, an empty timeline and a locked window", async () => {
    await mount({ aspect: "9:16" })
    expect(document.body.textContent).toContain("End screens are for wide videos.")
    expect(button("Add the backdrop")).toBeUndefined()
    act(() => root?.unmount())
    server.outroMs = 25_000
    await mount()
    expect(document.body.textContent).toContain("Your outro covers the whole end screen, so a backdrop would never show.")
    expect(button("Add the backdrop")).toBeUndefined()
    act(() => root?.unmount())
    server.outroMs = 0
    const empty = await mount({ tracks: [{ id: "t", muted: false, clips: [] }] })
    await press("Add the backdrop")
    expect(showErrorToast).toHaveBeenCalledWith("Add a video to the timeline first.")
    expect(empty.backdrop()).toBeNull()
    act(() => root?.unmount())
    const shut = await mount()
    act(() => shut.store.setLock("read-only"))
    await press("Add the backdrop")
    expect(shut.locked).toHaveBeenCalled()
    expect(shut.backdrop()).toBeNull()
  })
})

describe("the backdrop on the player", () => {
  const layer = () => document.querySelector<HTMLElement>("[data-end-screen-backdrop]")
  const at = (clock: PlaybackClock, ms: number) => act(async () => clock.seek(ms))

  it("comes in over half a second, above the footage's track and under the words above it", async () => {
    const { clock } = await mount({ on: true })
    await at(clock, 39_900)
    expect(layer()).toBeNull()
    await at(clock, 40_250)
    expect(layer()!.style.opacity).toBe("0.5")
    await at(clock, 59_000)
    expect(layer()!.style.opacity).toBe("1")
    // Two tracks: the words are number 2 and the walk is number 1.
    expect(layer()!.style.zIndex).toBe("1")
    expect(layer()!.querySelectorAll("rect")).toHaveLength(2)
    // The empty box draws no words.
    expect(layer()!.textContent).toBe("Watch next")
  })

  it("starts later by the outro's length, and draws nothing under one of 20 seconds", async () => {
    server.outroMs = 5_000
    const { clock } = await mount({ on: true })
    await at(clock, 44_900)
    expect(layer()).toBeNull()
    await at(clock, 46_000)
    expect(layer()).not.toBeNull()
    act(() => root?.unmount())
    server.outroMs = 20_000
    const long = await mount({ on: true })
    await at(long.clock, 59_000)
    expect(layer()).toBeNull()
  })
})
