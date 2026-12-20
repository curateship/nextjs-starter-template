import * as React from "react"

import { useEditorSelector } from "@/components/video-editor/editor-store"
import { useWordsToAvoid } from "@/components/video-editor/use-words-to-avoid"
import { loadSubtitleCheck } from "@/lib/api/video/subtitles"
import { DEFAULT_SUBTITLE_CHECK, subtitleProblems, type SubtitleCheck } from "@/lib/video/subtitle-check"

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

function useSubtitleCheck(): SubtitleCheck {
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

/** The open video's subtitle lines that need a look: one answer for the Subtitles panel and the count on its tile. */
export function useSubtitleProblems(): Map<string, string[]> {
  const lines = useEditorSelector((state) => state.subtitles)
  const check = useSubtitleCheck()
  const avoid = useWordsToAvoid()
  return React.useMemo(() => subtitleProblems(lines, check, avoid), [lines, check, avoid])
}
