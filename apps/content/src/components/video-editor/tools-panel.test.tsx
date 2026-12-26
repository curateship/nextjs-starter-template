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
// The tools with their own tests stand in here as what the list needs of them:
// their arrow back, Cancel, and a run they report to their tile.
vi.mock("@/components/video-editor/captions-tool", () => ({ CaptionsTool: StandIn("captions") }))
vi.mock("@/components/video-editor/tighten-tool", () => ({ TightenTool: StandIn("tighten") }))
vi.mock("@/components/video-editor/translate-dialog", () => ({ TranslateTool: StandIn("translate") }))
vi.mock("@/components/video-editor/studio-ads-panel", () => ({ AdsPanel: PanelStandIn("ads") }))
vi.mock("@/components/video-editor/studio-subtitles-panel", () => ({ SubtitlesPanel: PanelStandIn("subtitles") }))
vi.mock("@/components/video-editor/use-review-rows", () => ({ useReviewRows: () => ({ rows: [], files: [] }) }))
vi.mock("@/lib/api/video/subtitles", () => ({ loadSubtitleCheck: async () => ({ charsPerLine: 42, linesPerSubtitle: 2, charsPerSecond: 20, secondsAfterOpening: 2 }) }))
vi.mock("@/components/video-editor/clip-preview-tool", () => ({
  ClipPreviewTool: () => <div data-testid="clip-preview-tool" />,
}))
vi.mock("@/components/video-editor/fix-words-dialog", () => ({ FixWordsDialog: () => null }))
const descriptions = vi.hoisted(() => ({
  saved: [] as string[],
  words: "How I fixed the shelf.",
  templates: [] as { id: string; name: string; sections: { kind: "ai" | "fixed"; name: string; text: string }[] }[],
  write: async (): Promise<{ name: string; text: string }[]> => [],
}))
vi.mock("@/lib/api/video/video-description", () => ({
  loadDescription: async () => descriptions.words,
  loadDescriptionTemplates: async () => descriptions.templates,
  saveDescription: async (_videoId: string, words: string) => void descriptions.saved.push(words),
  writeDescriptionParts: () => descriptions.write(),
  getDescriptionErrorMessage: () => "The description could not be saved. Try again.",
}))
vi.mock("@/components/video-templates/template-store", () => ({ useWriter: () => null }))

function PanelStandIn(id: string) {
  return function Shown({ back }: { back: { onClick: () => void } }) {
    return (
      <div data-testid={`${id}-tool`}>
        <button type="button" aria-label="Back to Tools" onClick={back.onClick} />
      </div>
    )
  }
}

