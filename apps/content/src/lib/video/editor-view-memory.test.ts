import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  editorViewStorageKey,
  forgetServerViewsForTest,
  noteServerView,
  readEditorView,
  updateEditorView,
} from "./editor-view-memory"

function fakeStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

const timeline = {
  pxPerSecond: 42,
  scrollLeft: 1200,
  scrollTop: 64,
  selectedClipIds: ["clip-1", "clip-2"],
  playheadMs: 8250,
}

/** The view without the time it was written. */
function placeOf(key: string) {
  const { at: _at, ...view } = readEditorView(key)
  return view
}

describe("editor view memory", () => {
  beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()))
  afterEach(() => {
    vi.unstubAllGlobals()
    forgetServerViewsForTest()
  })

  it("gives each person their own view of the same project", () => {
    updateEditorView(editorViewStorageKey("amy", "p1"), { timeline })
    expect(placeOf(editorViewStorageKey("amy", "p1"))).toEqual({ timeline })
    expect(readEditorView(editorViewStorageKey("ben", "p1"))).toEqual({})
    expect(readEditorView(editorViewStorageKey("amy", "p2"))).toEqual({})
  })

  it("keeps every clip of a group picked, in the order picked", () => {
    const key = editorViewStorageKey("amy", "p1")
    updateEditorView(key, { timeline })
    expect(readEditorView(key).timeline?.selectedClipIds).toEqual(["clip-1", "clip-2"])
  })

  it("reads a record from before groups were kept as nothing remembered", () => {
    const key = editorViewStorageKey("amy", "p1")
    const { selectedClipIds: _ids, ...rest } = timeline
    localStorage.setItem(key, JSON.stringify({ timeline: { ...rest, selectedClipId: "clip-1" } }))
    expect(readEditorView(key)).toEqual({})
  })

  it("reads a record saved with a left panel as the timeline alone", () => {
    const key = editorViewStorageKey("amy", "p1")
    localStorage.setItem(key, JSON.stringify({ timeline, panel: "music" }))
    expect(placeOf(key)).toEqual({ timeline })
  })

  it("treats anything that is not a view as nothing remembered", () => {
    const key = editorViewStorageKey("amy", "p1")
    localStorage.setItem(key, "not json")
    expect(readEditorView(key)).toEqual({})
    localStorage.setItem(key, JSON.stringify({ timeline: { ...timeline, pxPerSecond: -5 } }))
    expect(readEditorView(key)).toEqual({})
  })

  it("keeps working when storage is blocked, remembering for as long as the page is open", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
    })
    const key = editorViewStorageKey("amy", "p1")
    expect(() => updateEditorView(key, { timeline })).not.toThrow()
    expect(placeOf(key)).toEqual({ timeline })
  })

  it("keeps the Media panel's Show row beside the timeline's place, and drops a bad one alone", () => {
    const key = editorViewStorageKey("amy", "p1")
    updateEditorView(key, { timeline })
    updateEditorView(key, { media: { collection: "video" } })
    expect(placeOf(key)).toEqual({ timeline, media: { collection: "video" } })
    forgetServerViewsForTest()
    localStorage.setItem(key, JSON.stringify({ timeline, media: { collection: "" } }))
    expect(readEditorView(key)).toEqual({ timeline })
  })

  it("keeps the playback speed with the timeline, and drops a speed it could not use on its own (Polish/14 Part 18)", () => {
    const key = editorViewStorageKey("amy", "p1")
    updateEditorView(key, { timeline: { ...timeline, playbackRate: 1.5 } })
    expect(readEditorView(key).timeline?.playbackRate).toBe(1.5)
    forgetServerViewsForTest()
    localStorage.setItem(key, JSON.stringify({ timeline: { ...timeline, playbackRate: 40 } }))
    expect(readEditorView(key).timeline).toEqual(timeline)
  })

  it("opens on the server's copy when another computer wrote it later, and on this browser's when it is newer", () => {
    const key = editorViewStorageKey("amy", "p1")
    localStorage.setItem(key, JSON.stringify({ at: 100, timeline }))
    noteServerView(key, { at: 200, timeline: { ...timeline, pxPerSecond: 90 } })
    expect(readEditorView(key).timeline?.pxPerSecond).toBe(90)
    forgetServerViewsForTest()
    noteServerView(key, { at: 50, timeline: { ...timeline, pxPerSecond: 90 } })
    expect(readEditorView(key).timeline?.pxPerSecond).toBe(42)
  })

  it("never lets an older server copy handed over again replace a newer one", () => {
    const key = editorViewStorageKey("amy", "p1")
    noteServerView(key, { at: 200, timeline: { ...timeline, pxPerSecond: 90 } })
    noteServerView(key, { at: 100, timeline: { ...timeline, pxPerSecond: 10 } })
    expect(readEditorView(key).timeline?.pxPerSecond).toBe(90)
  })
})
