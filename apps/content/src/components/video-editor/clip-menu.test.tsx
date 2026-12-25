// @vitest-environment jsdom

import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { finishReveal, useRevealRequest, type RevealRequest } from "@/components/video-editor/media-reveal"

// The menu's file reaches the AI tools' server code through its imports; the
// menu itself only needs to be drawn, so the router and the server are stubs.
// The clip menu asks whether the Media panel is on screen, for Show in Media (Polish/14 Part 27).
vi.mock("@/lib/layout/wide-screen", () => ({ useWideScreen: () => true }))
vi.mock("@tanstack/react-router", () => ({
  useMatch: () => ({ loaderData: { user: { id: "user-1" } } }),
  // Make a Short opens the new video (shorts-from-a-walk.md).
  useNavigate: () => () => Promise.resolve(),
}))
// Two server files find their fonts and sounds beside themselves on disk,
// which a browser test cannot do.
vi.mock("@/server/video/stock-sound-files", () => ({
  STOCK_SOUND_MISSING_MESSAGE: "",
  requireStockSoundFile: () => "",
}))
// Make a Short's call, held open so a test can press twice while it runs (Polish/13 Part 12).
const short = vi.hoisted(() => ({ finish: null as null | (() => void), calls: 0 }))
vi.mock("@/lib/api/video/project-videos", async (original) => ({
  ...(await original<typeof import("@/lib/api/video/project-videos")>()),
  makeShort: () => {
    short.calls += 1
    return new Promise((resolve) => {
      short.finish = () => resolve({ id: "short-1", project_id: "project-1" })
    })
  },
}))
// Match others to this, held open so a test can look at the row while it runs (Features/18 Part 3).
const match = vi.hoisted(() => ({
  finish: null as null | ((answer: unknown) => void),
  asked: [] as { files: { mediaId: string }[] }[],
}))
vi.mock("@/lib/api/video/match-colour", () => ({
  matchFileColours: (input: { files: { mediaId: string }[] }) => {
    match.asked.push(input)
    return new Promise((resolve) => {
      match.finish = resolve
    })
  },
}))
const errors = vi.hoisted(() => ({ said: [] as string[] }))
vi.mock("@/lib/toast/error-toast", () => ({
  showErrorToast: (message: string) => errors.said.push(message),
  dismissErrorToast: () => undefined,
}))
vi.mock("@/server/video/text-font-files", () => ({
  FONT_MISSING_MESSAGE: "",
  requireTextFontFiles: () => ({}),
}))

import {
  createEditorStore,
  createInitialEditorState,
  EditorContext,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import { ClipContextMenu } from "@/components/video-editor/remake-clips"
import { PlaybackClock } from "@/lib/video/playback-clock"

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  document.body.innerHTML = ""
  root = null
  host = null
})

function caption(id: string, startMs: number): EditorClip {
  return {
    id,
    kind: "text",
    name: id,
    text: id,
    fontId: "inter",
    startMs,
    durationMs: 1000,
    trimStartMs: 0,
  } as EditorClip
}

function footage(id: string, startMs: number): EditorClip {
  return { id, kind: "video", name: id, mediaId: `media-${id}`, startMs, durationMs: 1000, trimStartMs: 0 } as EditorClip
}

/** Three clips on one lane, text unless said, the first two picked, each drawn with its menu. */
async function drawMenu({
  readOnly = false,
  aspect = "9:16" as "9:16" | "16:9",
  make = caption,
}: { readOnly?: boolean; aspect?: "9:16" | "16:9"; make?: (id: string, startMs: number) => EditorClip } = {}) {
  const clips = [make("one", 0), make("two", 1000), make("three", 2000)]
  const store = createEditorStore(
    createInitialEditorState({ aspect, tracks: [{ id: "lane", muted: false, clips }] }),
    "My Short"
  )
  store.dispatch({ type: "SELECT_CLIP", clipId: "one" })
  store.dispatch({ type: "SELECT_CLIP", clipId: "two", additive: true })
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
        {clips.map((clip) => (
          <ClipContextMenu key={clip.id} clip={clip} readOnly={readOnly}>
            <div data-chip={clip.id}>{clip.name}</div>
          </ClipContextMenu>
        ))}
      </EditorContext.Provider>
    )
  })
  return store
}

