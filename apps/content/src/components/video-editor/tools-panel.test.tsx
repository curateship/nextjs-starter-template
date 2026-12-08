// @vitest-environment jsdom

import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import { ProjectGuestProvider } from "@/components/video-editor/project-guest"
import { ToolsPanel, type ToolsView } from "@/components/video-editor/studio-tools-panel"
import { PlaybackClock } from "@/lib/video/playback-clock"

/**
 * The Tools panel on the real components (`workspace/docs/tools-panel.md`,
 * Polish/08 Parts 1 to 8 and 16), with the server's answers stood in.
 */

const TRANSCRIPT = {
  clipId: "talk",
  words: [
    { text: "Hello", startMs: 0, endMs: 500 },
    { text: "there", startMs: 600, endMs: 1_000 },
    { text: "pricing", startMs: 2_000, endMs: 2_600 },
    { text: "today", startMs: 3_000, endMs: 3_400 },
  ],
  silences: [],
  source: { clipId: "talk", trackId: "lane", kind: "video", mediaId: "media-1", startMs: 0, durationMs: 10_000, trimStartMs: 0 },
}
vi.mock("@/lib/api/video/ai-tools", () => ({
  loadAiToolsAvailability: async () => null,
  loadClipTranscript: async () => TRANSCRIPT,
  loadSavedTranscripts: async () => [],
  getAiToolErrorMessage: () => "The words could not be written down.",
}))
vi.mock("@/components/video-editor/ai-choice-field", () => ({ AiChoiceField: () => null }))
// The four windows are not opened here, and some read the server's renderer.
vi.mock("@/components/video-editor/captions-dialog", () => ({ CaptionsDialog: () => null }))
vi.mock("@/components/video-editor/jump-cuts-dialog", () => ({ JumpCutsDialog: () => null }))
vi.mock("@/components/video-editor/translate-dialog", () => ({ TranslateDialog: () => null }))
vi.mock("@/components/video-editor/clip-preview-tool", () => ({
  ClipPreviewTool: () => <div data-testid="clip-preview-tool" />,
}))
vi.mock("@/components/video-editor/fix-words-dialog", () => ({ FixWordsDialog: () => null }))
const descriptions = vi.hoisted(() => ({ saved: [] as string[], words: "How I fixed the shelf." }))
vi.mock("@/lib/api/video/video-description", () => ({
  loadDescription: async () => descriptions.words,
  loadDescriptionTemplates: async () => [],
  saveDescription: async (_videoId: string, words: string) => void descriptions.saved.push(words),
  writeDescriptionParts: async () => [],
  getDescriptionErrorMessage: () => "The description could not be saved. Try again.",
}))
vi.mock("@/components/video-templates/template-store", () => ({ useWriter: () => null }))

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

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

function Panel({ first }: { first: ToolsView }) {
  const [view, setView] = React.useState<ToolsView>(first)
  return <ToolsPanel view={view} onViewChange={setView} />
}

async function mount({ first = "list", guest = false, videoId = "video-1" }: { first?: ToolsView; guest?: boolean; videoId?: string } = {}) {
  const clip = {
    id: "talk",
    kind: "video",
    name: "Interview.mp4",
    url: "https://files.example/talk",
    mediaId: "media-1",
    startMs: 0,
    durationMs: 10_000,
    trimStartMs: 0,
    sourceDurationMs: 10_000,
  } as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [clip] }] }), "Test video")
  store.dispatch({ type: "SELECT_CLIP", clipId: "talk" })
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
  const panel = <Panel first={first} />
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          {guest ? (
            <ProjectGuestProvider value={{ projectId: "project-1", name: "Sam" } as never}>{panel}</ProjectGuestProvider>
          ) : (
            panel
          )}
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  await settle()
  return { store, clock }
}

// The parts not showing stay drawn, hidden, so only what shows is looked at.
const showing = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter((one) => !one.closest(".hidden"))
const tileNamed = (words: string) => showing("button").find((one) => one.querySelector(".font-medium")?.textContent === words)
const buttonNamed = (words: string) =>
  showing("button").find((button) => button.textContent?.replace(/\s+/g, " ").replace(/\s?·/, " ·").trim() === words) as HTMLButtonElement | undefined
const wordButton = (text: string) => showing("p button").find((button) => button.textContent === text) as HTMLButtonElement

async function open(words: string) {
  await act(async () => tileNamed(words)!.click())
  await settle()
}

async function back() {
  await act(async () => (showing('[aria-label="Back to Tools"]')[0] as HTMLElement).click())
  await settle()
}

async function showWords() {
  await open("Transcript")
  await act(async () => buttonNamed("Write it down")!.click())
  await settle()
}

