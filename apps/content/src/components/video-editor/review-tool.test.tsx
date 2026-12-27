// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { ReviewTool } from "@/components/video-editor/review-tool"
import { createEditorStore, createInitialEditorState, EditorContext, type EditorClip } from "@/components/video-editor/editor-store"
import { PlaybackClock } from "@/lib/video/playback-clock"

/**
 * Trim clips (review-list.md) on its real parts, with the server's scans,
 * scan requests and steadied copies stood in.
 */

const server = vi.hoisted(() => ({
  scans: {} as Record<string, unknown>,
  requestFails: false,
  windAsked: [] as string[],
  saved: null as unknown,
  steady: { status: "preparing" } as unknown,
}))
vi.mock("@/lib/api/video/walk-edit", () => ({
  loadWalkEditSettings: async () => {
    const { DEFAULT_WALK_EDIT_SETTINGS } = await import("@/lib/video/walk-edit-settings")
    return DEFAULT_WALK_EDIT_SETTINGS
  },
  saveWalkEditSettingsNow: async (settings: unknown) => {
    server.saved = settings
  },
  readWalkScans: async (ids: string[]) => Object.fromEntries(ids.map((id) => [id, server.scans[id] ?? { status: "none" }])),
  requestWalkScans: async (ids: string[], { wind = false } = {}) => {
    if (wind) server.windAsked.push(...ids)
    if (server.requestFails) throw new Error("The scan could not be started.")
  },
}))
vi.mock("@/lib/api/video/steady-copies", () => ({ requestSteadyCopy: async () => server.steady }))
vi.mock("@/lib/toast/error-toast", () => ({ showErrorToast: vi.fn(), dismissErrorToast: vi.fn() }))

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

let root: Root | null = null
let host: HTMLDivElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
})

const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

let files = 0
/** Each test gets its own file, because the scans are kept for the whole page. */
async function mount({ steady = false, choices = {} as Record<string, string>, mediaId = `media-${++files}` } = {}) {
  const walk = {
    id: "walk",
    kind: "video",
    name: "Walk.mp4",
    url: "https://files.example/walk.mp4",
    mediaId,
    startMs: 0,
    durationMs: 60_000,
    trimStartMs: 0,
    sourceDurationMs: 60_000,
    ...(steady ? { steady: true } : {}),
  } as EditorClip
  const state = createInitialEditorState({ aspect: "16:9", tracks: [{ id: "lane", muted: false, clips: [walk] }] })
  const store = createEditorStore({ ...state, marks: [{ id: "mark-1", startMs: 41_000, endMs: 47_000 }], reviewChoices: choices }, "Walk")
  const clock = new PlaybackClock()
  clock.setDuration(60_000)
  const runtime = {
    store,
    dispatch: store.dispatch,
    clock,
    projectId: "project-1",
    videoId: "video-1",
    saveNow: async () => undefined,
    setVideoName: () => undefined,
  }
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () =>
    root?.render(
      <TooltipProvider>
        <EditorContext.Provider value={runtime}>
          <ReviewTool back={{ label: "Back to Tools", onClick: () => undefined }} />
        </EditorContext.Provider>
      </TooltipProvider>
    )
  )
  await settle()
  return { mediaId, clock, store }
}

const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => (one.getAttribute("aria-label") ?? one.textContent?.trim()) === name
  ) as HTMLButtonElement | undefined

