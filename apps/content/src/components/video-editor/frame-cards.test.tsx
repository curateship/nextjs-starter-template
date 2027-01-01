// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

// Frame card rework (workspace/tasks/Misc/frame-card-rework.md): the Layout,
// Fit and Picture in picture cards in the real clip panel, and the resize
// corners in the player.
//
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
// The steadied copies are asked of the server; here none is being made.
vi.mock("@/components/video-editor/steady-copy-store", () => ({ useSteadyCopies: () => new Map(), retrySteadyCopy: () => undefined }))

import { TooltipProvider } from "@/components/ui/tooltip"
import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { PictureResizeHandles } from "@/components/video-editor/picture-resize-handles"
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
const tile = (group: string, name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${group}"] button`)].find((button) =>
    button.textContent?.startsWith(name)
  )!
const pressed = (group: string) =>
  [...document.querySelectorAll(`[role=group][aria-label="${group}"] button[aria-pressed=true]`)].map((button) => button.textContent)
const buttonNamed = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("[data-screen-label=Inspector] button")].find((button) => button.textContent?.trim() === name)

async function press(button: HTMLElement) {
  await act(async () => button.click())
}

describe("the frame cards", () => {
  it("shows Layout then Fit for a full-frame clip, with the crop slider gone", async () => {
    await drawInspector(clipOf("video"))
    const titles = cardTitles()
    expect(titles.indexOf("Layout")).toBeGreaterThanOrEqual(0)
    expect(titles.indexOf("Fit")).toBe(titles.indexOf("Layout") + 1)
    expect(titles).not.toContain("Picture in picture")
    expect(titles).not.toContain("The frame")
    expect(pressed("Layout")).toEqual(["Full frame"])
    expect(pressed("How this clip meets the frame")[0]).toMatch(/^Show it all/)
    expect(document.getElementById("clip-fill-focus")).toBeNull()
    expect(document.body.textContent).not.toContain("Drag it in the player")
  })

  it("fills the frame from its tile, and then says to drag the image", async () => {
    const store = await drawInspector(clipOf("video"))
    await press(tile("How this clip meets the frame", "Fill the frame"))
    expect(clipNow(store).fit).toBe("cover")
    expect(document.body.textContent).toContain("Drag it in the player to choose what shows.")
  })

  it("swaps Fit for Picture in picture when Corner box is picked, and Back to full frame swaps it back", async () => {
    const store = await drawInspector(clipOf("video"))
    await press(tile("Layout", "Corner box"))
    expect(clipNow(store).scale).toBe(0.3)
    expect(pressed("Layout")).toEqual(["Corner box"])
    expect(cardTitles()).toContain("Picture in picture")
    expect(cardTitles()).not.toContain("Fit")
    expect(document.getElementById("clip-scale")).not.toBeNull()

    await press(buttonNamed("Back to full frame")!)
    expect(clipNow(store).scale).toBeUndefined()
    expect(pressed("Layout")).toEqual(["Full frame"])
    expect(cardTitles()).toContain("Fit")
  })

  it("puts a moved and resized corner box back in the corner at 30% when Corner box is pressed again", async () => {
    const store = await drawInspector(clipOf("video", { scale: 0.6, x: 0.3, y: 0.3, fit: "cover" }))
    expect(pressed("Layout")).toEqual(["Corner box"])
    await press(tile("Layout", "Corner box"))
    expect(clipNow(store).scale).toBe(0.3)
    expect(clipNow(store).x).toBeGreaterThan(0.5)
    expect(clipNow(store).y).toBeGreaterThan(0.5)
  })

  it("gives a split no Size, and a circle in it stays inside its half", async () => {
    const store = await drawInspector(clipOf("video"))
    await press(tile("Layout", "Top and bottom"))
    expect(pressed("Layout")).toEqual(["Top and bottom"])
    expect(document.body.textContent).toContain("The clip on the track below fills the other half.")
    expect(document.getElementById("clip-scale")).toBeNull()

    await press(tile("Shape", "Circle"))
    const circle = clipNow(store)
    expect(circle.frameShape).toBe("circle")
    // 9:16: the half is 1 across and 0.5 down; its biggest square is 0.5 down and 0.889 across.
    expect({ boxWidth: circle.boxWidth, boxHeight: circle.boxHeight }).toEqual({ boxWidth: 0.889, boxHeight: 0.5 })
    expect(pressed("Layout")).toEqual(["Top and bottom"])

    // Back to a rectangle, it fills its whole half again.
    await press(tile("Shape", "Rectangle"))
    expect({ boxWidth: clipNow(store).boxWidth, boxHeight: clipNow(store).boxHeight }).toEqual({ boxWidth: undefined, boxHeight: 0.5 })
    expect(pressed("Layout")).toEqual(["Top and bottom"])
  })

  it("never moves the clip for a shape or border, and shows Corner size only for Rounded", async () => {
    const store = await drawInspector(clipOf("video", { scale: 0.3, x: 0.8, y: 0.8, fit: "cover" }))
    await press(tile("Shape", "Rounded"))
    expect(clipNow(store)).toMatchObject({ frameShape: "rounded", scale: 0.3, x: 0.8, y: 0.8 })
    expect(document.getElementById("clip-corner")).not.toBeNull()
    await press(tile("Shape", "Rectangle"))
    expect(document.getElementById("clip-corner")).toBeNull()

    // Border is a tick card: ticking it unfolds its colour and thickness.
    const tick = document.querySelector<HTMLButtonElement>('[role=checkbox][id^="clip-border-"]')!
    await press(tick)
    expect(clipNow(store)).toMatchObject({ borderWidth: 8, scale: 0.3, x: 0.8, y: 0.8 })
    expect(document.getElementById("clip-border-width")).not.toBeNull()
  })
})

