// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

// The inspector's file reaches the AI tools' server code through its imports;
// only the panel is drawn here, so the router and the server are stubs.
vi.mock("@tanstack/react-router", () => ({
  getRouteApi: () => ({ useLoaderData: () => ({}) }),
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
  useNavigate: () => () => undefined,
  useRouter: () => ({ invalidate: () => undefined }),
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
// The copies are asked of the server; here each test says where they stand.
const server = vi.hoisted(() => ({ asked: [] as unknown[], state: { status: "preparing" } as unknown }))
vi.mock("@/lib/api/video/steady-copies", () => ({
  requestSteadyCopy: async (_mediaId: string, _span: unknown, kind: unknown, retry: boolean) => {
    server.asked.push([kind, retry])
    return server.state
  },
}))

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

async function drawInspector(clip: EditorClip, others: EditorClip[] = []) {
  const store = createEditorStore(
    createInitialEditorState({ aspect: "9:16", tracks: [{ id: "lane", muted: false, clips: [clip, ...others] }] }),
    "My Short"
  )
  if (others.length) store.dispatch({ type: "SELECT_CLIPS", clipIds: [...others.map((other) => other.id), clip.id] })
  else store.dispatch({ type: "SELECT_CLIP", clipId: clip.id })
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

  it("puts the footage in the ⋮: the image and Replace media, which opens the library", async () => {
    await drawInspector(clipOf("video"))
    expect(cardTitles()).not.toContain("The footage")
    await openMenu()
    const menu = document.querySelector("[data-slot=popover-content]")!
    expect(menu.querySelector("video")?.getAttribute("src")).toBe("https://files.example/clip")
    const replace = [...menu.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Replace media")!
    await act(async () => replace.click())
    expect(document.querySelector("[role=dialog]")).not.toBeNull()
  })

  it("gives an image's ⋮ Footage only", async () => {
    await drawInspector(clipOf("image"))
    await openMenu()
    const menu = document.querySelector("[data-slot=popover-content]")!
    expect(menu.textContent).toContain("Footage")
    expect(menu.textContent).not.toContain("Playback")
  })

  const grainRow = () =>
    [...document.querySelectorAll<HTMLButtonElement>("[data-slot=popover-content] button")].find((row) => row.textContent?.startsWith("Clean up grain"))
  async function pickGrain(label: string) {
    await act(async () => {
      grainRow()!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }))
    })
    const option = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find((item) => item.textContent === label)!
    await act(async () => option.click())
  }

  it("cleans up a video's grain: Off, Light, Medium or Strong, and never an image's or a sound's", async () => {
    const store = await drawInspector(clipOf("video"))
    await openMenu()
    expect(grainRow()!.textContent).toBe("Clean up grainOff")
    await pickGrain("Medium")
    expect(clipNow(store).grain).toBe("medium")
    expect(grainRow()!.textContent).toBe("Clean up grainMedium")
    expect(document.body.textContent).toContain("Making a cleaned copy for the preview")
    await pickGrain("Off")
    expect(clipNow(store).grain).toBeUndefined()
    act(() => root?.unmount())
    await drawInspector(clipOf("audio"))
    await openMenu()
    expect(grainRow()).toBeUndefined()
  })

  it("puts a strength on every video clip picked, as one Undo", async () => {
    const others = [1, 2].map((index) => clipOf("video", { id: `clip-${index}`, startMs: index * 5000 }))
    const picture = clipOf("image", { id: "picture", startMs: 20_000 })
    const store = await drawInspector(clipOf("video"), [...others, picture])
    await openMenu()
    expect(document.body.textContent).toContain("Clean up grain: on 3 picked clips.")
    await pickGrain("Strong")
    const grains = () => store.getSnapshot().state.tracks[0].clips.map((clip) => clip.grain)
    expect(grains()).toEqual(["strong", "strong", "strong", undefined])
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(grains()).toEqual([undefined, undefined, undefined, undefined])
  })

  it("says why a cleaned copy failed, and Try again asks for the same one", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    server.state = { status: "failed", error: "it ran out of time after 30 minutes" }
    server.asked = []
    await drawInspector(clipOf("video", { mediaId: "media-failed", grain: "light", steady: true }))
    await openMenu()
    await act(async () => vi.advanceTimersByTimeAsync(1500))
    vi.useRealTimers()
    expect(server.asked).toEqual([
      [{ steady: true, grain: null }, false],
      [{ steady: true, grain: "light" }, false],
    ])
    expect(document.body.textContent).toContain(
      "The cleaned copy for the preview could not be made. It ran out of time after 30 minutes. An export still cleans the grain."
    )
    server.asked = []
    const again = [...document.querySelectorAll("button")].filter((button) => button.textContent === "Try again")
    expect(again.length).toBe(2)
    await act(async () => again[1].click())
    expect(server.asked).toEqual([[{ steady: true, grain: "light" }, true]])
    server.state = { status: "preparing" }
  })
})