describe("Trim clips", () => {
  it("puts the playhead on the join after a Cut", async () => {
    const { clock } = await mount()
    await act(async () => clock.seek(44_000))
    await act(async () => button("Cut 0:41 to 0:47")!.click())
    expect(clock.getTime()).toBe(41_000)
  })

  it("keeps the playhead on its moment when the Cut is before it, and where it was when after", async () => {
    const later = await mount()
    await act(async () => later.clock.seek(50_000))
    await act(async () => button("Cut 0:41 to 0:47")!.click())
    expect(later.clock.getTime()).toBe(44_000)
    act(() => root?.unmount())
    document.body.innerHTML = ""
    const earlier = await mount()
    await act(async () => earlier.clock.seek(10_000))
    await act(async () => button("Cut 0:41 to 0:47")!.click())
    expect(earlier.clock.getTime()).toBe(10_000)
  })

  it("moves nothing when the window is locked", async () => {
    const { clock, store } = await mount()
    await act(async () => store.setLock("read-only"))
    await act(async () => clock.seek(44_000))
    await act(async () => button("Cut 0:41 to 0:47")!.click())
    expect(clock.getTime()).toBe(44_000)
  })

  it("counts the stretches as 'to check', and names each button with the stretch's times", async () => {
    await mount()
    expect(document.body.textContent).toContain("1 to check")
    expect(button("Play Marked, 0:41 to 0:47")).toBeDefined()
    expect(button("Cut 0:41 to 0:47")).toBeDefined()
    expect(button("Keep 0:41 to 0:47")).toBeDefined()
  })

  it("has a stretch's seconds on its picture, and its note under the list, outside what scrolls", async () => {
    await mount()
    const play = button("Play Marked, 0:41 to 0:47")!
    expect(play.querySelector("[aria-hidden]")!.textContent).toBe("6s")
    expect(play.textContent).toBe("6sMarked0:41–0:47")
    const note = [...document.querySelectorAll("p")].find((one) => one.textContent?.startsWith("Spots worth a look"))!
    expect(note.closest("[data-slot=scroll-area]")).toBeNull()
    expect(document.querySelector("li")!.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("shows one kind at a time, and goes back to All when that kind's last row goes", async () => {
    // A minute's scan with a still stretch from 0:20 to 0:28.
    const flat = (value: number) => Array.from({ length: 120 }, () => value)
    const change = flat(80)
    for (let i = 40; i < 56; i++) change[i] = 2
    server.scans[`media-${files + 1}`] = {
      status: "ready",
      metrics: { stepMs: 500, bright: flat(120), sharp: flat(200), spread: flat(50), change, jolt: flat(5), loud: [] },
    }
    await mount()
    const rows = () => document.querySelectorAll("li").length
    expect(button("All2")).toBeDefined()
    await act(async () => button("Marked1")!.click())
    expect(rows()).toBe(1)
    expect(button("Marked1")!.getAttribute("aria-pressed")).toBe("true")
    await act(async () => button("Keep 0:41 to 0:47")!.click())
    expect(button("Marked1")).toBeUndefined()
    expect(button("All1")!.getAttribute("aria-pressed")).toBe("true")
    expect(button("Play Still, 0:20 to 0:28")).toBeDefined()
  })

  it("keeps a row after Steady or Lower, marked as fixed, until Keep", async () => {
    // A minute's scan that jolts from 0:20 to 0:28 and is loud from 0:50 to 0:54.
    const flat = (value: number) => Array.from({ length: 120 }, () => value)
    const jolt = flat(5)
    for (let i = 40; i < 56; i++) jolt[i] = 90
    const loud = flat(-30)
    for (let i = 100; i < 108; i++) loud[i] = -2
    server.scans[`media-${files + 1}`] = {
      status: "ready",
      metrics: { stepMs: 500, bright: flat(120), sharp: flat(200), spread: flat(50), change: flat(80), jolt, loud },
    }
    await mount()
    const row = (kind: string) => [...document.querySelectorAll("li")].find((one) => one.textContent?.includes(kind))
    const press = async (kind: string, name: string) => {
      const found = [...row(kind)!.querySelectorAll("button")].find((one) => one.getAttribute("aria-label")?.startsWith(name))
      await act(async () => found!.click())
    }
    expect(document.body.textContent).toContain("3 to check")

    server.steady = { status: "ready", url: "https://files.example/steady.mp4", fromMs: null, toMs: null }
    try {
      await press("Shaky", "Steady")
      expect(row("Shaky")!.textContent).toContain("Steadying")
      expect(document.body.textContent).toContain("2 to check")
      await act(async () => new Promise((resolve) => setTimeout(resolve, 1_100)))
      expect(row("Shaky")!.textContent).toContain("Steadied")
      await press("Shaky", "Turn Steady off")
      expect(row("Shaky")!.textContent).not.toContain("Stead")
      expect(document.body.textContent).toContain("3 to check")
      await press("Shaky", "Steady")
    } finally {
      server.steady = { status: "preparing" }
    }

    await press("Loud", "Lower")
    expect(row("Loud")!.textContent).toContain("Lowered")
    await press("Loud", "Full volume")
    expect(row("Loud")!.textContent).not.toContain("Lowered")

    await press("Shaky", "Keep")
    expect(row("Shaky")).toBeUndefined()
  })

  it("puts Scan back when the scan request fails, rather than saying Scanning beside the error", async () => {
    server.requestFails = true
    try {
      await mount()
      const scan = button("Scan")
      expect(scan).toBeDefined()
      await act(async () => scan!.click())
      await settle()
      expect(document.body.textContent).not.toContain("Scanning")
      expect(button("Scan")).toBeDefined()
    } finally {
      server.requestFails = false
    }
  })

  it("scans a file from before the Windy finder again by itself, once, and on the next open when that fails", async () => {
    const flat = (value: number) => Array.from({ length: 120 }, () => value)
    server.scans[`media-${files + 1}`] = {
      status: "ready",
      metrics: { stepMs: 500, bright: flat(120), sharp: flat(200), spread: flat(50), change: flat(80), jolt: flat(5), loud: flat(-30), tone: flat(0) },
    }
    server.requestFails = true
    const { mediaId } = await mount()
    await settle()
    server.requestFails = false
    const asked = () => server.windAsked.filter((id) => id === mediaId).length
    expect(asked()).toBe(1)
    for (const asks of [2, 2]) {
      act(() => root!.unmount())
      await mount({ mediaId })
      await settle()
      expect(asked()).toBe(asks)
    }
  })

  it("lowers the wind on a Windy row, marks it, and takes it back", async () => {
    const flat = (value: number) => Array.from({ length: 120 }, () => value)
    const gust = (inside: number, outside: number) => flat(0).map((_, step) => (step >= 40 && step < 58 ? inside : outside))
    server.scans[`media-${files + 1}`] = {
      status: "ready",
      metrics: { stepMs: 500, bright: flat(120), sharp: flat(200), spread: flat(50), change: flat(80), jolt: flat(5), loud: gust(-14, -30), low: gust(95, 20) },
    }
    await mount()
    expect(document.body.textContent).toContain("2 to check")
    await act(async () => button("Lower wind 0:20 to 0:29")!.click())
    expect(document.body.textContent).toContain("Wind lowered")
    expect(document.body.textContent).toContain("1 to check")
    await act(async () => button("Wind back 0:20 to 0:29")!.click())
    expect(document.body.textContent).not.toContain("Wind lowered")
  })

  it("offers a stricter level after 8 Keeps of 10, saves it for every video, and Not now puts it off", async () => {
    await mount({ choices: { shaky: "kkkkkkkkcc" } })
    expect(document.body.textContent).toContain("You kept 8 of the last 10 Shaky finds. This changes Shaky for every video.")
    await act(async () => button("Not now")!.click())
    expect(document.body.textContent).not.toContain("You kept")
    expect(server.saved).toBeNull()
    act(() => root?.unmount())
    await mount({ choices: { shaky: "kkkkkkkkcc" } })
    await act(async () => button("List only the worst")!.click())
    await settle()
    expect(server.saved).toMatchObject({ finders: { shaky: { on: true, level: "low" }, loud: { on: true, level: "medium" } } })
    expect(document.body.textContent).not.toContain("You kept")
  })

  it("says why a file could not be scanned in a sentence of its own", async () => {
    const mediaId = `media-${files + 1}`
    server.scans[mediaId] = { status: "failed", error: "The scan could not read this file" }
    await mount()
    expect(document.body.textContent).toContain("Walk.mp4 could not be scanned. The scan could not read this file.")
  })

  it("says a steadied copy is being made, and why one failed with Try again", async () => {
    await mount({ steady: true })
    expect(document.body.textContent).toContain("Steadying 0:00 to 1:00. It plays as shot until the copy is ready.")
    act(() => root?.unmount())

    server.steady = { status: "failed", error: "Wait until the copies are ready." }
    try {
      await mount({ steady: true })
      // The copy is asked for once its clip has stopped changing for a second.
      await act(async () => new Promise((resolve) => setTimeout(resolve, 1_100)))
      expect(document.body.textContent).toContain(
        "The steadied copy of 0:00 to 1:00 could not be made. Wait until the copies are ready. It plays as shot."
      )
      expect(button("Try again")).toBeDefined()
    } finally {
      server.steady = { status: "preparing" }
    }
  })
})
