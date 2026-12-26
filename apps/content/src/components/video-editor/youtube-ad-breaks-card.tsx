import * as React from "react"
import { ClipboardCopyIcon, CopyIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ErrorRow } from "@/components/ui/error-row"
import { Label } from "@/components/ui/label"
import { Hint } from "@/components/video-assets/hint"
import { CountStepper } from "@/components/video-editor/count-stepper"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { OUTLINED_CARD_X, OutlinedCard } from "@/components/video-editor/tool-panel-frame"
import { useIntroOutro, type IntroOutroLengths } from "@/components/video-editor/use-intro-outro"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { AD_BREAK_MINUTES, findAdBreaks, type AdBreak } from "@/lib/video/ad-breaks"
import { AD_BREAK_MINUTES_MAX, AD_BREAK_MINUTES_MIN } from "@/lib/video/timeline-schema"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * "YouTube ad breaks" in the Ads tool (`workspace/docs/ads.md`): good moments
 * for YouTube's own ads, to paste into YouTube Studio. They are worked out
 * from the video as it is now and never saved, and nothing is drawn for them.
 */
export function YouTubeAdBreaksCard() {
  const { videoId } = useEditorRuntime()
  const { project, isShort } = useProjectSettings()
  // A Short made with Make a Short gets no intro or outro, so there is nothing to read.
  const { lengths, retry } = useIntroOutro(videoId, project, !isShort)
  const around = isShort ? NOTHING_AROUND : lengths
  return (
    <OutlinedCard title="YouTube ad breaks">
      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4 py-4", OUTLINED_CARD_X)}>
        <HowOften />
        {around === "failed" ? (
          <ErrorRow
            message="The length of your intro and outro could not be read, so these times would be wrong."
            onRetry={retry}
            className="py-4"
          />
        ) : around ? (
          <Breaks {...around} />
        ) : null}
      </div>
    </OutlinedCard>
  )
}

const NOTHING_AROUND: IntroOutroLengths = { introMs: 0, outroMs: 0 }

/** "One every 8 minutes", saved with the video as one undo step. */
function HowOften() {
  const { dispatch } = useEditorRuntime()
  const minutes = useEditorSelector((state) => state.adBreakMinutes) ?? AD_BREAK_MINUTES
  // What is typed, until it is finished: half of "12" is not a number to search with.
  const [draft, setDraft] = React.useState<string | null>(null)

  function set(next: number) {
    setDraft(null)
    if (!Number.isFinite(next)) return
    dispatch({ type: "SET_AD_BREAK_MINUTES", minutes: Math.min(AD_BREAK_MINUTES_MAX, Math.max(AD_BREAK_MINUTES_MIN, next)) })
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="grid gap-1">
        <Label htmlFor="ad-break-minutes" className="leading-tight font-normal">One every {minutes} minutes</Label>
        <p className="text-xs text-muted-foreground">
          {AD_BREAK_MINUTES_MIN} to {AD_BREAK_MINUTES_MAX}
        </p>
      </div>
      <CountStepper
        id="ad-break-minutes"
        value={draft ?? String(minutes)}
        fewer="One minute less"
        more="One minute more"
        onChange={setDraft}
        onStep={(by) => set(minutes + by)}
        onDone={() => {
          if (draft !== null) set(Number.parseInt(draft, 10))
        }}
      />
    </div>
  )
}

function Breaks({ introMs, outroMs }: IntroOutroLengths) {
  const { clock } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const subtitles = useEditorSelector((state) => state.subtitles)
  const minutes = useEditorSelector((state) => state.adBreakMinutes) ?? AD_BREAK_MINUTES
  const found = React.useMemo(
    () => findAdBreaks({ tracks, subtitles, minutes, introMs, outroMs }),
    [introMs, minutes, outroMs, subtitles, tracks]
  )

  if (found.kind === "too-short") return <Note>YouTube only allows ad breaks in videos 8 minutes or longer.</Note>
  if (found.kind === "no-room") {
    return <Note>Your own ads are less than 4 minutes apart, so there is no room for YouTube's.</Note>
  }
  const times = found.breaks.flatMap((one) => (one.atMs === null ? [] : [formatClock(one.atMs)]))
  return (
    <>
      <ul className="@container/ad-breaks grid gap-3">
        {found.breaks.map((one) => (
          // The playhead is on the timeline's clock, which starts after the intro.
          <BreakRow key={one.targetMs} spot={one} onGo={(atMs) => clock.seek(atMs - introMs)} />
        ))}
      </ul>
      {times.length ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-8 max-w-full justify-self-start py-1 text-left whitespace-normal"
          onClick={() => copy(times.join(", "))}
        >
          <ClipboardCopyIcon />
          Copy all times
        </Button>
      ) : null}
      {introMs ? <Note>Counts your {seconds(introMs)} second intro.</Note> : null}
    </>
  )
}

function BreakRow({ spot, onGo }: { spot: AdBreak; onGo: (atMs: number) => void }) {
  if (spot.atMs === null) return <li className="text-sm text-muted-foreground">{spot.why}</li>
  const { atMs } = spot
  const time = formatClock(atMs)
  return (
    // At the panel's narrowest the reason goes under the time, where it has the row to itself.
    <li className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
      <Hint label="Move the playhead here">
        <Button type="button" variant="outline" size="sm" className="shrink-0 tabular-nums" aria-label={`Move the playhead to ${time}`} onClick={() => onGo(atMs)}>
          {time}
        </Button>
      </Hint>
      <span className="order-last min-w-0 basis-full text-sm [overflow-wrap:anywhere] @[15rem]/ad-breaks:order-none @[15rem]/ad-breaks:flex-1 @[15rem]/ad-breaks:basis-0">{spot.why}</span>
      <Hint label="Copy this time">
        <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={`Copy ${time}`} onClick={() => copy(time)}>
          <CopyIcon />
        </Button>
      </Hint>
    </li>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-muted-foreground">{children}</p>
}

/** 5 for 5000, 5.3 for 5300. */
const seconds = (ms: number) => Math.round(ms / 100) / 10

function copy(words: string) {
  void navigator.clipboard?.writeText(words).catch(() => showErrorToast("That could not be copied. Select the time and copy it instead."))
}
