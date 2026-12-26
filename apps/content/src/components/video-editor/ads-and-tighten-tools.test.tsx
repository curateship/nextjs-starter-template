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
import { ProjectSettingsContext, type ProjectSettingsValue } from "@/components/video-editor/project-settings-context"
import type { Subtitle } from "@/lib/video/subtitles"

/** Tools → Ads (ads.md) and Tools → Tighten (tools-panel.md) on their real parts, with the server stood in. */

const server = vi.hoisted(() => ({ findJumpCuts: vi.fn(), saveAdPaid: vi.fn(), readIntroOutroLengths: vi.fn() }))
vi.mock("@/lib/api/video/project-videos", () => ({ readIntroOutroLengths: server.readIntroOutroLengths }))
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
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn(), useErrorToast: () => undefined }))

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

let videos = 0
async function mount(
  tool: React.ReactNode,
  { minutes = 12, subtitles, around = { introMs: 0, outroMs: 0 } }: { minutes?: number; subtitles?: Subtitle[]; around?: { introMs: number; outroMs: number } | Error } = {}
) {
  if (around instanceof Error) server.readIntroOutroLengths.mockRejectedValue(around)
  else server.readIntroOutroLengths.mockResolvedValue(around)
  const walk = {
    id: "walk",
    kind: "video",
    name: "Walk.mp4",
    url: "https://files.example/walk.mp4",
    mediaId: "media-1",
    startMs: 0,
    durationMs: minutes * 60_000,
    trimStartMs: 0,
    sourceDurationMs: minutes * 60_000,
  } as EditorClip
  const store = createEditorStore(createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [walk] }], subtitles }), "Walk")
  const clock = new PlaybackClock()
  clock.setDuration(minutes * 60_000)
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock,
    projectId: "project-1",
    // A new one each time: the intro's and outro's lengths are read once per video.
    videoId: `video-${(videos += 1)}`,
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <ProjectSettingsContext.Provider value={{ project: { intro_media_id: null, outro_media_id: null }, isShort: false } as ProjectSettingsValue}>
          <EditorContext.Provider value={runtime}>{tool}</EditorContext.Provider>
        </ProjectSettingsContext.Provider>
      </TooltipProvider>
    )
  )
  return { tracks: () => store.getSnapshot().state.tracks, store, clock }
}

const back = { label: "Back to Tools", onClick: () => undefined }
const buttons = (name: string) =>
  [...document.querySelectorAll("button")].filter((one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === name)
const press = (name: string) => act(async () => buttons(name)[0].click())

/** The rows of the This video card's list, as read: "Ad 1First ad3:00 to 3:08, 8s". */
const placed = () => [...document.querySelectorAll("[aria-label='The ads in this video'] > li")].map((row) => row.textContent)
/** The numbers over the bar. jsdom draws nothing, so the bar is 0 wide there unless a test says how wide. */
const numbers = () => [...document.querySelectorAll("[data-ad-number]")].map((one) => one.getAttribute("data-ad-number"))

/** Opens a picker or menu by its button and clicks one of its choices. */
async function choose(opener: HTMLElement, choice: string) {
  await act(async () => {
    opener.focus()
    opener.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))
  })
  const one = [...document.querySelectorAll<HTMLElement>("[role=option], [role=menuitem]")].find((each) => each.textContent === choice)!
  await act(async () => {
    one.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "mouse" }))
    one.click()
  })
}
const where = (name: string) => document.querySelector<HTMLElement>(`[aria-label="Where ${name} goes"]`)!

