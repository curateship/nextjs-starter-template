// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { ClipPreviewTool } from "@/components/video-editor/clip-preview-tool"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import { previewOf } from "@/lib/video/clip-preview"
import { DEFAULT_CLIP_PREVIEW_RECIPE } from "@/lib/video/clip-preview-recipe"
import { PlaybackClock } from "@/lib/video/playback-clock"

/**
 * The Clip preview tool on its real parts (`workspace/docs/clip-preview.md`),
 * with the server's recipe and the music's beats stood in.
 */

vi.mock("@/lib/api/video/clip-preview", () => ({
  loadClipPreviewRecipe: async () => ({ ...DEFAULT_CLIP_PREVIEW_RECIPE, text: false }),
  saveClipPreviewRecipeSetting: async () => undefined,
}))
// The Timestamps' follower reads the description's editor, which isn't drawn here.
vi.mock("@/components/video-editor/use-preview-timestamps", () => ({ usePreviewTimestamps: () => undefined }))
vi.mock("@/components/video-editor/sound-tool-store", () => ({ useMusicBeats: () => new Map() }))
vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => <a className={className}>{children}</a>,
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  vi.unstubAllGlobals()
})

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

async function mount() {
  const walk = {
    id: "walk",
    kind: "video",
    name: "Walk.mp4",
    url: "https://files.example/walk.mp4",
    mediaId: "media-walk",
    startMs: 0,
    durationMs: 60_000,
    trimStartMs: 0,
    sourceDurationMs: 60_000,
  } as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [walk] }] }), "Walk")
  const clock = new PlaybackClock()
  clock.setDuration(300_000)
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
          <ClipPreviewTool back={{ label: "Back to Tools", onClick: () => undefined }} />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  await settle()
  return { store, clock }
}

const button = (words: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === words
  ) as HTMLButtonElement
const click = (target: HTMLElement) => act(async () => target.click())
const pieces = (store: Awaited<ReturnType<typeof mount>>["store"]) => previewOf(store.getSnapshot().state.tracks).pieces

describe("the Clip preview tool", () => {
  it("adds the seconds at the playhead to the front, and the playhead stays on the same moment", async () => {
    const { store, clock } = await mount()
    expect(document.body.textContent).toContain("Move the playhead to a moment and click Add clip or press P.")
    await act(async () => clock.seek(10_000))
    await click(button("Add clip"))
    expect(pieces(store).map((part) => [part.clip.startMs, part.clip.durationMs, part.clip.trimStartMs])).toEqual([[0, 3_000, 10_000]])
    expect(clock.getTime()).toBe(13_000)
    expect(document.body.textContent).toContain("1 clip0:00–0:03")
  })

  it("replaces the picked row's footage after the playhead moved by the ruler, which lets go of the editor's pick", async () => {
    const { store, clock } = await mount()
    await act(async () => clock.seek(10_000))
    await click(button("Add clip"))
    await act(async () => clock.seek(23_000))
    await click(button("Add clip"))
    const second = pieces(store)[1].clip.id

    const rows = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="The preview\'s clips"] li button[aria-pressed]')]
    await click(rows[1])
    expect(rows[1].getAttribute("aria-pressed")).toBe("true")
    // A click on the ruler: the editor lets go of the clip and the playhead moves.
    await act(async () => {
      store.dispatch({ type: "SELECT_CLIP", clipId: null })
      clock.seek(46_000)
    })
    await click(button("Replace the picked clip"))
    const now = pieces(store)
    expect(now[1].clip.id).not.toBe(second)
    expect(now[1].clip).toMatchObject({ startMs: 3_000, durationMs: 3_000, trimStartMs: 40_000 })
  })

  it("changes nothing when Replace has no row picked", async () => {
    const { store, clock } = await mount()
    await act(async () => clock.seek(10_000))
    await click(button("Add clip"))
    const before = store.getSnapshot().state.tracks
    await act(async () => clock.seek(30_000))
    await click(button("Replace the picked clip"))
    expect(store.getSnapshot().state.tracks).toBe(before)
  })

  it("plays the preview from 0:00 and stops at its end", async () => {
    const { clock } = await mount()
    await act(async () => clock.seek(10_000))
    await click(button("Add clip"))
    // No frames run, so the time after Play doesn't depend on how fast the test goes.
    vi.stubGlobal("requestAnimationFrame", () => 1)
    vi.stubGlobal("cancelAnimationFrame", () => undefined)
    await click(button("Play"))
    expect(clock.getTime()).toBe(0)
    expect(clock.playing).toBe(true)
    expect(button("Stop")).toBeTruthy()
    // The clock reaches the end of the preview.
    await act(async () => clock.seek(3_040))
    expect(clock.playing).toBe(false)
    expect(clock.getTime()).toBe(3_000)
    expect(button("Play")).toBeTruthy()
  })
})
