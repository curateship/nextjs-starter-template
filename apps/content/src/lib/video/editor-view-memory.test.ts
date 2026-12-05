import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  editorViewStorageKey,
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
  selectedClipId: "clip-1",
  playheadMs: 8250,
}

describe("editor view memory", () => {
  beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()))
  afterEach(() => vi.unstubAllGlobals())

  it("gives each person their own view of the same project", () => {
    updateEditorView(editorViewStorageKey("amy", "p1"), { timeline })
    expect(readEditorView(editorViewStorageKey("amy", "p1"))).toEqual({
      timeline,
    })
    expect(readEditorView(editorViewStorageKey("ben", "p1"))).toEqual({})
    expect(readEditorView(editorViewStorageKey("amy", "p2"))).toEqual({})
  })

  it("reads a record saved with a left panel as the timeline alone", () => {
    // Records from before a project always opened on its Videos tab.
    const key = editorViewStorageKey("amy", "p1")
    localStorage.setItem(key, JSON.stringify({ timeline, panel: "music" }))
    expect(readEditorView(key)).toEqual({ timeline })
  })

  it("treats anything that is not a view as nothing remembered", () => {
    const key = editorViewStorageKey("amy", "p1")
    localStorage.setItem(key, "not json")
    expect(readEditorView(key)).toEqual({})
    localStorage.setItem(
      key,
      JSON.stringify({ timeline: { ...timeline, pxPerSecond: -5 } })
    )
    expect(readEditorView(key)).toEqual({})
  })

  it("keeps working when storage is blocked", () => {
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
    expect(readEditorView(key)).toEqual({})
  })

  it("keeps the Media panel's Show row beside the timeline's place, and drops a bad one alone", () => {
    const key = editorViewStorageKey("amy", "p1")
    updateEditorView(key, { timeline })
    updateEditorView(key, { media: { collection: "video" } })
    expect(readEditorView(key)).toEqual({ timeline, media: { collection: "video" } })
    localStorage.setItem(key, JSON.stringify({ timeline, media: { collection: "" } }))
    expect(readEditorView(key)).toEqual({ timeline })
  })
})
