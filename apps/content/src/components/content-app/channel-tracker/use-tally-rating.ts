import * as React from "react"

import { loadTallyRatingMode } from "@/lib/api/content-app/channel-tracker"
import type { TallyRatingMode } from "@/lib/content-app/channel-tracker/tally"

/**
 * The Rating setting (Settings → YouTube → YT Channel Tracker), read from the
 * server once per page and held, so the channels list and the settings card
 * agree and a pick on the settings card shows on the list at once. Views for
 * the effort stands in until the read lands, or when it fails: it is where the
 * setting starts.
 */

let held: TallyRatingMode | null = null
let reading: Promise<TallyRatingMode> | null = null
const listeners = new Set<() => void>()

export function heldTallyRating() {
  return held
}

export function holdTallyRating(mode: TallyRatingMode) {
  held = mode
  listeners.forEach((listener) => listener())
}

/** Reads the setting once per page, for the settings card; the held copy when there is one. */
export function readTallyRating(): Promise<TallyRatingMode> {
  if (held) return Promise.resolve(held)
  reading ??= loadTallyRatingMode()
    .then((mode) => {
      holdTallyRating(mode)
      return mode
    })
    .catch((error: unknown) => {
      reading = null
      throw error
    })
  return reading
}

export function useTallyRating(): TallyRatingMode {
  const [mode, setMode] = React.useState<TallyRatingMode>(held ?? "effort")
  React.useEffect(() => {
    const listener = () => setMode(held ?? "effort")
    listeners.add(listener)
    if (held) listener()
    else void readTallyRating().catch(() => {})
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return mode
}
