// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { MusicPanel } from "@/components/video-editor/studio-music-panel"
import { showErrorToast } from "@/lib/toast/error-toast"
import { PlaybackClock } from "@/lib/video/playback-clock"
import { SoundsActionsSlotContext } from "@/lib/video/sounds-tabs"

/** The Music tab (background-music.md): Music one after another and Swap a song, on their real parts. */

const MIN = 60_000
const shelf = vi.hoisted(() => ({ files: [] as string[], lengths: {} as Record<string, number> }))
vi.mock("@/lib/api/video/music", () => ({
  loadMusicShelf: async () => shelf.files.map((id) => ({ id, original_name: `${id}.mp3`, url: `https://x/${id}.mp3` })),
  getMusicErrorMessage: () => "It failed.",
}))
vi.mock("@/lib/api/media/media", () => ({ getMediaErrorMessage: () => "It failed." }))
vi.mock("@/lib/api/video/ads", () => ({ loadLoudness: async () => ({}) }))
vi.mock("@/components/video-editor/sound-tool-store", () => ({ forgetBeats: () => undefined, useBeatStatuses: () => new Map() }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))
vi.mock("@/lib/video/timeline-utils", async (original) => ({
  ...(await original<typeof import("@/lib/video/timeline-utils")>()),
  loadMediaDurationMs: async (url: string) => {
    const lengthMs = shelf.lengths[url.split("/").at(-1)!.replace(".mp3", "")]
    if (!lengthMs) throw new Error("unreadable")
    return lengthMs
  },
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  Element.prototype.scrollIntoView = () => undefined
  HTMLMediaElement.prototype.pause = () => undefined
})
beforeEach(() => {
  shelf.files = ["one", "two", "three"]
  shelf.lengths = { one: 5 * MIN, two: 5 * MIN, three: 5 * MIN }
  vi.mocked(showErrorToast).mockClear()
})

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
  localStorage.clear()
})

const walk: EditorTrack = {
  id: "walk",
  muted: false,
  clips: [{ id: "footage", kind: "video", name: "Walk", mediaId: "walk", startMs: 0, durationMs: 12 * MIN, trimStartMs: 0 }],
}
const song = (id: string, startMs = 0): EditorClip => ({
  id: `clip-${id}-${startMs}`, kind: "audio", name: `${id}.mp3`, mediaId: id, startMs, durationMs: 4 * MIN, trimStartMs: 0, sourceDurationMs: 4 * MIN, volume: 0.25,
})
const oldMusic: EditorTrack = { id: "old", muted: false, duck: true, clips: [song("one"), song("one", 4 * MIN), song("one", 8 * MIN)] }

