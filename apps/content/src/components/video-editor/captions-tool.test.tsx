// @vitest-environment jsdom

import type * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { CaptionsTool } from "@/components/video-editor/captions-tool"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import type { AiToolsAvailability } from "@/lib/api/video/ai-tools"
import { PlaybackClock } from "@/lib/video/playback-clock"

/** Tools → Captions (caption-look.md) on its real parts, with the server stood in. */

const server = vi.hoisted(() => ({ writeCaptions: vi.fn() }))
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
}))
vi.mock("@/lib/api/video/ai-tools", () => ({
  writeCaptions: server.writeCaptions,
  loadSavedTranscripts: async () => [],
  rememberAiChoice: async () => ({}),
  getAiToolErrorMessage: () => "It failed.",
}))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  server.writeCaptions.mockReset()
})

const WHISPER: AiToolsAvailability = {
  words: false,
  voice: false,
  openai: true,
  anthropic: false,
  defaults: {},
  transcriber: "openai",
  writer: "openai",
}

async function mount(available: AiToolsAvailability | null = WHISPER) {
  const talk = {
    id: "talk",
    kind: "video",
    name: "Talk.mp4",
    url: "https://files.example/talk.mp4",
    mediaId: "media-1",
    startMs: 0,
    durationMs: 300_000,
    trimStartMs: 0,
    sourceDurationMs: 300_000,
  } as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "9:16", tracks: [{ id: "lane", muted: false, clips: [talk] }] }), "Talk")
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock: new PlaybackClock(),
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  const onDone = vi.fn()
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <CaptionsTool back={{ label: "Back to Tools", onClick: () => undefined }} shown onDone={onDone} onRunning={() => undefined} available={available} />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  return { store, onDone }
}

const named = (name: string) => document.querySelector<HTMLElement>(`[aria-label="${name}"]`)!
const mainSteps = () => [...document.querySelectorAll("button")].filter((one) => /Write captions|Listening/.test(one.textContent ?? ""))
const sample = () => named("How a caption will look").lastElementChild as HTMLElement

describe("Tools → Captions", () => {
  it("has its three cards, with the price on Write captions and once more under it", async () => {
    await mount()
    expect([...document.querySelectorAll("[data-slot=card] h2")].map((one) => one.textContent)).toEqual([
      "Transcription",
      "Look",
      "Timing and position",
    ])
    expect(mainSteps().map((one) => one.textContent)).toEqual(["Write captions · about 3¢"])
    expect([...document.querySelectorAll("p")].map((one) => one.textContent)).toContain("about 3¢")
    expect(sample().textContent).toBe("Said out loud today")
  })

  it("picks a text colour from the swatches, and marks the last one for any other colour", async () => {
    await mount()
    expect(named("White").getAttribute("aria-pressed")).toBe("true")
    await act(async () => named("Yellow").click())
    expect(named("Yellow").getAttribute("aria-pressed")).toBe("true")
    expect(named("White").getAttribute("aria-pressed")).toBe("false")
    expect(sample().style.color).toBe("rgb(250, 204, 21)")

    const any = named("Text colour, any other colour") as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(any, "#ff3366")
      any.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(sample().style.color).toBe("rgb(255, 51, 102)")
    expect(document.querySelectorAll("[aria-pressed=true]")).toHaveLength(0)
    expect(any.parentElement!.style.backgroundColor).toBe("rgb(255, 51, 102)")
  })

  it("says a key is needed when nothing can write the words down", async () => {
    await mount({ ...WHISPER, openai: false, transcriber: null, writer: null })
    expect(document.body.textContent).toContain("Writing captions needs an OpenAI or a Gemini key.")
    expect(mainSteps()[0].textContent).toBe("Write captions")
  })

  it("lays the captions in the look picked here", async () => {
    const { store, onDone } = await mount()
    await act(async () => named("Light blue").click())
    server.writeCaptions.mockResolvedValue({ captions: [{ startMs: 0, endMs: 1_000, text: "Hello there" }] })
    await act(async () => mainSteps()[0].click())
    expect(server.writeCaptions).toHaveBeenCalledTimes(1)
    const caption = store.getSnapshot().state.tracks.flatMap((track) => track.clips).find((clip) => clip.kind === "text")
    expect(caption).toMatchObject({ text: "Hello there", color: "#7dd3fc" })
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