async function rightClick(clipId: string) {
  const chip = document.querySelector(`[data-chip="${clipId}"]`)!
  await act(async () => {
    chip.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 10, clientY: 10 }))
  })
}

function menuRows() {
  return [...document.querySelectorAll("[role=menuitem]")].map((row) => row.textContent?.trim())
}

async function choose(name: string) {
  const row = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find(
    (item) => item.textContent?.trim() === name
  )
  if (!row) throw new Error(`No menu row "${name}"`)
  await act(async () => {
    row.click()
  })
}

const laneIds = (store: ReturnType<typeof createEditorStore>) =>
  store.getSnapshot().state.tracks.flatMap((track) => track.clips.map((clip) => clip.id))

describe("Make a Short in the right-click menu (shorts-from-a-walk.md)", () => {
  it("is offered on a wide video's video clip", async () => {
    await drawMenu({ aspect: "16:9", make: footage })
    await rightClick("one")
    expect(menuRows()).toContain("Make a Short")
  })

  it("says why under the row when the picked clips run past 3 minutes, and makes nothing (Polish/13 Part 12)", async () => {
    short.calls = 0
    await drawMenu({ aspect: "16:9", make: (id, startMs) => ({ ...footage(id, startMs), durationMs: 200_000 }) })
    await rightClick("one")
    expect(document.querySelector("[role=menu]")?.textContent).toContain("A Short is at most 3 minutes.")
    await choose("Make a Short")
    expect(short.calls).toBe(0)
  })

  it("shows Making the Short… while it runs, and a second press makes no second Short (Polish/13 Part 12)", async () => {
    short.calls = 0
    await drawMenu({ aspect: "16:9", make: footage })
    await rightClick("one")
    await choose("Make a Short")
    expect(menuRows()).toContain("Making the Short…")
    await choose("Making the Short…")
    expect(short.calls).toBe(1)
    await act(async () => short.finish?.())
    expect(menuRows()).toContain("Make a Short")
  })

  it("is not offered on a tall video, or on a text clip", async () => {
    await drawMenu({ aspect: "9:16", make: footage })
    await rightClick("one")
    expect(menuRows()).not.toContain("Make a Short")
    act(() => root?.unmount())
    document.body.innerHTML = ""
    await drawMenu({ aspect: "16:9" })
    await rightClick("one")
    expect(menuRows()).not.toContain("Make a Short")
  })
})

