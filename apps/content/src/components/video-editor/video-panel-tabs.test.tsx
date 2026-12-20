// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import { StudioInspector } from "@/components/video-editor/studio-inspector"
import { PlaybackClock } from "@/lib/video/playback-clock"

/** The right panel's two tabs with no clip picked: Media and Summary (draft-panel.md). */

const server = vi.hoisted(() => ({ listVideoMedia: vi.fn() }))
vi.mock("@tanstack/react-router", () => ({
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
  useNavigate: () => () => undefined,
  useRouter: () => ({ invalidate: () => undefined }),
}))
vi.mock("@/server/video/stock-sound-files", () => ({ STOCK_SOUND_MISSING_MESSAGE: "", requireStockSoundFile: () => "" }))
vi.mock("@/server/video/text-font-files", () => ({ FONT_MISSING_MESSAGE: "", requireTextFontFiles: () => ({}) }))
vi.mock("@/components/video-editor/steady-copy-store", () => ({ useSteadyCopies: () => new Map(), retrySteadyCopy: () => undefined }))
vi.mock("@/components/content-app/draft-details/editor-draft-cards", () => ({
  EditorDraftCards: () => <p>The video's cards</p>,
  EditorDraftMenu: () => <button type="button">Video menu</button>,
}))
vi.mock("@/lib/api/video/media", () => ({
  listVideoMedia: server.listVideoMedia,
  retryMediaPreparation: vi.fn(),
  getVideoMediaErrorMessage: () => "It failed.",
}))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
  localStorage.clear()
  server.listVideoMedia.mockReset()
})

const file = (id: string) => ({
  id,
  original_name: `${id}.jpg`,
  file_type: "image",
  file_size: 1000,
  url: `https://files.example/${id}.jpg`,
  playback_url: `https://files.example/${id}.jpg`,
  collection_ids: [],
})

async function mount() {
  const clip = { id: "clip", kind: "image", name: "Walk.jpg", url: "", mediaId: "used", startMs: 0, durationMs: 4000, trimStartMs: 0 } as unknown as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [clip] }] }), "Yonge Street walk")
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock: new PlaybackClock(),
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <StudioInspector onOpenPanel={() => undefined} />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  return store
}

const tabs = () => [...document.querySelectorAll<HTMLElement>("[role=tab]")]
const words = () => document.body.textContent ?? ""

describe("the right panel with no clip picked", () => {
  it("opens on Media, this video's files alone, and shows one in the player", async () => {
    server.listVideoMedia.mockResolvedValue({ media: [file("used"), file("added")], total: 2 })
    const store = await mount()
    expect(tabs().map((tab) => tab.textContent)).toEqual(["Media", "Summary"])
    expect(words()).not.toContain("Yonge Street walk")
    expect(server.listVideoMedia).toHaveBeenCalledWith(
      expect.objectContaining({ thisVideoOnly: true, scope: { type: "project", id: "project-1", videoId: "video-1" } })
    )
    expect(document.querySelectorAll("[aria-label='On the timeline']")).toHaveLength(1)
    const tile = document.querySelector<HTMLElement>("button[aria-label='added.jpg']")!
    await act(async () => tile.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })))
    expect(store.getSnapshot().previewMedia?.id).toBe("added")
  })

  it("keeps the video's cards on Summary, and gives way to a picked clip", async () => {
    server.listVideoMedia.mockResolvedValue({ media: [], total: 0 })
    const store = await mount()
    expect(words()).toContain("No media in this video yet.")
    await act(async () => tabs()[1].dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    expect(words()).toContain("The video's cards")
    await act(async () => store.dispatch({ type: "SELECT_CLIP", clipId: "clip" }))
    expect(tabs().filter((tab) => tab.textContent === "Media")).toHaveLength(0)
    expect(words()).toContain("Walk.jpg")
  })
})