describe("the resize corners in the player", () => {
  async function drawCorners(clip: EditorClip) {
    const store = createEditorStore(
      createInitialEditorState({ aspect: "9:16", tracks: [{ id: "lane", muted: false, clips: [clip] }] }),
      "My Short"
    )
    host = document.createElement("div")
    document.body.append(host)
    const stage = document.createElement("div")
    // A 270 by 480 stage at the page's top left.
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 270, height: 480, right: 270, bottom: 480, x: 0, y: 0, toJSON: () => ({}) })
    const stageRef = { current: stage }
    root = createRoot(host)
    const draw = async () =>
      act(async () => {
        root!.render(
          <EditorContext.Provider
            value={{ store, dispatch: store.dispatch, clock: new PlaybackClock(), projectId: "p", videoId: "v", saveNow: async () => undefined, setVideoName: () => undefined }}
          >
            <PictureResizeHandles clip={clipNow(store)} box={{ left: "60%", top: "60%", width: "30%", height: "30%" }} stageRef={stageRef} zIndex={1} />
          </EditorContext.Provider>
        )
      })
    await draw()
    return { store, draw }
  }

  const pointer = (type: string, x: number, y: number) =>
    new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y, pointerId: 1 })

  it("draws four corners on a corner box and none on a split", async () => {
    await drawCorners(clipOf("video", { scale: 0.3, x: 0.75, y: 0.75, fit: "cover" }))
    expect(document.querySelectorAll("[data-resize-corner]")).toHaveLength(4)
    act(() => root?.unmount())
    host?.remove()
    await drawCorners(clipOf("video", { boxHeight: 0.5, x: 0.5, y: 0.25, fit: "cover" }))
    expect(document.querySelectorAll("[data-resize-corner]")).toHaveLength(0)
  })

  it("grows the clip about its middle as a corner is dragged out, as one undo step", async () => {
    HTMLElement.prototype.setPointerCapture ??= () => undefined
    HTMLElement.prototype.releasePointerCapture ??= () => undefined
    const { store, draw } = await drawCorners(clipOf("video", { scale: 0.3, x: 0.5, y: 0.5, fit: "cover" }))
    const corner = document.querySelector<HTMLElement>('[data-resize-corner="bottom-right"]')!
    // The middle is at 135, 240; start 50px right of it and drag to 100px: twice as far, twice the size.
    await act(async () => corner.dispatchEvent(pointer("pointerdown", 185, 240)))
    await act(async () => corner.dispatchEvent(pointer("pointermove", 160, 240)))
    await draw()
    await act(async () => corner.dispatchEvent(pointer("pointermove", 235, 240)))
    await act(async () => corner.dispatchEvent(pointer("pointerup", 235, 240)))
    expect(clipNow(store).scale).toBe(0.6)
    store.dispatch({ type: "UNDO" })
    expect(clipNow(store).scale).toBe(0.3)
  })

  it("stops just short of the whole frame", async () => {
    HTMLElement.prototype.setPointerCapture ??= () => undefined
    HTMLElement.prototype.releasePointerCapture ??= () => undefined
    const { store } = await drawCorners(clipOf("video", { scale: 0.5, x: 0.5, y: 0.5, fit: "cover" }))
    const corner = document.querySelector<HTMLElement>('[data-resize-corner="top-left"]')!
    await act(async () => corner.dispatchEvent(pointer("pointerdown", 85, 240)))
    await act(async () => corner.dispatchEvent(pointer("pointermove", -400, 240)))
    expect(clipNow(store).scale).toBe(0.95)
  })
})
