// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api/video/sound-effects", () => ({ loadSoundEffects: async () => [] }))
vi.mock("@/components/broadcasts/inspector-fields", () => ({
  FieldLabel: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  InspectorCard: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}))
vi.mock("@/components/shared/image-upload", () => ({ ImageUpload: () => null }))

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, useEditorSelector } from "@/components/video-editor/editor-store"
import { SocialStickerCards } from "@/components/video-editor/social-sticker-inspector"
import { PlaybackClock } from "@/lib/video/playback-clock"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let root: Root
let host: HTMLElement
beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

function mount(shape: "comment" | "link-in-bio") {
  const store = createEditorStore(
    createInitialEditorState({
      aspect: "9:16",
      tracks: [
        {
          id: "lane",
          muted: false,
          clips: [{ id: "it", kind: "shape", name: "Sticker", shape, text: "Hi", socialName: "Sam", x: 0.1, y: 0.1, toX: 0.9, toY: 0.2, startMs: 0, durationMs: 3_500, trimStartMs: 0 }],
        },
      ],
    }),
    "Walk"
  )
  function Cards() {
    return <SocialStickerCards clip={useEditorSelector((state) => state.tracks[0].clips[0])} />
  }
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  act(() =>
    root.render(
      <TooltipProvider>
        <EditorContext.Provider value={{ store, dispatch: store.dispatch, clock: new PlaybackClock(), projectId: "p", videoId: "v", saveNow: async () => undefined, setVideoName: () => undefined }}>
          <Cards />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  return { store, clip: () => store.getSnapshot().state.tracks[0].clips[0] }
}
function type(id: string, value: string) {
  const box = host.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, value)
    box.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

/** Typing in a social sticker is an Undo step of its own (Polish/21 Part 6). */
describe("a social sticker's words", () => {
  it.each([
    ["comment", "social-text", "text", "A much longer comment that wraps over several lines of the sticker"],
    ["comment", "social-name", "socialName", "Samantha"],
    ["link-in-bio", "social-link-text", "text", "Free map"],
  ] as const)("on a %s, %s: one Undo takes back the run alone, its box with it", (shape, id, field, words) => {
    const { store, clip } = mount(shape)
    act(() => store.dispatch({ type: "MOVE_CLIP", clipId: "it", toTrackId: "lane", startMs: 4_000 }))
    const moved = clip()
    type(id, words.slice(0, -1))
    type(id, words)
    expect(clip()[field]).toBe(words)
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip()).toEqual(moved)
    act(() => store.dispatch({ type: "UNDO" }))
    expect(clip().startMs).toBe(0)
  })
})
