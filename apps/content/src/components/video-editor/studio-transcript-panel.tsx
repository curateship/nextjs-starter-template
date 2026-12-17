import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import {
  Loader2Icon,
  RotateCcwIcon,
  ScissorsIcon,
  WandSparklesIcon,
  FileTextIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { TimeSoFar } from "@/components/video-assets/time-so-far"
import {
  getAiToolErrorMessage,
  loadClipTranscript,
  type AiToolsAvailability,
  type ClipTranscript,
} from "@/lib/api/video/ai-tools"
import { AiChoiceField } from "@/components/video-editor/ai-choice-field"
import { dismissErrorToast, showErrorToast } from "@/lib/toast/error-toast"
import { plural } from "@/lib/format/plural"
import { snapRangesToSilence } from "@/lib/video/jump-cuts"
import {
  getTranscriptWordPlacement,
  mapTranscriptWordSpanToClipRemoval,
} from "@/lib/video/transcript-editing"
import {
  useEditorRuntime,
  useEditorSelector,
} from "@/components/video-editor/editor-store"
import { cn } from "@/lib/utils"
import { PANEL_GUTTER } from "@/lib/layout/panel-gutter"
import { FixWordsDialog, type WordsToFix } from "@/components/video-editor/fix-words-dialog"
import { EditorPanelHeader } from "@/components/video-editor/editor-panel-header"
import { ToolCard } from "@/components/video-editor/tool-panel-frame"
import { useSavedTranscripts } from "@/components/video-editor/use-saved-transcripts"
import type { TranscriberId } from "@/lib/video/ai-choices"
import {
  captionsCostCents,
  formatAiEstimate,
  transcribeCostCents,
} from "@/lib/video/ai-estimates"
import { sourceSpanMs } from "@/lib/video/clip-playback"
import { DisabledReason } from "@/components/ui/disabled-reason"
import { hasSavedWords } from "@/lib/video/transcripts"
import { findSaidPlaces, SAID_PLACES_MAX } from "@/lib/video/transcript-search"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * Transcript, opened from the Tools panel's list (`workspace/docs/tools-panel.md`):
 * what the picked clip says, word by word.
 *
 * Picking a run of words and cutting them takes exactly that much out of the
 * video: editing the film by editing the writing. The server keeps the
 * file's words, timed against the file rather than the timeline, so they
 * never stop matching however the clip is cut; this tab holds the clip's
 * share of them while the panel is open. The first time a file is written
 * down it is paid for, after that it is free, and "Transcribe again", in the
 * header's ⋮, pays again.
 *
 * The word being said is marked while the video plays, a click on a word
 * moves the playhead to it, and Escape lets go of a picked run. A guest sent
 * from Project never sees it.
 */
export function TranscriptTool({
  available,
  back,
}: {
  available: AiToolsAvailability | null
  /** The header's arrow back to the Tools list. */
  back: { label: string; onClick: () => void }
}) {
  const { videoId, dispatch, saveNow, clock } = useEditorRuntime()
  const selectedClipId = useEditorSelector((state) => state.selectedClipId)
  const tracks = useEditorSelector((state) => state.tracks)
  const [transcript, setTranscript] = React.useState<ClipTranscript | null>(
    null
  )
  const [loading, setLoading] = React.useState(false)
  const [pickedTranscriber, setPickedTranscriber] = React.useState<
    TranscriberId | undefined
  >()
  const [anchor, setAnchor] = React.useState<number | null>(null)
  const [head, setHead] = React.useState<number | null>(null)

  // Where each word is on the timeline now, or null once it has been cut out
  // of the film. Cut words stay in the list, greyed and crossed through, so
  // it is plain what was cut, and they come back if the cut is undone,
  // because this is worked out from the timeline itself.
  const placements = React.useMemo(
    () =>
      transcript
        ? transcript.words.map((word) =>
            getTranscriptWordPlacement(word, transcript.source, tracks)
          )
        : [],
    [transcript, tracks]
  )
  const cutWords = React.useMemo(() => {
    const gone = new Set<number>()
    placements.forEach((placement, index) => {
      if (!placement) gone.add(index)
    })
    return gone
  }, [placements])

  // A transcript belongs to one clip. Picking another leaves it behind rather
  // than showing words that describe something else.
  const forThisClip = transcript?.clipId === selectedClipId ? transcript : null

  // The word under the playhead, marked as the video plays (Polish/08 Part 2).
  const playingIndex = React.useSyncExternalStore(
    clock.subscribe,
    () => (forThisClip ? wordAt(placements, clock.getTime()) : null),
    () => null
  )
  const wordButtons = React.useRef(new Map<number, HTMLButtonElement>())
  React.useEffect(() => {
    if (playingIndex === null || !clock.playing) return
    wordButtons.current.get(playingIndex)?.scrollIntoView({ block: "nearest" })
  }, [clock, playingIndex])

  // Where something was said: every place, in order, and the words they
  // cover so the list of words can mark them too.
  // The word searched for stays, per video, after a reload (coming-back.md).
  const owner = useKeptOwner()
  const [search, setSearch] = useKept(keptKey("transcript-search", owner, videoId), "", isString)
  const places = React.useMemo(
    () =>
      forThisClip
        ? findSaidPlaces(forThisClip.words, search, (index) => cutWords.has(index))
        : [],
    [forThisClip, search, cutWords]
  )
  const foundWords = React.useMemo(() => {
    const found = new Set<number>()
    for (const place of places) {
      for (let offset = 0; offset < place.length; offset += 1) found.add(place.index + offset)
    }
    return found
  }, [places])

  // Whether this clip's file is already written down, and what writing it
  // down costs when it is not: the whole file, the first time.
  const selectedClip = selectedClipId
    ? tracks
        .flatMap((track) => track.clips)
        .find((clip) => clip.id === selectedClipId)
    : undefined
  const mediaId = selectedClip?.mediaId
  const { saved, remember } = useSavedTranscripts(
    mediaId ? [mediaId] : [],
    !!mediaId
  )
  const transcriber =
    pickedTranscriber ?? (available?.transcriber as TranscriberId | null)
  const savedRow = saved.find((row) => row.mediaId === mediaId)
  const fileSoundMs = selectedClip
    ? (savedRow?.durationMs ??
      selectedClip.sourceDurationMs ??
      sourceSpanMs(selectedClip))
    : 0
  const isSaved =
    !!mediaId && !!transcriber && hasSavedWords(saved, mediaId, transcriber)
  const firstPriceCents =
    mediaId && transcriber
      ? captionsCostCents({ transcriber, fileSoundMs, saved: isSaved })
      : null
  const againPriceCents =
    mediaId && transcriber ? transcribeCostCents(transcriber, fileSoundMs) : null

  async function write(fresh = false) {
    if (!selectedClipId) return
    setLoading(true)
    try {
      // The server reads the saved timeline, so anything still waiting to be
      // sent goes first.
      await saveNow()
      const answer = await loadClipTranscript(videoId, selectedClipId, {
        fresh,
      })
      if (mediaId && transcriber && !isSaved) {
        remember({ mediaId, transcriber, durationMs: fileSoundMs })
      }
      dismissErrorToast()
      setTranscript(answer)
      setAnchor(null)
      setHead(null)
    } catch (error) {
      showErrorToast(getAiToolErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  const from = anchor === null || head === null ? null : Math.min(anchor, head)
  const to = anchor === null || head === null ? null : Math.max(anchor, head)
  const picked = from === null || to === null ? 0 : to - from + 1

  // The picked run as the piece of one clip it covers, landed on the real
  // edges of the speech: the times a word was said are an estimate, and the
  // quiet either side of it was measured.
  const pickedCut = React.useMemo(() => {
    if (!forThisClip || from === null || to === null) return null
    const removal = mapTranscriptWordSpanToClipRemoval(forThisClip.words, from, to, forThisClip.source, tracks)
    if (!removal) return null
    const tidied = snapRangesToSilence(
      removal.removals.map((one) => ({ startMs: one.clipStartMs, endMs: one.clipEndMs })),
      forThisClip.silences,
      forThisClip.source.durationMs
    )
    return { removal, tidied, ms: tidied.reduce((sum, one) => sum + (one.endMs - one.startMs), 0) }
  }, [forThisClip, from, to, tracks])

  const NOT_ONE_PIECE = "Those words are no longer in one piece of the clip - pick a shorter run"

  // The picked words as the piece of one clip to say again (fix-a-word.md).
  const [fixing, setFixing] = React.useState<WordsToFix | null>(null)
  function startFix() {
    if (!forThisClip || from === null || to === null) return
    if (!pickedCut) return showErrorToast(NOT_ONE_PIECE)
    const [edges] = pickedCut.tidied
    setFixing({
      clipId: pickedCut.removal.clipId,
      clipStartMs: edges.startMs,
      clipEndMs: edges.endMs,
      oldText: forThisClip.words.slice(from, to + 1).map((word) => word.text).join(" "),
    })
  }

  function letGo() {
    setAnchor(null)
    setHead(null)
  }

  function cut() {
    if (!pickedCut) return showErrorToast(NOT_ONE_PIECE)
    dispatch({
      type: "APPLY_JUMP_CUTS",
      clipId: pickedCut.removal.clipId,
      removals: pickedCut.tidied.map((one) => ({
        clipStartMs: one.startMs,
        clipEndMs: one.endMs,
      })),
      rippleClipIds: pickedCut.removal.rippleClipIds,
    })
    // The words are still true (they describe the recording, not the clip),
    // but the run just cut is gone from the film.
    letGo()
  }

  // "Transcribe again" always pays, so it waits in the ⋮, away from Cut and
  // Fix (Polish/08 Part 11).

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onKeyDown={(event) => {
        // Escape lets go of a picked run, and only that: the editor's own
        // Escape, which lets go of the clip, would take the words away too.
        if (event.key !== "Escape" || anchor === null) return
        event.stopPropagation()
        letGo()
      }}
    >
      {/* No ⋮: its one item, Transcribe again, is the last button in the card (Tyler, 8 Dec 2026, of the ⋮
          menus: "therees not enough things to require this"). */}
      {/* The clip's name beside the title, since the words have no card heading to carry it. */}
      <EditorPanelHeader back={back} title="Transcript" meta={selectedClip?.name || null} />
      <ScrollArea className="min-h-0 flex-1">
        {/* Flush, as every tool's cards sit (tool-panel-frame.tsx). */}
        <div data-side-panel-body="" className={"grid grid-cols-[minmax(0,1fr)] " + PANEL_GUTTER}>
          {/* The panel's one section, so no card round it (ToolCard's solo). */}
          <ToolCard solo icon={<FileTextIcon />} id="video-transcript-words" title={selectedClip?.name || "Words"}>
          {!selectedClipId ? (
            <p className="text-sm text-muted-foreground">
              Pick a clip with sound in it on the timeline, and its words appear
              here.
            </p>
          ) : !forThisClip ? (
            <>
              <p className="text-sm text-muted-foreground">
                {isSaved
                  ? "This recording is already written down, so its words cost nothing to show. Cross words out to cut the video."
                  : "Writing down what a clip says lets you cut the video by crossing words out. The whole recording is written down once and kept, so every clip of it is free after that."}
              </p>
              <AiChoiceField
                kind="transcriber"
                available={available}
                onChanged={(id) => setPickedTranscriber(id as TranscriberId)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  onClick={() => void write()}
                  className="max-w-full min-w-0 shrink"
                >
                  {loading ? <Loader2Icon className="animate-spin" /> : null}
                  {loading ? (
                    "Listening…"
                  ) : (
                    <PricedLabel
                      label={isSaved ? "Show the words" : "Write it down"}
                      cents={firstPriceCents}
                    />
                  )}
                </Button>
                <TimeSoFar running={loading} />
              </div>
            </>
          ) : forThisClip.words.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing was said in this clip.
            </p>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="transcript-search">Find what was said</Label>
                <Input
                  id="transcript-search"
                  type="search"
                  value={search}
                  placeholder="pricing"
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    // Enter goes to the first place it was said (Part 8).
                    if (event.key !== "Enter" || !places.length) return
                    event.preventDefault()
                    clock.seek(places[0].startMs)
                  }}
                />
              </div>
              {search.trim() ? (
                places.length ? (
                  <div className="grid gap-1">
                    <p className="text-sm text-muted-foreground">
                      {places.length >= SAID_PLACES_MAX
                        ? `The first ${SAID_PLACES_MAX} places. Click one to go there.`
                        : `Said ${places.length} ${plural(places.length, "time", "times")}. Click one to go there.`}
                    </p>
                    <ul className="grid gap-1" aria-label="Where it was said">
                      {places.map((place) => (
                        <li key={place.index}>
                          <button
                            type="button"
                            onClick={() => clock.seek(place.startMs)}
                            className="flex w-full gap-2 rounded px-1.5 py-1 text-left text-sm hover:bg-muted"
                          >
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                              {formatClock(place.startMs)}
                            </span>
                            <span className="min-w-0 truncate">
                              {place.before ? `${place.before} ` : ""}
                              <strong className="font-semibold">{place.match}</strong>
                              {place.after ? ` ${place.after}` : ""}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    That was not said in this clip.
                  </p>
                )
              ) : null}
              <p className="text-sm text-muted-foreground">
                Click a word to go to it, then shift-click another to take
                everything between them. Escape lets go.
                {cutWords.size ? (
                  <>
                    {" "}
                    Greyed-out words have already gone from the film - undo
                    brings them back.
                  </>
                ) : null}
              </p>
              <p className="flex flex-wrap gap-x-1 gap-y-1.5 leading-relaxed">
                {forThisClip.words.map((word, index) => {
                  const inRun =
                    from !== null && to !== null && index >= from && index <= to
                  const gone = cutWords.has(index)
                  const playing = index === playingIndex
                  return (
                    <DisabledReason key={`${word.startMs}-${index}`} disabled={gone} reason="Already cut">
                      <button
                        ref={(button) => {
                          if (button) wordButtons.current.set(index, button)
                          else wordButtons.current.delete(index)
                        }}
                        type="button"
                        disabled={gone}
                        aria-current={playing || undefined}
                        onClick={(event) => {
                          if (event.shiftKey && anchor !== null) {
                            setHead(index)
                            return
                          }
                          setAnchor(index)
                          setHead(index)
                          // A click also goes to the word (Part 3).
                          const placement = placements[index]
                          if (placement) clock.seek(placement.timelineStartMs)
                        }}
                        className={cn(
                          "rounded px-1 transition-colors",
                          gone
                            ? "text-muted-foreground/60 line-through"
                            : inRun
                              ? "bg-destructive/15 text-foreground line-through"
                              : foundWords.has(index)
                                ? "bg-primary/15 hover:bg-primary/25"
                                : playing
                                  ? "bg-muted underline decoration-2 underline-offset-4"
                                  : "hover:bg-muted"
                        )}
                      >
                        {word.text}
                      </button>
                    </DisabledReason>
                  )
                })}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {picked > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cut}
                    className="max-w-full min-w-0 shrink"
                  >
                    <ScissorsIcon />
                    <span className="min-w-0 truncate">
                      Cut {picked} {plural(picked, "word", "words")}
                    </span>
                    {/* How much of the video goes, whole while the words shorten (Part 5). */}
                    {pickedCut ? <span className="shrink-0 tabular-nums">· {formatSeconds(pickedCut.ms)}</span> : null}
                  </Button>
                ) : null}
                {picked > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={startFix}
                    className="max-w-full min-w-0 shrink"
                  >
                    <WandSparklesIcon />
                    <span className="min-w-0 truncate">
                      Fix {plural(picked, "this word", "these words")}…
                    </span>
                  </Button>
                ) : null}
                {loading ? (
                  <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2Icon className="size-4 animate-spin" />
                    Listening…
                    <TimeSoFar running />
                  </p>
                ) : null}
              </div>
            </>
          )}
          {forThisClip ? (
            // Last, away from Cut and Fix, because it always pays.
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              disabled={loading}
              onClick={() => void write(true)}
            >
              <RotateCcwIcon />
              <PricedLabel label="Transcribe again" cents={againPriceCents} />
            </Button>
          ) : null}
          </ToolCard>
        </div>
      </ScrollArea>
      <FixWordsDialog
        open={fixing !== null}
        onOpenChange={(open) => {
          if (open) return
          setFixing(null)
          letGo()
        }}
        words={fixing}
      />
    </div>
  )
}

/** The word whose place on the timeline holds this moment, if any. */
function wordAt(
  placements: (ReturnType<typeof getTranscriptWordPlacement>)[],
  atMs: number
) {
  const index = placements.findIndex(
    (placement) => placement !== null && placement.timelineStartMs <= atMs && atMs < placement.timelineEndMs
  )
  return index === -1 ? null : index
}

/** "4.2s": how much of the video a cut takes out. */
function formatSeconds(ms: number) {
  return `${(ms / 1000).toFixed(1)}s`
}

/**
 * A button's words and its price. The panel can be dragged narrow, and then
 * the words shorten while the price stays whole, because the price is the
 * part that must never be hidden.
 */
function PricedLabel({ label, cents }: { label: string; cents: number | null }) {
  if (cents === null) return <>{label}</>
  return (
    <>
      <span className="min-w-0 truncate">{label}</span>
      <span className="shrink-0">· {formatAiEstimate(cents)}</span>
    </>
  )
}
