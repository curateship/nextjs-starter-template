import * as React from "react"

import { loadSubtitleCheck } from "@/lib/api/video/subtitles"
import { DEFAULT_SUBTITLE_CHECK, type SubtitleCheck } from "@/lib/video/subtitle-check"

/**
 * The subtitle check's numbers (Settings → Subtitles), read from the server
 * once per page and held, so the Subtitles tab and the settings page agree and a change on the settings page shows at once. The
 * starting numbers stand in until the read lands, or when it fails, since
 * the check only warns.
 */

let held: SubtitleCheck | null = null
let reading: Promise<SubtitleCheck> | null = null
const listeners = new Set<() => void>()

export function heldSubtitleCheck() {
  return held
}

export function holdSubtitleCheck(check: SubtitleCheck) {
  held = check
  listeners.forEach((listener) => listener())
}

export function useSubtitleCheck(): SubtitleCheck {
  const [check, setCheck] = React.useState<SubtitleCheck>(held ?? DEFAULT_SUBTITLE_CHECK)
  React.useEffect(() => {
    const listener = () => setCheck(held ?? DEFAULT_SUBTITLE_CHECK)
    listeners.add(listener)
    if (!held) {
      reading ??= loadSubtitleCheck()
      reading
        .then(holdSubtitleCheck)
        .catch(() => {
          reading = null
        })
    } else listener()
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return check
}
