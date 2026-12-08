import * as React from "react"

import type { EditorClip } from "@/components/video-editor/editor-store"

/**
 * A caption line drawn over the picture while Tools → Captions is open, in
 * the look being picked there (Polish/11 Part 9, caption-look.md). The
 * window used to cover the picture, so the look was picked blind. The
 * sample is the editor's alone: it is never on the timeline, never saved and
 * never exported, and it goes the moment Captions is left.
 */
type CaptionSample = {
  sample: EditorClip | null
  show: (sample: EditorClip | null) => void
}

export const CaptionSampleContext = React.createContext<CaptionSample | null>(null)

/** The value the editor hands down. */
export function useCaptionSampleValue(): CaptionSample {
  const [sample, show] = React.useState<EditorClip | null>(null)
  return React.useMemo(() => ({ sample, show }), [sample])
}

/** The sample to draw, or null. Outside an editor there is none. */
export function useCaptionSample() {
  return React.useContext(CaptionSampleContext)?.sample ?? null
}

/** Shows `sample` while `on`, and takes it away when `on` ends or the tool goes. */
export function useShowCaptionSample(sample: EditorClip | null, on: boolean) {
  const show = React.useContext(CaptionSampleContext)?.show
  React.useEffect(() => {
    if (!show) return
    show(on ? sample : null)
  }, [on, sample, show])
  React.useEffect(() => () => show?.(null), [show])
}
