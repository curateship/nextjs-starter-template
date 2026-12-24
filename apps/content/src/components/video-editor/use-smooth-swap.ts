import * as React from "react"

import type { EditorClip } from "@/components/video-editor/editor-store"
import type { PlaybackClock } from "@/lib/video/playback-clock"
import { smoothSwapPlan, type SmoothCopies, type WarmPlayer } from "@/lib/video/smooth-swap"

/** Further apart than this, in seconds, and the waiting player is moved to the spot on screen again. */
const SAME_SPOT_S = 0.05

/**
 * Swaps the preview onto smooth copies as they are made (smooth-swap.ts).
 * Returns the players to load hidden, and what each tells it as it loads.
 */
export function useSmoothSwap({
  clips,
  ready,
  swapped,
  onSwap,
  players,
  playerRefs,
  clock,
}: {
  clips: EditorClip[]
  ready: SmoothCopies
  swapped: SmoothCopies
  onSwap: React.Dispatch<React.SetStateAction<SmoothCopies>>
  players: ReadonlyMap<string, { clip: EditorClip }>
  playerRefs: React.RefObject<Map<string, HTMLVideoElement>>
  clock: PlaybackClock
}) {
  const playing = React.useSyncExternalStore(clock.subscribe, () => clock.playing, () => false)
  const { now, warm } = React.useMemo(
    () => smoothSwapPlan({ clips, ready, swapped, players, playing }),
    [clips, ready, swapped, players, playing]
  )
  // The hidden players already sitting on the spot on screen.
  const inPlace = React.useRef(new Set<string>())

  const swap = React.useCallback(
    (mediaIds: string[]) =>
      onSwap((before) => {
        const next = new Map(before)
        for (const id of mediaIds) next.set(id, ready.get(id)!)
        return next
      }),
    [onSwap, ready]
  )

  React.useEffect(() => {
    if (now.length) swap(now)
  }, [now, swap])

  React.useEffect(() => {
    const keys = new Set(warm.map((player) => player.key))
    for (const key of inPlace.current) if (!keys.has(key)) inPlace.current.delete(key)
  }, [warm])

  function goToSpot(player: WarmPlayer) {
    const next = playerRefs.current.get(player.key)
    const shown = playerRefs.current.get(player.fromKey)
    if (next && shown) next.currentTime = shown.currentTime
  }

  function onSeeked(player: WarmPlayer) {
    const next = playerRefs.current.get(player.key)
    const shown = playerRefs.current.get(player.fromKey)
    if (!next || !shown || clock.playing) return
    // The playhead moved while it was loading.
    if (Math.abs(next.currentTime - shown.currentTime) > SAME_SPOT_S) return goToSpot(player)
    inPlace.current.add(player.key)
    if (warm.every((other) => other.mediaId !== player.mediaId || inPlace.current.has(other.key))) swap([player.mediaId])
  }

  return { warm, goToSpot, onSeeked }
}
