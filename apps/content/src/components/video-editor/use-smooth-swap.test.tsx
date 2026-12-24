// @vitest-environment jsdom

import { act } from "react"
import * as React from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it } from "vitest"

import type { EditorClip } from "@/components/video-editor/editor-store"
import { useSmoothSwap } from "@/components/video-editor/use-smooth-swap"
import { PlaybackClock } from "@/lib/video/playback-clock"
import type { SmoothCopies } from "@/lib/video/smooth-swap"

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const ORIGINAL = "original.mov"
const SMOOTH = "/video/proxies/u/walk/1.mp4"
const shown: EditorClip = { id: "a", kind: "video", name: "a", mediaId: "walk", url: ORIGINAL, startMs: 0, durationMs: 10_000, trimStartMs: 0 }
const CLIPS = [shown]
const PLAYERS = new Map([[ORIGINAL, { clip: shown }]])

let root: Root | null = null
afterEach(() => act(() => root?.unmount()))

/** The hook with stand-in players, each only a time. */
async function mount(clock: PlaybackClock) {
  const refs = { current: new Map([[ORIGINAL, { currentTime: 4 }], [SMOOTH, { currentTime: 0 }]]) } as unknown as React.RefObject<Map<string, HTMLVideoElement>>
  const seen = { swapped: new Map() as SmoothCopies, hook: null as ReturnType<typeof useSmoothSwap> | null, refs }
  const ready = new Map([["walk", SMOOTH]])
  function Probe() {
    const [swapped, onSwap] = React.useState<SmoothCopies>(() => new Map())
    const hook = useSmoothSwap({ clips: CLIPS, ready, swapped, onSwap, players: PLAYERS, playerRefs: refs, clock })
    React.useEffect(() => {
      seen.swapped = swapped
      seen.hook = hook
    })
    return null
  }
  root = createRoot(document.createElement("div"))
  await act(async () => root!.render(<Probe />))
  return seen
}

describe("swapping what is on screen", () => {
  it("waits for the pause, loads the copy at the same spot, and only then takes over", async () => {
    const clock = new PlaybackClock()
    clock.setDuration(10_000)
    clock.play()
    const seen = await mount(clock)
    expect(seen.hook!.warm).toEqual([])
    expect(seen.swapped.size).toBe(0)

    await act(async () => clock.pause())
    const [player] = seen.hook!.warm
    expect(player.url).toBe(SMOOTH)
    // Loaded, but not at the spot yet: the original stays on screen.
    seen.hook!.goToSpot(player)
    expect(seen.refs.current.get(SMOOTH)!.currentTime).toBe(4)
    expect(seen.swapped.size).toBe(0)

    // The playhead moved while it loaded, so it moves too rather than jumping the picture.
    seen.refs.current.get(ORIGINAL)!.currentTime = 7
    await act(async () => seen.hook!.onSeeked(player))
    expect(seen.swapped.size).toBe(0)
    expect(seen.refs.current.get(SMOOTH)!.currentTime).toBe(7)
    await act(async () => seen.hook!.onSeeked(player))
    expect(seen.swapped.get("walk")).toBe(SMOOTH)
    expect(seen.hook!.warm).toEqual([])
  })
})
