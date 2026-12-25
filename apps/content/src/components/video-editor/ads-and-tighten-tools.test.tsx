// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import { AdInspectorCard } from "@/components/video-editor/ad-inspector-card"
import { AdsPanel } from "@/components/video-editor/studio-ads-panel"
import { TightenTool } from "@/components/video-editor/tighten-tool"
import { adsOf } from "@/lib/video/ads"
import { useEditorSelector } from "@/components/video-editor/editor-store"
import { showErrorToast } from "@/lib/toast/error-toast"
import { PlaybackClock } from "@/lib/video/playback-clock"

/** Tools → Ads (ads.md) and Tools → Tighten (tools-panel.md) on their real parts, with the server stood in. */

const server = vi.hoisted(() => ({ findJumpCuts: vi.fn(), saveAdPaid: vi.fn() }))
vi.mock("@/lib/api/video/ads", () => {
  const ad = (id: string, name: string) => ({ id, kind: "text", name, text: name, look: null, media: null, read: null, paid: false })
  return {
    loadAdsShelf: async () => ({
      ads: [ad("one", "First ad"), ad("two", "Second ad")],
      looks: [],
      rules: { noAdsUnderMinutes: 1, oneAdUpToMinutes: 8, oneEveryMinutes: 4, limitPercent: 15 },
    }),
    getAdsErrorMessage: () => "It failed.",
    saveAdPaid: server.saveAdPaid,
  }
})
vi.mock("@/lib/api/video/ai-tools", () => ({
  loadAiToolsAvailability: async () => ({ writer: null }),
  findJumpCuts: server.findJumpCuts,
  getAiToolErrorMessage: () => "It failed.",
}))
vi.mock("@/components/media/media-picker", () => ({ MediaPicker: () => null }))
vi.mock("@/components/video-editor/ad-read-dialog", () => ({ AdReadDialog: () => null }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  // Radix Select measures and scrolls; jsdom has neither.
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.releasePointerCapture = () => undefined
})

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  document.body.innerHTML = ""
  localStorage.clear()
  server.findJumpCuts.mockReset()
})

async function mount(tool: React.ReactNode) {
  const walk = {
    id: "walk",
    kind: "video",
    name: "Walk.mp4",
    url: "https://files.example/walk.mp4",
    mediaId: "media-1",
    startMs: 0,
    durationMs: 720_000,
    trimStartMs: 0,
    sourceDurationMs: 720_000,
  } as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [walk] }] }), "Walk")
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
        <EditorContext.Provider value={runtime}>{tool}</EditorContext.Provider>
      </TooltipProvider>
    )
  )
  return { tracks: () => store.getSnapshot().state.tracks }
}

const back = { label: "Back to Tools", onClick: () => undefined }
const buttons = (name: string) =>
  [...document.querySelectorAll("button")].filter((one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === name)
const press = (name: string) => act(async () => buttons(name)[0].click())

describe("Tools → Ads", () => {
  it("opens on the first ad's placing options, and moves them to the ad pressed", async () => {
    await mount(<AdsPanel back={back} />)
    expect(buttons("Add an ad")).toHaveLength(1)
    expect(buttons("Place ads")).toHaveLength(1)
    expect(buttons("Place First ad")[0].getAttribute("aria-expanded")).toBe("true")
    await press("Place Second ad")
    expect(buttons("Place First ad")[0].getAttribute("aria-expanded")).toBe("false")
    expect(buttons("Place ads")[0].closest("li")!.textContent).toContain("Second ad")
    await press("Place Second ad")
    expect(buttons("Place ads")).toHaveLength(0)
  })

  it("places as many as the stepper says, and adds them up", async () => {
    const { tracks } = await mount(<AdsPanel back={back} />)
    const box = document.querySelector<HTMLInputElement>("#ads-count")!
    expect(box.value).toBe("3")
    await press("One ad fewer")
    expect(box.value).toBe("2")
    expect(document.body.textContent).toContain("None placed yet.")
    await press("Place ads")
    expect(adsOf(tracks())).toHaveLength(2)
    expect(document.body.textContent).toContain("2 ads placed · 16s of ads · 12:00 video")
    await press("Take every ad off")
    expect(adsOf(tracks())).toHaveLength(0)
    for (let i = 0; i < 4; i++) await press("One ad fewer")
    expect(box.value).toBe("0")
  })

  it("puts one ad at the very start from the same picker", async () => {
    const { tracks } = await mount(<AdsPanel back={back} />)
    const where = document.querySelector<HTMLElement>("[aria-label=Where]")!
    act(() => {
      where.focus()
      where.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
    })
    const start = [...document.querySelectorAll<HTMLElement>("[role=option]")].find((one) => one.textContent === "At the start")!
    act(() => {
      start.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "mouse" }))
      start.click()
    })
    await press("Place ad")
    expect(adsOf(tracks()).map(({ clip }) => clip.startMs)).toEqual([0])
  })
})

