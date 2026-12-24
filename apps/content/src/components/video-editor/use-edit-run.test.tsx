// @vitest-environment jsdom

import { act, useEffect } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createEditorStore, createInitialEditorState, EditorContext } from "@/components/video-editor/editor-store"
import { useClipPatch } from "@/components/video-editor/use-edit-run"
import { PlaybackClock } from "@/lib/video/playback-clock"

/** What one Undo takes back in a text clip's right panel (editor-keys.md). */

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root | null = null
let edit: ReturnType<typeof useClipPatch>
function Probe() {
  const latest = useClipPatch("words")
  useEffect(() => {
    edit = latest
  })
  return null
}

function mount() {
  const state = createInitialEditorState({
    aspect: "9:16",
    tracks: [
      { id: "lane", muted: false, clips: [{ id: "words", kind: "text", name: "Text", text: "Turn on CC", startMs: 0, durationMs: 2_000, trimStartMs: 0 }] },
    ],
  })
  const store = createEditorStore(state, "Walk")
  root = createRoot(document.createElement("div"))
  act(() =>
    root!.render(
      <EditorContext.Provider
        value={{ store, dispatch: store.dispatch, clock: new PlaybackClock(), projectId: "p", videoId: "v", saveNow: async () => undefined, setVideoName: () => undefined }}
      >
        <Probe />
      </EditorContext.Provider>
    )
  )
  return { store, clip: () => store.getSnapshot().state.tracks[0].clips[0], steps: () => store.getSnapshot().state.past.length }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  act(() => root?.unmount())
  vi.useRealTimers()
})

describe("a text clip's Undo steps", () => {
  it("makes a switch a step of its own, so Undo leaves the edit before it", () => {
    const { store, clip } = mount()
    act(() => edit.patch({ fontSize: 90 }))
    act(() => edit.patch({ strokeColor: "#000000", strokeWidth: 4 }))
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip()).toMatchObject({ fontSize: 90 })
    expect(clip().strokeColor).toBeUndefined()
  })

  it("keeps a run of typing as one step, and a pause or another box starts the next", () => {
    const { store, clip, steps } = mount()
    for (const text of ["T", "Tu", "Tur"]) act(() => edit.patch({ text }, "text"))
    expect(steps()).toBe(1)
    vi.advanceTimersByTime(700)
    act(() => edit.patch({ text: "Turn" }, "text"))
    expect(steps()).toBe(2)
    act(() => edit.patch({ color: "#ff0000" }, "color"))
    expect(steps()).toBe(3)
    act(() => store.dispatch({ type: "UNDO" }))
    act(() => store.dispatch({ type: "UNDO" }))
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip().text).toBe("Turn on CC")
  })

  it("starts a new step for the first letter after an Undo or another edit", () => {
    const { store, clip, steps } = mount()
    act(() => edit.patch({ text: "A" }, "text"))
    act(() => store.dispatch({ type: "UNDO" }))
    act(() => edit.patch({ text: "B" }, "text"))
    expect(steps()).toBe(1)
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip().text).toBe("Turn on CC")
  })

  it("saves a drag once, at its first value", () => {
    const { store, clip, steps } = mount()
    act(() => edit.patchDrag({ fontSize: 80 }, true))
    act(() => edit.patchDrag({ fontSize: 100 }, false))
    expect(steps()).toBe(1)
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip().fontSize).toBeUndefined()
  })
})
