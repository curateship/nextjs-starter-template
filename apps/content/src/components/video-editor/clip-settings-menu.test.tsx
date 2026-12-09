// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

// The inspector's file reaches the AI tools' server code through its imports;
// only the panel is drawn here, so the router and the server are stubs.
vi.mock("@tanstack/react-router", () => ({
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
  useNavigate: () => () => undefined,
  useRouter: () => ({ invalidate: () => undefined }),
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
// The steadied copies are asked of the server; here none is being made.
vi.mock("@/components/video-editor/steady-copy-store", () => ({ useSteadyCopies: () => new Map(), retrySteadyCopy: () => undefined, clipSteadyKey: () => "" }))

import { TooltipProvider } from "@/components/ui/tooltip"
import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { StudioInspector } from "@/components/video-editor/studio-inspector"
import { PlaybackClock } from "@/lib/video/playback-clock"

// Radix's switch and popper measure themselves.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  root = null
  host = null
})

function clipOf(kind: "video" | "image" | "audio", extra: Partial<EditorClip> = {}): EditorClip {
  return {
    id: "clip",
    kind,
    name: "DJI_0005.MP4",
    url: "https://files.example/clip",
    mediaId: "media-1",
    startMs: 0,
    durationMs: 4000,
    trimStartMs: 0,
    sourceDurationMs: 10_000,
    ...extra,
  } as EditorClip
}

async function drawInspector(clip: EditorClip) {
  const store = createEditorStore(
    createInitialEditorState({ aspect: "9:16", tracks: [{ id: "lane", muted: false, clips: [clip] }] }),
    "My Short"
  )
  store.dispatch({ type: "SELECT_CLIP", clipId: clip.id })
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => {
    root!.render(
      <EditorContext.Provider
        value={{
          store,
          dispatch: store.dispatch,
          clock: new PlaybackClock(),
          projectId: "project-1",
          videoId: "video-1",
          saveNow: async () => undefined,
          setVideoName: () => undefined,
        }}
      >
        <TooltipProvider>
          <StudioInspector onOpenPanel={() => undefined} />
        </TooltipProvider>
      </EditorContext.Provider>
    )
  })
  return store
}

const clipNow = (store: ReturnType<typeof createEditorStore>) => store.getSnapshot().state.tracks[0].clips[0]
const cardTitles = () => [...document.querySelectorAll("[data-screen-label=Inspector] h2")].map((el) => el.textContent?.trim())
const menuButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Clip settings"]')

async function openMenu() {
  await act(async () => {
    menuButton()!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    menuButton()!.click()
  })
}

function switchNamed(name: string) {
  return document.querySelector<HTMLButtonElement>(`[role=switch][aria-label="${name}"]`)
}

describe("a clip's ⋮ and its frame card", () => {
  it("puts Speed, Loop and Steady in the ⋮, last in the header, and leaves no card for them", async () => {
    await drawInspector(clipOf("video"))
    const header = menuButton()!.parentElement!
    expect(header.lastElementChild).toBe(menuButton())
    const text = document.querySelector("[data-screen-label=Inspector]")!.textContent!
    expect(text).not.toContain("Loop this clip")
    expect(text).not.toContain("Steady this clip")
    expect(document.getElementById("clip-speed")).toBeNull()

    await openMenu()
    const menu = document.querySelector("[data-slot=popover-content]")!
    expect(menu.textContent).toContain("Playback")
    expect(menu.textContent).toContain("Speed1x")
    expect(switchNamed("Loop")).not.toBeNull()
    expect(switchNamed("Steady")).not.toBeNull()
  })

  it("turns Loop on, and off again cuts the clip back to what is left of its file", async () => {
    const store = await drawInspector(clipOf("video", { durationMs: 25_000, loop: true, trimStartMs: 2000 }))
    await openMenu()
    expect(switchNamed("Loop")!.getAttribute("aria-checked")).toBe("true")
    await act(async () => switchNamed("Loop")!.click())
    expect(clipNow(store).loop).toBeUndefined()
    expect(clipNow(store).durationMs).toBe(8000)
    await act(async () => switchNamed("Loop")!.click())
    expect(clipNow(store).loop).toBe(true)
  })

  it("turns Steady on and off", async () => {
    const store = await drawInspector(clipOf("video"))
    await openMenu()
    await act(async () => switchNamed("Steady")!.click())
    expect(clipNow(store).steady).toBe(true)
    await act(async () => switchNamed("Steady")!.click())
    expect(clipNow(store).steady).toBeUndefined()
  })

  it("gives a sound clip Speed and Loop but no Steady", async () => {
    await drawInspector(clipOf("audio"))
    await openMenu()
    expect(switchNamed("Loop")).not.toBeNull()
    expect(switchNamed("Steady")).toBeNull()
  })

  it("puts the footage in the ⋮: the picture and Replace media, which opens the library", async () => {
    await drawInspector(clipOf("video"))
    expect(cardTitles()).not.toContain("The footage")
    await openMenu()
    const menu = document.querySelector("[data-slot=popover-content]")!
    expect(menu.querySelector("video")?.getAttribute("src")).toBe("https://files.example/clip")
    const replace = [...menu.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Replace media")!
    await act(async () => replace.click())
    expect(document.querySelector("[role=dialog]")).not.toBeNull()
  })

  it("gives a picture's ⋮ Footage only", async () => {
    await drawInspector(clipOf("image"))
    await openMenu()
    const menu = document.querySelector("[data-slot=popover-content]")!
    expect(menu.textContent).toContain("Footage")
    expect(menu.textContent).not.toContain("Playback")
  })
})
