// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext } from "@/components/video-editor/editor-store"
import { SubtitlesPanel } from "@/components/video-editor/studio-subtitles-panel"
import { SubtitleOverlay, SubtitlesOnPlayerButton } from "@/components/video-editor/subtitle-overlay"
import { SubtitlesUiContext, useSubtitlesUiValue } from "@/components/video-editor/subtitles-ui"
import { PlaybackClock } from "@/lib/video/playback-clock"
import { createEmptyTimeline, type ProjectTimeline } from "@/lib/video/timeline-schema"
import { newTurnOnCcClip } from "@/lib/video/turn-on-cc"
import type { Subtitle } from "@/lib/video/subtitles"

/**
 * The Subtitles panel and the CC button on the real components
 * (`workspace/docs/subtitles.md`, Parts 2, 3, 6 and 10), with the server's
 * answers stood in: the browser check cannot sign in while local Content
 * runs on the live database.
 */

vi.mock("@/lib/api/video/subtitles", () => ({
  loadSubtitleCheck: async () => ({ charsPerLine: 42, linesPerSubtitle: 2, charsPerSecond: 20, secondsAfterOpening: 2 }),
  loadSubtitleExport: async () => ({
    name: "Test video",
    language: null,
    description: "",
    exportId: null,
    window: { startMs: 0, endMs: null, introMs: 0 },
    clipsMoved: false,
  }),
}))
vi.mock("@/components/video-editor/project-guest", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/video-editor/project-guest")>()),
  useEditorPersonKey: () => "person-1",
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.HTMLElement.prototype.scrollIntoView ??= () => undefined
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  localStorage.clear()
})

function Ui({ children }: { children: React.ReactNode }) {
  const value = useSubtitlesUiValue(true, () => undefined)
  return <SubtitlesUiContext.Provider value={value}>{children}</SubtitlesUiContext.Provider>
}

async function mount(subtitles: Subtitle[] = [], videoId = "video-1", tracks?: ProjectTimeline["tracks"]) {
  const timeline = { ...createEmptyTimeline(), ...(tracks ? { tracks, aspect: "16:9" as const } : {}), ...(subtitles.length ? { subtitles } : {}) }
  const store = createEditorStore(createInitialEditorState(timeline), "Test video")
  const clock = new PlaybackClock()
  clock.setDuration(300_000)
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock,
    projectId: "project-1",
    videoId,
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
          <Ui>
            <SubtitlesPanel back={{ label: "Back to Tools", onClick: () => undefined }} />
            <div data-testid="picture">
              <SubtitleOverlay />
            </div>
            <SubtitlesOnPlayerButton style={{}} />
          </Ui>
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
  return { store, clock }
}

const byLabel = (label: string) => document.querySelector(`[aria-label="${label}"]`) as HTMLElement | null
const buttonNamed = (words: string) =>
  // By its words, or by its name for the icons in the heading.
  [...document.querySelectorAll("button, [role='tab']")].find(
    (button) => button.textContent?.replace(/\s+/g, " ").trim() === words || button.getAttribute("aria-label") === words
  ) as HTMLButtonElement
const rows = () => [...document.querySelectorAll('[aria-label="Subtitle lines"] > li')]

function type(box: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!
  setter.call(box, text)
  box.dispatchEvent(new Event("input", { bubbles: true }))
}