function StandIn(id: string) {
  return function Tool({ back, onDone, onRunning }: { back: { onClick: () => void }; onDone: () => void; onRunning: (word: string | null) => void }) {
    const [typed, setTyped] = React.useState("")
    return (
      <div data-testid={`${id}-tool`}>
        <button type="button" aria-label="Back to Tools" onClick={back.onClick} />
        <input aria-label={`${id} words`} value={typed} onChange={(event) => setTyped(event.target.value)} />
        <button type="button" onClick={() => onRunning("Listening…")}>Start</button>
        <button type="button" onClick={() => onRunning(null)}>Finish</button>
        <button type="button" onClick={onDone}>Cancel</button>
      </div>
    )
  }
}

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
const iconNamed = (name: string) => showing(`button[aria-label="${name}"]`)[0] as HTMLButtonElement | undefined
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
  it("lists every tool under Tyler's three sections, with no tabs", async () => {
    await mount()
    expect(document.querySelectorAll("[role='tab']")).toHaveLength(0)
    expect(showing("h3").map((one) => one.textContent)).toEqual(["Subtitles and words", "Cut and trim", "For YouTube"])
    const names = showing("button .font-medium").map((one) => one.textContent)
    expect(names).toEqual([
      "Subtitles",
      "Captions",
      "Transcript",
      "Languages",
      "Tighten",
      "Trim clips",
      "Clip preview",
      "Description",
      "Ads",
      "End screen",
    ])
    expect(document.body.textContent).toContain("Cut the dead air from one clip.")
  })

  it("opens Captions, Tighten, Languages, Subtitles and Ads inside the panel, never a window", async () => {
    await mount()
    for (const [tile, id] of [
      ["Captions", "captions-tool"],
      ["Tighten", "tighten-tool"],
      ["Languages", "translate-tool"],
      ["Subtitles", "subtitles-tool"],
      ["Ads", "ads-tool"],
    ]) {
      await open(tile)
      expect(showing(`[data-testid="${id}"]`)).toHaveLength(1)
      expect(document.querySelector("[role='dialog']")).toBeNull()
      await back()
    }
  })

  it("keeps what was picked in Captions through the arrow back, and starts afresh after Cancel", async () => {
    await mount()
    await open("Captions")
    const words = () => showing('[aria-label="captions words"]')[0] as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(words(), "kept")
      words().dispatchEvent(new Event("input", { bubbles: true }))
    })
    await back()
    await open("Captions")
    expect(words().value).toBe("kept")
    await act(async () => buttonNamed("Cancel")!.click())
    await open("Captions")
    expect(words().value).toBe("")
  })

  it("says on a tile that its run is still going while the list shows", async () => {
    await mount()
    await open("Captions")
    await act(async () => buttonNamed("Start")!.click())
    await back()
    const tile = tileNamed("Captions")!
    expect(tile.querySelector("[role='status']")?.textContent).toMatch(/^Listening… 0:0\d$/)
    await open("Captions")
    await act(async () => buttonNamed("Finish")!.click())
    await back()
    expect(tileNamed("Captions")!.querySelector("[role='status']")).toBeNull()
  })

  it("shows what is waiting in Subtitles and Ads on their tiles", async () => {
    const { store } = await mount()
    await act(async () =>
      store.dispatch({
        type: "SET_SUBTITLES",
        subtitles: [
          { id: "a", startMs: 0, endMs: 2_000, text: "Hello there" },
          { id: "b", startMs: 2_000, endMs: 2_100, text: "This line is far too quick to read on screen" },
        ],
      })
    )
    await settle()
    expect(tileNamed("Subtitles")!.textContent).toContain("2 lines · 1 to fix")
    expect(tileNamed("Ads")!.textContent).toBe("AdsSponsor clips and text ads.")
  })

  it("puts the keyboard back on the tile it opened after the arrow back", async () => {
    await mount()
    await open("Ads")
    await back()
    expect(document.activeElement).toBe(tileNamed("Ads"))
  })

  it("refuses Captions in a locked editor before it opens, and still opens Subtitles", async () => {
    const { store } = await mount()
    const refuse = vi.spyOn(store, "refuseIfLocked").mockReturnValue(true)
    await open("Captions")
    expect(showing('[data-testid="captions-tool"]')).toHaveLength(0)
    await open("Subtitles")
    expect(showing('[data-testid="subtitles-tool"]')).toHaveLength(1)
    refuse.mockRestore()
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

  it("keeps the words on the way back to the list and in again, with Transcribe again in the card and no ⋮", async () => {
    await mount()
    await showWords()
    await back()
    expect(tileNamed("Captions")).toBeTruthy()
    await open("Transcript")
    expect(wordButton("pricing")).toBeTruthy()
    expect(document.querySelector('[aria-label="More for the transcript"]')).toBeNull()
    expect(document.body.textContent).toContain("Transcribe again")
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
    // The icons sit in the heading, not in the box (Misc 10).
    expect(iconNamed("Copy")!.closest("[data-side-panel-body]")).toBeNull()
    // Copy says Copied once the words are on the clipboard (Polish/10 Part 6).
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true })
    await act(async () => iconNamed("Copy")!.click())
    expect(writeText).toHaveBeenCalledWith("Intro\n1:44 The trick, fast.")
    expect(iconNamed("Copied")).toBeTruthy()
    // The clock puts the playhead's time where the cursor is.
    box.setSelectionRange(0, 0)
    await act(async () => iconNamed("Insert 1:44")!.click())
    expect(box.value).toBe("1:44Intro\n1:44 The trick, fast.")
  })

  it("has no Copy while the description is empty", async () => {
    descriptions.words = ""
    await mount({ first: "description", videoId: "video-empty" })
    expect(document.getElementById("video-description-words")).toBeTruthy()
    expect(iconNamed("Copy")).toBeUndefined()
    expect(iconNamed("Insert 0:00")).toBeTruthy()
  })

  it("has Write with AI in the heading once a template needs it, and keeps what was typed while it wrote", async () => {
    descriptions.words = "[Hook]\n\nThanks for watching."
    descriptions.templates = [{ id: "t1", name: "Template 1", sections: [{ kind: "ai", name: "Hook", text: "" }, { kind: "fixed", name: "End", text: "Thanks for watching." }] }]
    localStorage.clear()
    await mount({ first: "description", videoId: "video-template" })
    // No template picked yet, so there is nothing for the AI to write.
    expect(buttonNamed("Write with AI")).toBeUndefined()
    const trigger = iconNamed("Template: No template")!
    await act(async () => trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    const option = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((one) => one.textContent === "Template 1")!
    await act(async () => option.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })))
    // Words already typed are asked about first.
    await act(async () => [...document.querySelectorAll<HTMLElement>("button")].find((one) => one.textContent === "Replace")!.click())
    await settle()

    expect(iconNamed("Template: Template 1")).toBeTruthy()
    const write = buttonNamed("Write with AI")!
    expect(write.closest("[data-side-panel-body]")).toBeNull()
    let land: (written: { name: string; text: string }[]) => void = () => undefined
    descriptions.write = () => new Promise((resolve) => (land = resolve))
    await act(async () => write.click())
    const box = document.getElementById("video-description-words") as HTMLTextAreaElement
    await act(async () => type(box, `${box.value} See you soon.`))
    await act(async () => land([{ name: "Hook", text: "A shelf that holds." }]))
    expect(box.value).toBe("A shelf that holds.\n\nThanks for watching. See you soon.")
    descriptions.templates = []
  })
})

describe("a guest sent from Project", () => {
  it("sees Subtitles and Description alone, with no AI tools and no Ads", async () => {
    descriptions.words = "For the guest."
    await mount({ guest: true, videoId: "video-guest" })
    expect(showing("button .font-medium").map((one) => one.textContent)).toEqual(["Subtitles", "Description"])
    expect(showing("h3").map((one) => one.textContent)).toEqual(["Subtitles and words", "For YouTube"])
    await open("Description")
    expect((document.getElementById("video-description-words") as HTMLTextAreaElement).value).toBe("For the guest.")
  })

  it("lands on the list when asked for a tool a guest has no tile for", async () => {
    await mount({ guest: true, first: "ads" })
    expect(showing('[data-testid="ads-tool"]')).toHaveLength(0)
    expect(tileNamed("Subtitles")).toBeTruthy()
  })
})
