// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext } from "@/components/video-editor/editor-store"
import { SubtitlesUiContext, useSubtitlesUiValue } from "@/components/video-editor/subtitles-ui"
import { SubtitleLane } from "@/components/video-editor/timeline-subtitle-lane"
import { PlaybackClock } from "@/lib/video/playback-clock"
import { createEmptyTimeline, type ProjectTimeline } from "@/lib/video/timeline-schema"
import type { Subtitle } from "@/lib/video/subtitles"

/**
 * The subtitle lane's words (`workspace/docs/subtitles.md`, "The subtitle
 * lane"): a short line's words run on past its block, and pressing the words
 * drags the line, as a press on the block does.
 */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.HTMLElement.prototype.setPointerCapture ??= () => undefined
  window.HTMLElement.prototype.releasePointerCapture ??= () => undefined
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
})

const PPS = 50
const noop = () => undefined

function Ui({ children }: { children: React.ReactNode }) {
  const value = useSubtitlesUiValue(false, noop)
  return <SubtitlesUiContext.Provider value={value}>{children}</SubtitlesUiContext.Provider>
}

async function mount(subtitles: Subtitle[], tracks?: ProjectTimeline["tracks"]) {
  const empty = createEmptyTimeline()
  const store = createEditorStore(createInitialEditorState({ ...empty, tracks: tracks ?? empty.tracks, subtitles }), "Test video")
  const clock = new PlaybackClock()
  clock.setDuration(60_000)
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock,
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: noop,
  }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <Ui>
            <SubtitleLane
              pps={PPS}
              range={{ startMs: 0, endMs: 60_000 }}
              gutterPx={0}
              readOnly={false}
              guide={{ show: noop, hide: noop }}
              seek={{ down: noop, move: noop, up: noop, cancel: noop }}
            />
          </Ui>
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  return store
}

const words = (id: string) => document.querySelector(`[data-subtitle-words="${id}"]`) as HTMLElement | null

function press(target: HTMLElement, type: string, clientX: number) {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX }))
}

describe("the subtitle lane's words", () => {
  it("shows a short line's words past its block, up to the next line", async () => {
    await mount([
      { id: "a", startMs: 10_000, endMs: 10_500, text: "What is this?" },
      { id: "b", startMs: 14_000, endMs: 16_000, text: "Next" },
    ])
    // A half-second block is 25 pixels; the words get the 4 seconds to the next line, less a gap.
    expect(words("a")?.textContent).toBe("What is this?")
    expect(words("a")?.style.left).toBe("500px")
    expect(words("a")?.style.maxWidth).toBe("192px")
    // The last line runs to 320 pixels at most.
    expect(words("b")?.style.maxWidth).toBe("320px")
  })

  it("drags the line when its words are pressed, as one Undo step", async () => {
    const store = await mount([{ id: "a", startMs: 10_000, endMs: 10_500, text: "What is this?" }])
    const label = words("a")!
    await act(async () => {
      press(label, "pointerdown", 600)
      press(label, "pointermove", 700)
      press(label, "pointerup", 700)
    })
    // 100 pixels at 50 a second is 2 seconds later, the length kept.
    expect(store.getSnapshot().state.subtitles).toMatchObject([{ id: "a", startMs: 12_000, endMs: 12_500 }])
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(store.getSnapshot().state.subtitles).toMatchObject([{ id: "a", startMs: 10_000, endMs: 10_500 }])
  })
})

describe("a subtitle block and the clip picked before it", () => {
  const clip = { id: "clip-1", kind: "video" as const, name: "Walk.mp4", mediaId: "m", startMs: 0, durationMs: 30_000, trimStartMs: 0 }
  const lane = [{ id: "lane", muted: false, clips: [clip] }]
  const block = () => document.querySelector('[data-subtitle-block="a"]') as HTMLElement

  it("lets go of the clip on a click, so Delete has no clip to delete", async () => {
    const store = await mount([{ id: "a", startMs: 1_000, endMs: 3_000, text: "Hi" }], lane)
    await act(async () => store.dispatch({ type: "SELECT_CLIP", clipId: "clip-1" }))
    await act(async () => {
      press(block(), "pointerdown", 60)
      press(block(), "pointerup", 60)
    })
    expect(store.getSnapshot().state.selectedClipIds).toEqual([])
    expect(store.getSnapshot().state.selectedClipId).toBeNull()
  })

  it("goes back on Escape mid-drag, saves nothing and keeps the clip picked", async () => {
    const store = await mount([{ id: "a", startMs: 1_000, endMs: 3_000, text: "Hi" }], lane)
    await act(async () => store.dispatch({ type: "SELECT_CLIP", clipId: "clip-1" }))
    const reachedEditor: string[] = []
    const editor = (event: KeyboardEvent) => reachedEditor.push(event.key)
    window.addEventListener("keydown", editor)
    await act(async () => {
      press(block(), "pointerdown", 60)
      press(block(), "pointermove", 260)
    })
    await act(async () => block().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    await act(async () => press(block(), "pointerup", 260))
    expect(store.getSnapshot().state.subtitles).toMatchObject([{ startMs: 1_000, endMs: 3_000 }])
    expect(store.getSnapshot().state.past).toHaveLength(0)
    expect(store.getSnapshot().state.selectedClipIds).toEqual(["clip-1"])
    expect(reachedEditor).toEqual([])
    // The drag is over, so the next Escape is the editor's again.
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    expect(reachedEditor).toEqual(["Escape"])
    window.removeEventListener("keydown", editor)
  })
})