describe("Tools → Ads", () => {
  it("gives every ad on the shelf its own Paid, place and Place ads, with how long it plays", async () => {
    await mount(<AdsPanel back={back} />)
    expect(buttons("Add an ad")).toHaveLength(1)
    const rows = [...where("First ad").closest("ul")!.children]
    expect(rows.map((row) => row.querySelector(".text-muted-foreground.text-xs")!.textContent)).toEqual(["Text ad, 8s", "Text ad, 8s"])
    for (const name of ["First ad", "Second ad"]) expect(buttons(`Place ads: ${name}`)).toHaveLength(1)
    expect(document.querySelectorAll("[id^=ad-paid-]")).toHaveLength(2)
  })

  it("places as many as the stepper says, lists them, and adds them up", async () => {
    const { tracks } = await mount(<AdsPanel back={back} />)
    const box = document.querySelector<HTMLInputElement>("#ads-count")!
    expect(box.value).toBe("3")
    expect(document.body.textContent).toContain("Settings suggests 3")
    await press("One ad fewer")
    expect(box.value).toBe("2")
    expect(document.body.textContent).toContain("None placed yet.")
    await press("Place ads: First ad")
    expect(adsOf(tracks())).toHaveLength(2)
    expect(placed()).toEqual(["Ad 1First ad4:00 to 4:08, 8s", "Ad 2First ad8:00 to 8:08, 8s"])
    expect(document.body.textContent).toContain("16s of ads in 12:00")
    await press("Take every ad off")
    expect(adsOf(tracks())).toHaveLength(0)
    for (let i = 0; i < 4; i++) await press("One ad fewer")
    expect(box.value).toBe("0")
  })

  it("keeps where each ad goes to itself", async () => {
    const { tracks } = await mount(<AdsPanel back={back} />)
    await choose(where("Second ad"), "At the start")
    expect(where("First ad").textContent).toBe("Equal parts")
    expect(buttons("Place ads: First ad")).toHaveLength(1)
    await press("Place ad: Second ad")
    expect(adsOf(tracks()).map(({ clip }) => [clip.name, clip.startMs])).toEqual([["Second ad", 0]])
  })

  it("goes to an ad clicked in the list, and takes one off with its ×", async () => {
    const { tracks, store, clock } = await mount(<AdsPanel back={back} />)
    await press("Place ads: First ad")
    await act(async () => document.querySelectorAll<HTMLElement>("[aria-label='The ads in this video'] [aria-pressed]")[1].click())
    expect(clock.getTime()).toBe(adsOf(tracks())[1].clip.startMs)
    expect(store.getSnapshot().state.selectedClipId).toBe(adsOf(tracks())[1].clip.id)
    await press("Take ad 2, First ad, off")
    expect(adsOf(tracks())).toHaveLength(2)
    expect(store.getSnapshot().state.selectedClipId).toBeNull()
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(adsOf(tracks())).toHaveLength(3)
  })

  it("swaps every ad from one shelf ad for another, from the ad clicked in the list", async () => {
    const { tracks } = await mount(<AdsPanel back={back} />)
    await press("Place ads: First ad")
    expect(buttons("Swap")).toHaveLength(0)
    await act(async () => document.querySelector<HTMLElement>("[aria-label='The ads in this video'] [aria-pressed]")!.click())
    await choose(buttons("Swap")[0], "Second ad")
    expect(adsOf(tracks()).map(({ clip }) => clip.name)).toEqual(["Second ad", "Second ad", "Second ad"])
  })

  it("says there are too many, with what Settings allows and what this video has", async () => {
    await mount(<AdsPanel back={back} />, { minutes: 1 })
    await choose(where("First ad"), "At the start")
    await press("Place ad: First ad")
    expect(document.body.textContent).not.toContain("Too many ads.")
    await press("Place ad: First ad")
    // 16 seconds in 60 is 26.7 in every 100.
    expect(document.body.textContent).toContain("Too many ads. Settings allows 15 out of every 100 seconds, and this video has 27.")
  })

  it("leaves out a number with no room beside the one before, and lists every ad", async () => {
    const wide = vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100)
    try {
      await mount(<AdsPanel back={back} />)
      for (let i = 0; i < 3; i++) await press("One ad more")
      await press("Place ads: First ad")
      // Six ads are about 14 pixels apart on 100.
      expect(numbers()).toEqual(["1", "3", "5"])
      expect(placed()).toHaveLength(6)
    } finally {
      wide.mockRestore()
    }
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
    await press("Place ads: First ad")
    expect(paid(tracks())).toEqual([false, false, false])
    expect(tick("ad-paid").getAttribute("aria-checked")).toBe("false")
    await act(async () => tick("ad-paid-one").click())
    expect(server.saveAdPaid).toHaveBeenCalledWith("one", true)
    expect(paid(tracks())).toEqual([true, true, true])
    expect(tick("ad-paid").getAttribute("aria-checked")).toBe("true")
    // The card's own tick is about that one ad.
    await act(async () => tick("ad-paid").click())
    expect(paid(tracks())).toEqual([false, true, true])
    await press("Place ads: First ad")
    expect(paid(tracks())).toEqual([true, true, true])
  })

  it("goes back off when it could not be kept, and leaves the video alone", async () => {
    server.saveAdPaid.mockRejectedValue(new Error("down"))
    const { tracks } = await mount(<AdsPanel back={back} />)
    await press("Place ads: First ad")
    await act(async () => tick("ad-paid-one").click())
    expect(tick("ad-paid-one").getAttribute("aria-checked")).toBe("false")
    expect(paid(tracks())).toEqual([false, false, false])
    expect(showErrorToast).toHaveBeenCalledWith("It failed.")
  })
})