async function mount(tracks: EditorTrack[]) {
  const locked = vi.fn()
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks }), "Walk", locked)
  const slot = document.createElement("div")
  const host = document.createElement("div")
  document.body.append(slot, host)
  root = createRoot(host)
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock: new PlaybackClock(),
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <SoundsActionsSlotContext.Provider value={slot}>
            <MusicPanel />
          </SoundsActionsSlotContext.Provider>
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  const names = () =>
    store.getSnapshot().state.tracks.flatMap((track) => track.clips).filter((clip) => clip.kind === "audio")
      .sort((a, b) => a.startMs - b.startMs).map((clip) => clip.name)
  return { store, names, locked }
}
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find((one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === name)!
const press = (name: string) => act(async () => button(name).click())
const box = (id: string) => document.querySelector<HTMLElement>(`[role=checkbox][aria-label^="Tick ${id}"], [role=checkbox][aria-label^="${id}.mp3"]`)!
const tick = (id: string) => act(async () => box(id).click())

describe("Music one after another", () => {
  it("plays the songs in the order they were ticked, then lets go of the ticks", async () => {
    const { names, store } = await mount([walk])
    await press("Select songs")
    await tick("three")
    await tick("one")
    await tick("two")
    expect([box("three"), box("one"), box("two")].map((one) => one.getAttribute("aria-label"))).toEqual([
      "three.mp3, plays 1", "one.mp3, plays 2", "two.mp3, plays 3",
    ])
    // Unticking one closes up the numbers.
    await tick("one")
    expect(box("two").getAttribute("aria-label")).toBe("two.mp3, plays 2")
    await press("Play one after another")
    expect(names()).toEqual(["three.mp3", "two.mp3", "three.mp3"])
    expect(store.getSnapshot().state.tracks.filter((track) => track.duck)).toHaveLength(2)
    expect(button("Select songs")).toBeTruthy()
    expect(document.querySelectorAll("[role=checkbox]")).toHaveLength(0)
  })

  it("asks for two songs, and says so when only one is ticked", async () => {
    const { names } = await mount([walk])
    await press("Select songs")
    await tick("one")
    await press("Play one after another")
    expect(showErrorToast).toHaveBeenCalledWith("Tick two or more songs.")
    expect(names()).toEqual([])
  })

  it("names a song that can't be read, and adds nothing", async () => {
    delete shelf.lengths.two
    const { names } = await mount([walk])
    await press("Select songs")
    await tick("one")
    await tick("two")
    await press("Play one after another")
    expect(showErrorToast).toHaveBeenCalledWith("two.mp3 could not be read, so nothing was added.")
    expect(names()).toEqual([])
  })

  it("asks when the video has music: Cancel changes nothing, Keep both adds, Replace takes the old out", async () => {
    const { names, store } = await mount([walk, oldMusic])
    await press("Select songs")
    await tick("two")
    await tick("three")
    await press("Play one after another")
    expect(document.querySelector("[role=dialog]")!.textContent).toContain("This video already has music")
    await press("Cancel")
    expect(names()).toEqual(["one.mp3", "one.mp3", "one.mp3"])
    // The ticks are still there after Cancel.
    await press("Play one after another")
    await press("Keep both")
    expect(names().filter((name) => name === "one.mp3")).toHaveLength(3)
    expect(names().filter((name) => name !== "one.mp3")).toEqual(["two.mp3", "three.mp3", "two.mp3"])

    await act(async () => store.dispatch({ type: "UNDO" }))
    await press("Select songs")
    await tick("two")
    await tick("three")
    await press("Play one after another")
    await press("Replace the music")
    expect(names()).toEqual(["two.mp3", "three.mp3", "two.mp3"])
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(store.getSnapshot().state.tracks).toEqual([walk, oldMusic])
  })

  it("refuses in a locked video", async () => {
    const { names, store, locked } = await mount([walk])
    act(() => store.setLock("read-only"))
    await press("Select songs")
    await tick("one")
    await tick("two")
    await press("Play one after another")
    expect(locked).toHaveBeenCalled()
    expect(names()).toEqual([])
  })
})

describe("Swap a song", () => {
  const open = async (name: string) =>
    act(async () => {
      button(name).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    })

  it("lists the video's songs, and changes one everywhere in one Undo step", async () => {
    const { names, store } = await mount([walk, oldMusic])
    expect(document.body.textContent).toContain("In this video")
    expect(document.body.textContent).toContain("Plays for 12:00")
    await open("Swap one.mp3")
    const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")]
    expect(items.map((item) => item.textContent)).toEqual(["two.mp3", "three.mp3"])
    await act(async () => items[0].click())
    expect(names()).toEqual(["two.mp3", "two.mp3", "two.mp3"])
    expect(button("Swap two.mp3")).toBeTruthy()
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(store.getSnapshot().state.tracks).toEqual([walk, oldMusic])
  })

  it("shows nothing with no song in the video, and asks for another when there is only the one", async () => {
    await mount([walk])
    expect(document.body.textContent).not.toContain("In this video")
    act(() => root?.unmount())
    document.body.innerHTML = ""
    shelf.files = ["one"]
    await mount([walk, oldMusic])
    await press("Swap one.mp3")
    expect(showErrorToast).toHaveBeenCalledWith("Upload another song first.")
  })
})
