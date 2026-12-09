import * as React from "react"
import { keptKey, oneOf, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  CaptionsIcon,
  PaletteIcon,
  SparklesIcon,
} from "lucide-react"

import {
  getAiToolErrorMessage,
  writeCaptions,
  type AiToolsAvailability,
} from "@/lib/api/video/ai-tools"
import { AiChoiceField } from "@/components/video-editor/ai-choice-field"
import { CaptionLookFields } from "@/components/video-editor/caption-look-fields"
import { useShowCaptionSample } from "@/components/video-editor/caption-sample"
import { ToolCard, ToolPanelFrame, ToolRunButton } from "@/components/video-editor/tool-panel-frame"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { captionTextClips, type CaptionLook } from "@/lib/video/caption-look"
import { findCaptionSource } from "@/lib/video/captions"
import { editorId } from "@/lib/video/timeline-utils"
import { useCaptionPlacement } from "@/components/video-editor/caption-settings-context"
import {
  useEditorRuntime,
  useEditorSelector,
} from "@/components/video-editor/editor-store"
import { useSavedTranscripts } from "@/components/video-editor/use-saved-transcripts"
import { sourceSpanMs } from "@/lib/video/clip-playback"
import { TRANSCRIBERS, type TranscriberId } from "@/lib/video/ai-choices"
import { captionsCostCents, withEstimate } from "@/lib/video/ai-estimates"
import { hasSavedWords } from "@/lib/video/transcripts"

/** The words the sample over the picture says while a look is picked. */
const SAMPLE_WORDS = "Your captions look like this"

/**
 * Writing the captions, and how they should look when they land: Tools →
 * Captions, in the panel (tools-panel.md).
 *
 * The look follows the one saved on Settings → Captions until it is changed
 * here, and a change here is for this run only. Any of it can still be
 * changed afterwards on a single caption in the inspector. While Captions
 * shows, a line in the picked look is drawn over the picture.
 *
 * The Tools panel draws this from its first opening until it is done or
 * cancelled, so the arrow back keeps what was picked and a run carries on
 * behind the list.
 */
export function CaptionsTool({
  back,
  shown,
  onDone,
  onRunning,
  available,
}: {
  back: { label: string; onClick: () => void }
  /** Whether it is on screen, which is when the sample is drawn. */
  shown: boolean
  /** The captions landed: the list again, starting afresh next time. */
  onDone: () => void
  /** What its tile says while it runs. */
  onRunning: (word: string | null) => void
  available: AiToolsAvailability | null
}) {
  const { videoId, dispatch, saveNow } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const placement = useCaptionPlacement()
  // Null until something is changed here, so the saved look shows even when
  // Settings arrives after the tool opened.
  const [changedLook, setLook] = React.useState<CaptionLook | null>(null)
  const look = changedLook ?? placement.look
  const [writing, setWriting] = React.useState(false)
  // The writer last picked comes back on every opening (coming-back.md); none kept uses the app's own.
  const owner = useKeptOwner()
  const [keptTranscriber, setPickedTranscriber] = useKept<string>(
    keptKey("captions-transcriber", owner),
    "",
    oneOf(TRANSCRIBERS.map((one) => one.id))
  )
  const pickedTranscriber = (keptTranscriber || undefined) as TranscriberId | undefined

  React.useEffect(() => onRunning(writing ? "Listening…" : null), [onRunning, writing])

  const sample = React.useMemo(
    () =>
      captionTextClips(
        [{ startMs: 0, endMs: 1_000, text: SAMPLE_WORDS }],
        { ...placement, look },
        { newId: () => "caption-sample" }
      )[0] ?? null,
    [look, placement]
  )
  useShowCaptionSample(sample, shown)

  // The price before the press: the same clip the server will pick, the
  // whole file's sound the first time, and nothing once its words are saved.
  const source = findCaptionSource(tracks)
  const mediaId = source?.clip.mediaId
  const { saved } = useSavedTranscripts(mediaId ? [mediaId] : [], true)
  const transcriber =
    pickedTranscriber ?? (available?.transcriber as TranscriberId | null)
  const savedRow = saved.find((row) => row.mediaId === mediaId)
  const priceCents =
    source && mediaId && transcriber
      ? captionsCostCents({
          transcriber,
          fileSoundMs:
            savedRow?.durationMs ??
            source.clip.sourceDurationMs ??
            sourceSpanMs(source.clip),
          saved: hasSavedWords(saved, mediaId, transcriber),
        })
      : null

  async function write() {
    setWriting(true)
    try {
      // The server reads the saved timeline, so anything still waiting to be
      // sent goes first.
      await saveNow()
      const { captions: lines } = await writeCaptions(videoId)
      const captions = captionTextClips(
        lines,
        { ...placement, look },
        { newId: editorId }
      )
      dispatch({ type: "INSERT_CAPTIONS", captions })
      dismissErrorToast()
      onDone()
    } catch (error) {
      showErrorToast(getAiToolErrorMessage(error))
    } finally {
      setWriting(false)
    }
  }

  return (
    <ToolPanelFrame
      title="Captions"
      back={back}
    >
      <ToolCard icon={<SparklesIcon />} id="tools-captions-who-does-it" title="Who does it" description={<>
            Undo takes them all back off. The first time, the whole recording is written down and kept,
            so captioning it again costs nothing.
          </>}>
          <AiChoiceField
            kind="transcriber"
            available={available}
            onChanged={(id) => setPickedTranscriber(id as TranscriberId)}
          />
        </ToolCard>

      <ToolCard icon={<PaletteIcon />} id="tools-captions-how-they-look" title="How they look" description={<>
            Starts from the look saved in Settings, Captions. Changes here
            are for this time only, and show on the picture as you make them.
          </>}>
          <CaptionLookFields
            idPrefix="captions"
            look={look}
            onChange={setLook}
            safeBoxes={placement.safeBoxes}
            aspect={placement.aspect}
          />
        <ToolRunButton
          label={withEstimate("Write them", priceCents)}
          Icon={CaptionsIcon}
          running={writing}
          runningLabel="Listening…"
          onPress={() => void write()}
        />
        </ToolCard>
    </ToolPanelFrame>
  )
}