describe("the Tools list", () => {
  it("lists every tool, Transcript and Description included, with no tabs", async () => {
    await mount()
    expect(document.querySelectorAll("[role='tab']")).toHaveLength(0)
    const names = showing("button .font-medium").map((one) => one.textContent)
    expect(names).toEqual(["Captions", "Tighten", "Another language", "Clip preview", "Transcript", "Description"])
    expect(document.body.textContent).toContain("Cut the dead air from one clip.")
  })

  it("opens Clip preview inside the panel, never in a window over the timeline", async () => {
    await mount()
    await open("Clip preview")
    expect(document.querySelector('[data-testid="clip-preview-tool"]')).toBeTruthy()
    expect(document.querySelector("[role='dialog']")).toBeNull()
  })
})

describe("the Transcript tab", () => {
  it("names the clip, goes to a clicked word and says how much a cut takes out", async () => {
    const { clock } = await mount()
    await showWords()
    expect(document.body.textContent).toContain("Interview.mp4")
    await act(async () => wordButton("pricing").click())
    expect(clock.getTime()).toBe(2_000)
    expect(buttonNamed("Cut 1 word · 0.6s")).toBeTruthy()
    await act(async () => wordButton("today").dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })))
    expect(buttonNamed("Cut 2 words · 1.4s")).toBeTruthy()
    // Shift-click widens the run without moving the playhead.
    expect(clock.getTime()).toBe(2_000)
  })

  it("marks the word being said", async () => {
    const { clock } = await mount()
    await showWords()
    await act(async () => clock.seek(700))
    expect(wordButton("there").getAttribute("aria-current")).toBe("true")
    expect(wordButton("Hello").getAttribute("aria-current")).toBeNull()
  })

  it("lets go of the picked words on Escape, and keeps the clip picked", async () => {
    const { store } = await mount()
    await showWords()
    await act(async () => wordButton("pricing").click())
    const editorEscape = vi.fn()
    window.addEventListener("keydown", editorEscape)
    await act(async () => wordButton("pricing").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })))
    window.removeEventListener("keydown", editorEscape)
    expect(buttonNamed("Cut 1 word · 0.6s")).toBeUndefined()
    expect(editorEscape).not.toHaveBeenCalled()
    expect(store.getSnapshot().state.selectedClipId).toBe("talk")
  })

  it("goes to the first place on Enter in Find what was said", async () => {
    const { clock } = await mount()
    await showWords()
    const box = document.getElementById("transcript-search") as HTMLInputElement
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
    await act(async () => {
      setter.call(box, "today")
      box.dispatchEvent(new Event("input", { bubbles: true }))
    })
    await act(async () => box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    expect(clock.getTime()).toBe(3_000)
  })

  it("keeps the words on the way back to the list and in again, with Transcribe again in the ⋮", async () => {
    await mount()
    await showWords()
    await back()
    expect(tileNamed("Captions")).toBeTruthy()
    await open("Transcript")
    expect(wordButton("pricing")).toBeTruthy()
    expect(document.querySelector('[aria-label="More for the transcript"]')).toBeTruthy()
    expect(buttonNamed("Transcribe again")).toBeUndefined()
  })
})

function type(box: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!
  setter.call(box, text)
  box.dispatchEvent(new Event("input", { bubbles: true }))
}

describe("the Description tab", () => {
  it("shows the saved words, saves what is typed, and goes to a time clicked in it", async () => {
    descriptions.saved = []
    descriptions.words = "Intro\n1:44 The trick"
    const { clock } = await mount({ first: "description", videoId: "video-2" })
    const box = document.getElementById("video-description-words") as HTMLTextAreaElement
    expect(box.value).toBe("Intro\n1:44 The trick")
    box.setSelectionRange(8, 8)
    await act(async () => box.click())
    expect(clock.getTime()).toBe(104_000)
    await act(async () => type(box, "Intro\n1:44 The trick, fast."))
    await act(async () => box.dispatchEvent(new FocusEvent("focusout", { bubbles: true })))
    expect(descriptions.saved).toEqual(["Intro\n1:44 The trick, fast."])
    expect(buttonNamed("Copy")).toBeTruthy()
    // Copy says Copied once the words are on the clipboard (Polish/10 Part 6).
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    await act(async () => buttonNamed("Copy")!.click())
    expect(writeText).toHaveBeenCalledWith("Intro\n1:44 The trick, fast.")
    expect(buttonNamed("Copied")).toBeTruthy()
  })

  it("has no Copy while the description is empty", async () => {
    descriptions.words = ""
    await mount({ first: "description", videoId: "video-empty" })
    expect(document.getElementById("video-description-words")).toBeTruthy()
    expect(buttonNamed("Copy")).toBeUndefined()
  })
})

describe("a guest sent from Project", () => {
  it("sees the description alone, with no list and no AI tools", async () => {
    descriptions.words = "For the guest."
    await mount({ guest: true, videoId: "video-guest" })
    expect(tileNamed("Captions")).toBeUndefined()
    expect(document.querySelector('[aria-label="Back to Tools"]')).toBeNull()
    expect((document.getElementById("video-description-words") as HTMLTextAreaElement).value).toBe("For the guest.")
  })
})