/** The Ad card of the video's first ad, as the right-hand panel draws it. */
function FirstAdCard() {
  const tracks = useEditorSelector((state) => state.tracks)
  const first = adsOf(tracks)[0]
  return first ? <AdInspectorCard clip={first.clip as EditorClip} /> : null
}

describe("the Paid tick on an ad (Features 18, Part 6)", () => {
  const tick = (id: string) => document.getElementById(id) as HTMLButtonElement
  const paid = (tracks: Parameters<typeof adsOf>[0]) => adsOf(tracks).map(({ clip }) => clip.ad.paid === true)

  it("marks the ads already placed from it, shows on the Ad card, and goes on the next one placed", async () => {
    server.saveAdPaid.mockResolvedValue(undefined)
    const { tracks } = await mount(
      <>
        <AdsPanel back={back} />
        <FirstAdCard />
      </>
    )
    await press("Place ads")
    expect(paid(tracks())).toEqual([false, false, false])
    expect(tick("ad-paid").getAttribute("aria-checked")).toBe("false")
    await act(async () => tick("ad-paid-one").click())
    expect(server.saveAdPaid).toHaveBeenCalledWith("one", true)
    expect(paid(tracks())).toEqual([true, true, true])
    expect(tick("ad-paid").getAttribute("aria-checked")).toBe("true")
    // The card's own tick is about that one ad.
    await act(async () => tick("ad-paid").click())
    expect(paid(tracks())).toEqual([false, true, true])
    await press("Place ads")
    expect(paid(tracks())).toEqual([true, true, true])
  })

  it("goes back off when it could not be kept, and leaves the video alone", async () => {
    server.saveAdPaid.mockRejectedValue(new Error("down"))
    const { tracks } = await mount(<AdsPanel back={back} />)
    await press("Place ads")
    await act(async () => tick("ad-paid-one").click())
    expect(tick("ad-paid-one").getAttribute("aria-checked")).toBe("false")
    expect(paid(tracks())).toEqual([false, false, false])
    expect(showErrorToast).toHaveBeenCalledWith("It failed.")
  })
})

describe("Tools → Tighten", () => {
  const cut = (id: string, atMs: number) => ({
    id,
    clipStartMs: atMs,
    clipEndMs: atMs + 1_000,
    timelineStartMs: atMs,
    timelineEndMs: atMs + 1_000,
    reason: "Pause",
    confidence: "high",
    removedDurationMs: 1_000,
  })
  const tool = (onDone = () => undefined) => (
    <TightenTool back={back} shown onDone={onDone} onRunning={() => undefined} canUseWords={false} available={null} />
  )
  const tab = (name: string) => [...document.querySelectorAll<HTMLElement>("[role=tab]")].find((one) => one.textContent === name)!

  it("names the clip, and its one step makes the cuts straight away", async () => {
    server.findJumpCuts.mockResolvedValue({ suggestions: [cut("a", 10_000)] })
    const onDone = vi.fn()
    const { tracks } = await mount(tool(onDone))
    expect(document.body.textContent).toContain("Walk.mp4")
    expect(document.body.textContent).toContain("Undo puts it back")
    await press("Tighten it")
    expect(tracks()[0].clips).toHaveLength(2)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it("stays and says so when Just do it finds nothing", async () => {
    server.findJumpCuts.mockResolvedValue({ suggestions: [] })
    const onDone = vi.fn()
    await mount(tool(onDone))
    await press("Tighten it")
    expect(onDone).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Nothing to cut")
  })

  it("turns the step into Make cuts once there are cuts to pick over", async () => {
    server.findJumpCuts.mockResolvedValue({ suggestions: [cut("a", 10_000), cut("b", 20_000)] })
    const { tracks } = await mount(tool())
    await act(async () => tab("Show me first").dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })))
    await press("Look through it")
    expect(buttons("Look through it")).toHaveLength(0)
    expect(document.body.textContent).toContain("2 cuts found")
    await press("Cut Pause at 0:10")
    await press("Make 1 cut")
    expect(tracks()[0].clips.map((clip) => clip.durationMs)).toEqual([20_000, 699_000])
  })
})