describe("the Subtitles panel", () => {
  it("goes into the line straight after on Enter, and adds a line only in a real gap", async () => {
    const { store } = await mount([
      { id: "a", startMs: 0, endMs: 2_000, text: "One" },
      { id: "b", startMs: 2_050, endMs: 4_000, text: "Two" },
      { id: "c", startMs: 9_000, endMs: 10_000, text: "Three" },
    ])
    const enter = (label: string) =>
      act(async () => {
        const box = byLabel(label)!
        box.focus()
        box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
      })
    await enter("Words of the subtitle at 0:00.0")
    expect(store.getSnapshot().state.subtitles).toHaveLength(3)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Words of the subtitle at 0:02.1")
    await enter("Words of the subtitle at 0:02.1")
    expect(store.getSnapshot().state.subtitles.map((line) => line.startMs)).toEqual([0, 2_050, 4_000, 9_000])
  })

  it("deletes only the lines the filter shows", async () => {
    const { store } = await mount([
      { id: "a", startMs: 0, endMs: 2_000, text: "Fine" },
      { id: "b", startMs: 3_000, endMs: 5_000, text: "" },
    ])
    await act(async () => buttonNamed("Select lines").click())
    await act(async () => buttonNamed("Select all").click())
    expect(document.body.textContent).toContain("Delete 2 lines")
    await act(async () => buttonNamed("Needs fixing 1").click())
    await act(async () => buttonNamed("Delete 1 line").click())
    expect(store.getSnapshot().state.subtitles.map((line) => line.id)).toEqual(["a"])
  })

  it("says what subtitles are when there are none, and adds a 2 second line at the playhead with the cursor in it", async () => {
    const { store, clock } = await mount()
    expect(document.body.textContent).toContain("No subtitles yet")
    await act(async () => clock.seek(1_000))
    await act(async () => buttonNamed("Add line").click())
    expect(store.getSnapshot().state.subtitles).toMatchObject([{ startMs: 1_000, endMs: 3_000, text: "" }])
    expect((byLabel("Starts") as HTMLInputElement).value).toBe("0:01.0")
    expect((byLabel("Ends") as HTMLInputElement).value).toBe("0:03.0")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Words of the subtitle at 0:01.0")
  })

  it("keeps a run of typing as one Undo step, and Enter types the next line where this one ends", async () => {
    const { store } = await mount([{ id: "a", startMs: 0, endMs: 2_000, text: "" }])
    const box = byLabel("Words of the subtitle at 0:00.0") as HTMLTextAreaElement
    await act(async () => box.focus())
    await act(async () => type(box, "H"))
    await act(async () => type(box, "Hi there"))
    await act(async () => box.blur())
    expect(store.getSnapshot().state.subtitles[0].text).toBe("Hi there")

    await act(async () => box.focus())
    await act(async () => box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    expect(store.getSnapshot().state.subtitles.map((line) => [line.startMs, line.endMs])).toEqual([
      [0, 2_000],
      [2_000, 4_000],
    ])
    expect(rows()).toHaveLength(2)

    // Undo takes back the new line, then the whole run of typing at once.
    await act(async () => store.dispatch({ type: "UNDO" }))
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(store.getSnapshot().state.subtitles).toEqual([{ id: "a", startMs: 0, endMs: 2_000, text: "" }])
  })

  it("marks the line too fast to read and shows only those lines on a press", async () => {
    await mount([
      { id: "a", startMs: 0, endMs: 1_000, text: "x".repeat(60) },
      { id: "b", startMs: 2_000, endMs: 5_000, text: "Fine" },
    ])
    const filter = buttonNamed("Needs fixing 1")
    expect(filter).toBeTruthy()
    expect(document.body.textContent).toContain("Too fast to read: 60 characters in 1 second")
    await act(async () => filter.click())
    expect(rows()).toHaveLength(1)
    expect(filter.getAttribute("aria-pressed")).toBe("true")
    await act(async () => buttonNamed("All 2").click())
    expect(rows()).toHaveLength(2)
  })

  it("moves the subtitles that start too soon after the opening, and the Subscribe button, each as one Undo (Features/18 Part 2)", async () => {
    const at = { trimStartMs: 0 }
    const { store } = await mount(
      [
        { id: "a", startMs: 7_500, endMs: 9_500, text: "Union Square" },
        { id: "b", startMs: 9_500, endMs: 11_000, text: "The market" },
        { id: "c", startMs: 30_000, endMs: 31_000, text: "Broadway" },
      ],
      "video-1",
      [
        { id: "button", muted: false, clips: [{ id: "subscribe", kind: "shape", shape: "subscribe", name: "Subscribe button", startMs: 1_500, durationMs: 4_500, ...at }] },
        { id: "words", muted: false, clips: [{ ...newTurnOnCcClip("cc"), startMs: 1_500 }] },
        { id: "footage", muted: false, clips: [{ id: "walk", kind: "video", name: "walk.mp4", mediaId: "m", startMs: 0, durationMs: 60_000, ...at }] },
      ]
    )
    const starts = () => store.getSnapshot().state.subtitles.map((line) => line.startMs)
    const moveIt = (from: Element | undefined) =>
      [...(from ?? document).querySelectorAll("button")].find((button) => button.textContent === "Move it")!
    expect(document.body.textContent).toContain("The Subscribe button comes in at the same time as the Turn on CC text. It should wait 2 seconds.")
    expect(rows()[0].textContent).toContain("Too soon after the opening.")
    expect(rows()[1].textContent).not.toContain("Too soon")
    await act(async () => moveIt(rows()[0]).click())
    expect(starts()).toEqual([8_500, 10_500, 30_000])
    expect(buttonNamed("Needs fixing 1")).toBeUndefined()

    // The button moves to 0:03.5 and is gone at 0:08, so the subtitles wait until 0:10.
    await act(async () => moveIt(undefined).click())
    expect(document.body.textContent).not.toContain("The Subscribe button comes in")
    expect(rows()[0].textContent).toContain("Too soon after the opening.")
    await act(async () => moveIt(rows()[0]).click())
    expect(starts()).toEqual([10_000, 12_000, 30_000])

    for (const expected of [[8_500, 10_500, 30_000], [8_500, 10_500, 30_000], [7_500, 9_500, 30_000]]) {
      await act(async () => store.dispatch({ type: "UNDO" }))
      expect(starts()).toEqual(expected)
    }
  })

  it("deletes the ticked lines at once", async () => {
    const { store } = await mount([
      { id: "a", startMs: 0, endMs: 1_000, text: "One" },
      { id: "b", startMs: 2_000, endMs: 3_000, text: "Two" },
      { id: "c", startMs: 4_000, endMs: 5_000, text: "Three" },
    ])
    expect(byLabel("Tick the subtitle at 0:00.0")).toBeNull()
    await act(async () => buttonNamed("Select lines").click())
    await act(async () => byLabel("Tick the subtitle at 0:00.0")!.click())
    await act(async () => byLabel("Tick the subtitle at 0:04.0")!.click())
    await act(async () => buttonNamed("Delete 2 lines").click())
    expect(store.getSnapshot().state.subtitles.map((line) => line.text)).toEqual(["Two"])
  })

  it("ticks every line with Select all, clears them with Clear all, and one Undo brings a delete back", async () => {
    const { store } = await mount([
      { id: "a", startMs: 0, endMs: 1_000, text: "One" },
      { id: "b", startMs: 2_000, endMs: 3_000, text: "Two" },
    ])
    expect(buttonNamed("Select all")).toBeFalsy()
    await act(async () => buttonNamed("Select lines").click())
    await act(async () => buttonNamed("Select all").click())
    expect(buttonNamed("Delete 2 lines")).toBeTruthy()
    await act(async () => buttonNamed("Clear all").click())
    expect(buttonNamed("Delete 2 lines")).toBeFalsy()
    await act(async () => buttonNamed("Select all").click())
    await act(async () => buttonNamed("Delete 2 lines").click())
    expect(store.getSnapshot().state.subtitles).toEqual([])
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(store.getSnapshot().state.subtitles.map((line) => line.text)).toEqual(["One", "Two"])
  })
})

describe("following playback", () => {
  // Polish/10 Part 1: the line being said stays in view while the video plays.
  it("keeps the playing line in view, except while one is typed in or just after a scroll by hand", async () => {
    const scrolled: string[] = []
    const spy = vi.spyOn(window.HTMLElement.prototype, "scrollIntoView").mockImplementation(function (this: HTMLElement) {
      scrolled.push(this.querySelector("textarea")?.value ?? this.tagName)
    })
    const { clock } = await mount([
      { id: "a", startMs: 0, endMs: 1_000, text: "One" },
      { id: "b", startMs: 2_000, endMs: 3_000, text: "Two" },
      { id: "c", startMs: 4_000, endMs: 5_000, text: "Three" },
      { id: "d", startMs: 6_000, endMs: 7_000, text: "Four" },
    ])
    let playing = false
    Object.defineProperty(clock, "playing", { get: () => playing, configurable: true })

    // Paused: a seek does not move the list.
    await act(async () => clock.seek(2_500))
    expect(scrolled).toEqual([])

    playing = true
    await act(async () => clock.seek(4_500))
    expect(scrolled).toEqual(["Three"])

    // A line with the cursor keeps the list where it is.
    const box = [...document.querySelectorAll("textarea")].find((area) => area.value === "One")!
    await act(async () => box.focus())
    await act(async () => clock.seek(6_500))
    expect(scrolled).toEqual(["Three"])
    await act(async () => box.blur())

    // Scrolled by hand: left alone for a few seconds.
    const list = document.querySelector("ul")!
    await act(async () => list.dispatchEvent(new WheelEvent("wheel", { bubbles: true })))
    await act(async () => clock.seek(500))
    expect(scrolled).toEqual(["Three"])
    spy.mockRestore()
  })
})

describe("the CC button on the player", () => {
  it("shows the line under the playhead over the picture, and is remembered for the person", async () => {
    const { clock } = await mount([{ id: "a", startMs: 1_000, endMs: 3_000, text: "Hello there" }])
    const overlay = () => document.querySelector("[data-subtitle-overlay]")
    await act(async () => clock.seek(1_500))
    expect(overlay()).toBeNull()

    await act(async () => byLabel("Show the subtitles on the player")!.click())
    expect(overlay()?.textContent).toBe("Hello there")
    expect(localStorage.getItem("content:subtitles-on-player:person-1")).toBe("1")
    // Gone between lines, back on the next.
    await act(async () => clock.seek(3_500))
    expect(overlay()).toBeNull()

    await act(async () => byLabel("Hide the subtitles on the player")!.click())
    await act(async () => clock.seek(1_500))
    expect(overlay()).toBeNull()
  })
})