describe("Tools → Ads → YouTube ad breaks", () => {
  const place = (atMs: number, name: string): Subtitle => ({ id: name, startMs: atMs, endMs: atMs + 4_000, text: `📍 ${name}` })
  const card = () => [...document.querySelectorAll("h2")].find((one) => one.textContent === "YouTube ad breaks")!.closest("[data-slot=card]")!

  it("lists each break with why it is there, counting the intro, and a click moves the playhead there", async () => {
    const { clock } = await mount(<AdsPanel back={back} />, { minutes: 20, subtitles: [place(500_000, "Chinatown")], around: { introMs: 5_300, outroMs: 0 } })
    expect(card().textContent).toContain("8:25Before Chinatown")
    expect(card().textContent).toContain("16:00No subtitle on screen")
    expect(card().textContent).toContain("Counts your 5.3 second intro.")
    await press("Move the playhead to 8:25")
    expect(clock.getTime()).toBe(505_000 - 5_300)
  })

  it("copies one time, or all of them", async () => {
    const copied: string[] = []
    Object.assign(navigator, { clipboard: { writeText: async (words: string) => void copied.push(words) } })
    await mount(<AdsPanel back={back} />, { minutes: 20 })
    await press("Copy 16:00")
    await press("Copy all times")
    expect(copied).toEqual(["16:00", "8:00, 16:00"])
    expect(buttons("Copy ad break times")).toHaveLength(0)
  })

  it("changes how often with − and + or by typing, as one undo step each, and keeps it with the video", async () => {
    const { store } = await mount(<AdsPanel back={back} />, { minutes: 20 })
    const minutes = () => store.getSnapshot().state.adBreakMinutes
    await press("One minute less")
    expect(minutes()).toBe(7)
    expect(card().textContent).toContain("One every 7 minutes")
    const box = document.querySelector<HTMLInputElement>("#ad-break-minutes")!
    const type = async (words: string) =>
      act(async () => {
        box.focus()
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, words)
        box.dispatchEvent(new Event("input", { bubbles: true }))
        box.blur()
      })
    await type("1")
    expect(minutes()).toBe(3)
    await type("words")
    expect([minutes(), box.value]).toEqual([3, "3"])
    await act(async () => store.dispatch({ type: "UNDO" }))
    expect(minutes()).toBe(7)
  })

  it("says why there are none: a short video, and lengths that can't be read, with Try again", async () => {
    await mount(<AdsPanel back={back} />, { minutes: 5 })
    expect(card().textContent).toContain("YouTube only allows ad breaks in videos 8 minutes or longer.")
    act(() => root?.unmount())
    document.body.innerHTML = ""
    await mount(<AdsPanel back={back} />, { minutes: 20, around: new Error("no") })
    expect(card().textContent).toContain("could not be read, so these times would be wrong.")
    expect(buttons("Copy all times")).toHaveLength(0)
    server.readIntroOutroLengths.mockResolvedValue({ introMs: 0, outroMs: 0 })
    await act(async () => [...card().querySelectorAll("button")].find((one) => /again/i.test(one.textContent ?? ""))!.click())
    expect(buttons("Copy all times")).toHaveLength(1)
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