describe("Match others to this (match-colour.md, Features/18 Part 3)", () => {
  const colours = (store: ReturnType<typeof createEditorStore>) =>
    store.getSnapshot().state.tracks[0].clips.map((clip) => [clip.warmth, clip.brightness, clip.look])
  const numbers = { brightness: 0.05, contrast: 1, saturation: 1, warmth: 0.2 }
  const menuOpen = () => document.querySelector("[role=menu]") !== null

  it("changes the other picked clips as one Undo step, says Matching… meanwhile, and closes the menu", async () => {
    match.asked = []
    const store = await drawMenu({ make: (id, startMs) => ({ ...footage(id, startMs), look: id === "one" ? "warm" : undefined }) })
    await rightClick("one")
    await choose("Match others to this")
    expect(menuRows()).toContain("Matching…")
    // The clip picked with it, not the third one.
    expect(match.asked.map((one) => one.files.map((file) => file.mediaId))).toEqual([["media-two"]])
    await choose("Matching…")
    expect(match.asked).toHaveLength(1)
    await act(async () => match.finish?.({ colours: { "media-two": numbers }, said: null }))
    await act(async () => new Promise((resolve) => setTimeout(resolve, 60)))
    expect(colours(store)).toEqual([
      [undefined, undefined, "warm"],
      [0.2, 0.05, "warm"],
      [undefined, undefined, undefined],
    ])
    expect(menuOpen()).toBe(false)
    act(() => store.dispatch({ type: "UNDO" }))
    expect(colours(store)[1]).toEqual([undefined, undefined, undefined])
  })

  it("gives another piece of the good clip's own file its numbers, with nothing to measure", async () => {
    match.asked = []
    const store = await drawMenu({
      make: (id, startMs) => ({ ...footage(id, startMs), mediaId: "one-file", ...(id === "three" ? { warmth: 0.4 } : {}) }),
    })
    // Not picked, so the whole track counts.
    await rightClick("three")
    await choose("Match others to this")
    await act(async () => new Promise((resolve) => setTimeout(resolve, 60)))
    expect(match.asked).toHaveLength(0)
    expect(colours(store).map(([warmth]) => warmth)).toEqual([0.4, 0.4, 0.4])
  })

  it("changes nothing and says which file stopped it", async () => {
    errors.said = []
    const store = await drawMenu({ make: footage })
    await rightClick("one")
    await choose("Match others to this")
    await act(async () => match.finish?.({ colours: null, said: '"DJI_0007.MP4" is still getting ready.' }))
    expect(errors.said).toEqual(['"DJI_0007.MP4" is still getting ready.'])
    expect(colours(store)[1]).toEqual([undefined, undefined, undefined])
    expect(menuRows()).toContain("Match others to this")
  })

  it("changes nothing when the good clip's own sliders moved meanwhile", async () => {
    errors.said = []
    const store = await drawMenu({ make: footage })
    await rightClick("one")
    await choose("Match others to this")
    act(() => store.dispatch({ type: "UPDATE_CLIP", clipId: "one", patch: { warmth: 0.1 } }))
    await act(async () => match.finish?.({ colours: { "media-two": numbers }, said: null }))
    expect(errors.said[0]).toContain("changed while")
    expect(colours(store)[1]).toEqual([undefined, undefined, undefined])
  })

  it("says so under the row when there is no other footage, and is not on text", async () => {
    match.asked = []
    await drawMenu({ make: (id, startMs) => (id === "one" ? footage(id, startMs) : caption(id, startMs)) })
    await rightClick("one")
    expect(document.querySelector("[role=menu]")?.textContent).toContain("No other footage to match.")
    await choose("Match others to this")
    expect(match.asked).toHaveLength(0)
    act(() => root?.unmount())
    document.body.innerHTML = ""
    await drawMenu()
    await rightClick("one")
    expect(menuRows()).not.toContain("Match others to this")
  })
})

describe("Show in Media on a clip (Polish/14 Part 27)", () => {
  it("asks the Media panel for the clip's file, and is not on a text clip", async () => {
    await drawMenu({ aspect: "16:9", make: footage })
    await rightClick("two")
    let asked: RevealRequest | null = null
    const Watch = () => {
      asked = useRevealRequest()
      return null
    }
    const host = document.createElement("div")
    document.body.append(host)
    const watcher = createRoot(host)
    await act(async () => watcher.render(<Watch />))
    await choose("Show in Media")
    expect(asked).toEqual({ mediaId: "media-two", type: "video" })
    act(() => {
      if (asked) finishReveal(asked)
      watcher.unmount()
    })

    act(() => root?.unmount())
    document.body.innerHTML = ""
    await drawMenu()
    await rightClick("one")
    expect(menuRows()).not.toContain("Show in Media")
  })
})

describe("the right-click menu on a text clip", () => {
  it("opens the app's menu with Copy, Paste, Duplicate and Delete first", async () => {
    await drawMenu()
    await rightClick("one")
    expect(menuRows().slice(0, 4)).toEqual(["Copy", "Paste at the playhead", "Duplicate", "Delete"])
  })

  it("deletes every picked clip when the clip is among them", async () => {
    const store = await drawMenu()
    await rightClick("two")
    await choose("Delete")
    expect(laneIds(store)).toEqual(["three"])
    store.dispatch({ type: "UNDO" })
    expect(laneIds(store)).toEqual(["one", "two", "three"])
  })

  it("deletes only that clip when it isn't picked", async () => {
    const store = await drawMenu()
    await rightClick("three")
    await choose("Delete")
    expect(laneIds(store)).toEqual(["one", "two"])
  })

  it("gives a read-only view's text clip no menu at all", async () => {
    await drawMenu({ readOnly: true })
    await rightClick("one")
    expect(menuRows()).toEqual([])
  })
})
