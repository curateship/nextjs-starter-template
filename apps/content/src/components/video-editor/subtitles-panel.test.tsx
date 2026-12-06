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
import { createEmptyTimeline } from "@/lib/video/timeline-schema"
import type { Subtitle } from "@/lib/video/subtitles"

/**
 * The Subtitles tab and the CC button on the real components
 * (`workspace/docs/subtitles.md`, Parts 2, 3, 6 and 10), with the server's
 * answers stood in: the browser check cannot sign in while local Content
 * runs on the live database.
 */

vi.mock("@/lib/api/video/subtitles", () => ({
  loadSubtitleCheck: async () => ({ charsPerLine: 42, linesPerSubtitle: 2, charsPerSecond: 20 }),
  loadSubtitleExport: async () => ({
    name: "Test video",
    language: null,
    description: "",
    exportId: null,
    window: { startMs: 0, endMs: null, introMs: 0 },
    clipsMoved: false,
  }),
}))
const descriptions = vi.hoisted(() => ({ saved: [] as string[], words: "How I fixed the shelf." }))
vi.mock("@/lib/api/video/video-description", () => ({
  loadDescription: async () => descriptions.words,
  loadDescriptionTemplates: async () => [],
  saveDescription: async (_videoId: string, words: string) => void descriptions.saved.push(words),
  writeDescriptionParts: async () => [],
  getDescriptionErrorMessage: () => "The description could not be saved. Try again.",
}))
// The writer's price reads the AI keys; the test has none.
vi.mock("@/components/video-templates/template-store", () => ({ useWriter: () => null }))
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

async function mount(subtitles: Subtitle[] = [], videoId = "video-1") {
  const timeline = { ...createEmptyTimeline(), ...(subtitles.length ? { subtitles } : {}) }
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
            <SubtitlesPanel />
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
  [...document.querySelectorAll("button, [role='tab']")].find((button) => button.textContent?.replace(/\s+/g, " ").trim() === words) as HTMLButtonElement
const rows = () => [...document.querySelectorAll('[aria-label="Subtitle lines"] > li')]

function type(box: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!
  setter.call(box, text)
  box.dispatchEvent(new Event("input", { bubbles: true }))
}

describe("the Subtitles tab", () => {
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

  it("deletes the ticked lines at once", async () => {
    const { store } = await mount([
      { id: "a", startMs: 0, endMs: 1_000, text: "One" },
      { id: "b", startMs: 2_000, endMs: 3_000, text: "Two" },
      { id: "c", startMs: 4_000, endMs: 5_000, text: "Three" },
    ])
    expect(byLabel("Tick the subtitle at 0:00.0")).toBeNull()
    await act(async () => buttonNamed("Select").click())
    await act(async () => byLabel("Tick the subtitle at 0:00.0")!.click())
    await act(async () => byLabel("Tick the subtitle at 0:04.0")!.click())
    await act(async () => buttonNamed("Delete 2 lines").click())
    expect(store.getSnapshot().state.subtitles.map((line) => line.text)).toEqual(["Two"])
  })
})

describe("the Description tab", () => {
  it("shows the saved words beside the Subtitles tab and saves what is typed", async () => {
    descriptions.saved = []
    await mount([{ id: "a", startMs: 0, endMs: 1_000, text: "One" }])
    const tab = [...document.querySelectorAll("[role='tab']")].find((one) => one.textContent?.trim() === "Description") as HTMLElement
    expect(tab).toBeTruthy()
    await act(async () => {
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
      tab.click()
    })
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
    expect(rows()).toHaveLength(0)
    const box = document.getElementById("video-description-words") as HTMLTextAreaElement
    expect(box.value).toBe("How I fixed the shelf.")
    await act(async () => type(box, "How I fixed the shelf, fast."))
    await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    expect(descriptions.saved).toEqual(["How I fixed the shelf, fast."])
    expect(document.body.textContent).toContain("of 5,000 characters")
  })

  it("moves the playhead to a time clicked in the description, and opens with no wait the second time", async () => {
    descriptions.words = "Intro\n1:44 The trick"
    const { clock } = await mount([], "video-2")
    const openTab = async () => {
      const tab = [...document.querySelectorAll("[role='tab']")].find((one) => one.textContent?.trim() === "Description") as HTMLElement
      await act(async () => {
        tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
        tab.click()
      })
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
    }
    await openTab()
    const box = document.getElementById("video-description-words") as HTMLTextAreaElement
    expect(document.querySelector(`label[for="video-description-words"]`)?.textContent).toBe("Description")
    box.setSelectionRange(8, 8)
    await act(async () => box.click())
    expect(clock.getTime()).toBe(44_000 + 60_000)
    box.setSelectionRange(2, 2)
    await act(async () => box.click())
    expect(clock.getTime()).toBe(104_000)

    // Back to Subtitles and again to Description: the words show with no spinner.
    await act(async () => {
      const subtitlesTab = [...document.querySelectorAll("[role='tab']")].find((one) => one.textContent?.startsWith("Subtitles")) as HTMLElement
      subtitlesTab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
      subtitlesTab.click()
    })
    const tab = [...document.querySelectorAll("[role='tab']")].find((one) => one.textContent?.trim() === "Description") as HTMLElement
    await act(async () => {
      tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }))
      tab.click()
    })
    expect(document.querySelector('[aria-label="Reading the description"]')).toBeNull()
    expect((document.getElementById("video-description-words") as HTMLTextAreaElement).value).toBe("Intro\n1:44 The trick")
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
