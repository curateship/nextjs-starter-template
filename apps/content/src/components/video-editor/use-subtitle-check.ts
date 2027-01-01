import * as React from "react"

import { useEditorSelector } from "@/components/video-editor/editor-store"
import { useWordsToAvoid } from "@/components/video-editor/use-words-to-avoid"
import { loadSubtitleCheck } from "@/lib/api/video/subtitles"
import { checkOpening, type OpeningCheck } from "@/lib/video/opening-check"
import { DEFAULT_SUBTITLE_CHECK, subtitleProblems, type SubtitleCheck } from "@/lib/video/subtitle-check"

/**
 * The subtitle check's numbers (the ⋮ of Projects, under Subtitles), read from the server
 * once per page and held, so the Subtitles tab and the setting in the ⋮ agree and a change there shows at once. The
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

/** Whether the open video's subtitles and Subscribe button wait long enough after its "Turn on CC" text (opening-check.ts). */
export function useOpeningCheck(): OpeningCheck {
  const tracks = useEditorSelector((state) => state.tracks)
  const aspect = useEditorSelector((state) => state.aspect)
  const subtitles = useEditorSelector((state) => state.subtitles)
  const { secondsAfterOpening } = useSubtitleCheck()
  return React.useMemo(() => checkOpening({ tracks, aspect, subtitles }, secondsAfterOpening), [tracks, aspect, subtitles, secondsAfterOpening])
}

/** The open video's subtitle lines that need a look: one answer for the Subtitles panel and the count on its tile. */
export function useSubtitleProblems(): Map<string, string[]> {
  const lines = useEditorSelector((state) => state.subtitles)
  const check = useSubtitleCheck()
  const avoid = useWordsToAvoid()
  const { earlyIds } = useOpeningCheck()
  return React.useMemo(() => subtitleProblems(lines, check, avoid, earlyIds), [lines, check, avoid, earlyIds])
}
