import * as React from "react"
import { AudioLinesIcon, CheckIcon, Loader2Icon, PlayIcon, RotateCcw, ScanSearchIcon, ScissorsIcon, Volume1Icon, WavesIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ToolCard, ToolPanelFrame } from "@/components/video-editor/tool-panel-frame"
import { useEditorDurationMs, useEditorRuntime, useEditorSelector, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { clipSteadyKey, retrySteadyCopy, useSteadyCopies } from "@/components/video-editor/steady-copy-store"
import { startWalkScans, useReviewRows, type FileScan } from "@/components/video-editor/use-review-rows"
import { useWalkEditSettings } from "@/components/video-editor/use-walk-edit-settings"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { COVER_NO_ROOM, layCover, nextCover } from "@/lib/video/cover-music"
import { lengthAfterCuts, REVIEW_KIND_LABELS, rowsToCheck, toCheckWords, type ReviewRow } from "@/lib/video/review-list"
import { asSentence } from "@/lib/video/as-sentence"
import { sourceMsAt } from "@/lib/video/clip-playback"
import { formatClock } from "@/lib/video/timeline-utils"

/** How loud a loud burst plays after Lower: a quarter of its level, about 12 dB down. */
const LOWERED_VOLUME = 0.25

/**
 * Trim clips (called Review until 8 Dec 2026), a tile in Tools (Tyler, 8 Dec 2026: "A tile in Tools";
 * `workspace/docs/review-list.md`): every stretch worth a look, in time
 * order, the finders' finds and the stretches marked with I and O. Nothing
 * is cut until Cut is pressed, and each press is one Undo step.
 */
export function ReviewTool({ back }: { back: { label: string; onClick: () => void } }) {
  const { store, dispatch, clock } = useEditorRuntime()
  const tracks = useEditorSelector((state) => state.tracks)
  const markOpen = useEditorSelector((state) => state.markStartMs !== null)
  const videoMs = useEditorDurationMs()
  const { rows, files } = useReviewRows()
  const settings = useWalkEditSettings()
  // Covered music is answered, so Select all leaves it out; its own box still ticks it.
  const open = rowsToCheck(rows)
  const [ticked, setTicked] = React.useState<Set<string>>(() => new Set())
  // A row that went (cut, kept, or its footage cut away) is no longer ticked.
  const tickedRows = rows.filter((row) => ticked.has(row.key))
  const allTicked = tickedRows.length > 0 && open.every((row) => ticked.has(row.key))
  const after = lengthAfterCuts(videoMs, tickedRows)

  function cut(chosen: ReviewRow[]) {
    if (!chosen.length || store.refuseIfLocked()) return
    dispatch({
      type: "REVIEW_CUT",
      stretches: chosen.map(({ startMs, endMs }) => ({ startMs, endMs })),
      markIds: chosen.flatMap((row) => (row.markId ? [row.markId] : [])),
    })
    setTicked(new Set())
  }
  function keep(row: ReviewRow) {
    if (store.refuseIfLocked()) return
    dispatch({ type: "REVIEW_KEEP", keys: row.markId ? [] : [row.key], markIds: row.markId ? [row.markId] : [] })
  }
  function change(row: ReviewRow, patch: { volume?: number; steady?: boolean }) {
    if (!row.clipId || store.refuseIfLocked()) return
    dispatch({ type: "REVIEW_PATCH", clipId: row.clipId, startMs: row.startMs, endMs: row.endMs, patch, key: row.key })
  }
  function cover(row: ReviewRow) {
    const scan = files.find((file) => file.mediaId === clipFor(tracks, row)?.mediaId)?.state
    if (!row.clipId || scan?.status !== "ready" || store.refuseIfLocked()) return
    const stretch = { clipId: row.clipId, startMs: row.startMs, endMs: row.endMs }
    const found = nextCover(tracks, stretch, scan.metrics, settings)
    if ("refusal" in found) return showErrorToast(found.refusal)
    if (!layCover(tracks, stretch, found.pieces, () => "")) return showErrorToast(COVER_NO_ROOM)
    dispatch({ type: "REVIEW_COVER", ...stretch, pieces: found.pieces })
  }
  function play(row: ReviewRow) {
    clock.seek(row.startMs)
    clock.play()
  }

  return (
    <ToolPanelFrame back={back} title="Trim clips" meta={open.length ? toCheckWords(open.length) : undefined}>
      <div className="@container/review grid grid-cols-[minmax(0,1fr)]">
        {/* The panel's one section, so no card round it. */}
        <ToolCard
          solo
          icon={<ScissorsIcon />}
          id="tools-review-stretches"
          title="Stretches"
          description="Worth a look, in time order. Press I where a bad stretch starts and O where it ends, while it plays, to add your own."
        >
            {markOpen ? (
              <p className="text-sm font-medium" role="status">
                Marking. Press O where it ends, or Esc to drop it.
              </p>
            ) : null}
            <ScanStatus files={files} />
            <SteadyStatus tracks={tracks} />
            {rows.length ? (
              <>
                {open.length || tickedRows.length ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={allTicked ? true : tickedRows.length ? "indeterminate" : false}
                        onCheckedChange={() => setTicked(allTicked ? new Set() : new Set(open.map((row) => row.key)))}
                      />
                      {allTicked ? "Clear all" : "Select all"}
                    </label>
                    {tickedRows.length ? (
                      <Button type="button" size="sm" onClick={() => cut(tickedRows)}>
                        <ScissorsIcon />
                        Cut {tickedRows.length} ticked
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                {tickedRows.length ? (
                  <p className="text-sm text-muted-foreground tabular-nums">
                    The video would run {formatClock(after)}, from {formatClock(videoMs)}.
                  </p>
                ) : null}
                <ul className="grid gap-2">
                  {rows.map((row) => (
                    <ReviewRowItem
                      key={row.key}
                      row={row}
                      clip={clipFor(tracks, row)}
                      ticked={ticked.has(row.key)}
                      onTick={(on) =>
                        setTicked((was) => {
                          const next = new Set(was)
                          if (on) next.add(row.key)
                          else next.delete(row.key)
                          return next
                        })
                      }
                      onPlay={() => play(row)}
                      onCut={() => cut([row])}
                      onKeep={() => keep(row)}
                      onLower={(row.kind === "loud" || row.kind === "music") && row.clipId ? () => change(row, { volume: LOWERED_VOLUME }) : undefined}
                      onCover={row.kind === "music" && row.clipId ? () => cover(row) : undefined}
                      onSteady={row.kind === "shaky" && row.clipId ? () => change(row, { steady: true }) : undefined}
                    />
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{emptyWords(files)}</p>
            )}
        </ToolCard>
      </div>
    </ToolPanelFrame>
  )
}

function emptyWords(files: FileScan[]) {
  if (!files.length) return "Nothing to trim: there is no footage on the timeline."
  if (files.some((file) => file.state?.status === "ready")) return "Nothing found. Every stretch was cut, kept, or looked fine."
  return "Nothing found yet. The list fills in once the footage is scanned."
}

/** Which footage files are scanned, being scanned, not scanned, or failed, with Scan and Try again. */
function ScanStatus({ files }: { files: FileScan[] }) {
  const unscanned = files.filter((file) => file.state?.status === "none")
  const scanning = files.filter((file) => file.state?.status === "scanning")
  const failed = files.filter((file) => file.state?.status === "failed")
  // Scanned before the Music finder, with sound to listen to (Features/08 Part 5): only a new scan finds music.
  const musicOn = useWalkEditSettings().finders.music.on
  const beforeMusic = musicOn
    ? files.filter((file) => file.state?.status === "ready" && file.state.metrics.loud.length > 0 && !file.state.metrics.tone)
    : []
  const start = (mediaIds: string[], retry: boolean, music = false) =>
    startWalkScans(mediaIds, retry, music).catch((error: unknown) =>
      showErrorToast(error instanceof Error ? error.message : "The scan could not be started.")
    )
  return (
    <>
      {scanning.length ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
          Scanning {scanning.length === 1 ? scanning[0].name : `${scanning.length} files`}. A long walk takes a few minutes.
        </p>
      ) : null}
      {unscanned.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            {unscanned.length === 1 ? `${unscanned[0].name} is not scanned yet.` : `${unscanned.length} files are not scanned yet.`} Videos over 5 minutes are scanned by themselves.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void start(unscanned.map((file) => file.mediaId), false)}>
            <ScanSearchIcon />
            Scan
          </Button>
        </div>
      ) : null}
      {beforeMusic.length ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Scan again to find music. {beforeMusic.length === 1 ? `${beforeMusic[0].name} was` : `${beforeMusic.length} files were`} scanned
            before the Music finder.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void start(beforeMusic.map((file) => file.mediaId), false, true)}>
            <ScanSearchIcon />
            Scan again
          </Button>
        </div>
      ) : null}
      {failed.map((file) => (
        <div key={file.mediaId} className="grid gap-2" role="status">
          <p className="text-sm text-muted-foreground">
            {file.name} could not be scanned.{file.state?.status === "failed" && file.state.error ? ` ${asSentence(file.state.error)}` : ""}
          </p>
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => void start([file.mediaId], true)}>
              <RotateCcw />
              Try again
            </Button>
          </div>
        </div>
      ))}
    </>
  )
}

/**
 * Steady on a row makes a steadied copy of that stretch, which takes a while. Each copy still being made, or that
 * failed, gets a line here, so the row going away is not the last word on it. A copy that is ready says nothing.
 */
function SteadyStatus({ tracks }: { tracks: EditorTrack[] }) {
  const steadied = React.useMemo(
    () => tracks.flatMap((track) => track.clips.filter((clip) => clip.kind === "video" && clip.steady && clip.mediaId)),
    [tracks]
  )
  const states = useSteadyCopies(steadied)
  return (
    <>
      {steadied.map((clip) => {
        const state = states.get(clipSteadyKey(clip))
        const where = `${formatClock(clip.startMs)} to ${formatClock(clip.startMs + clip.durationMs)}`
        if (state?.status === "failed") {
          return (
            <div key={clip.id} className="grid gap-2" role="status">
              <p className="text-sm text-muted-foreground">
                The steadied copy of {where} could not be made. {asSentence(state.error)} It plays as shot.
              </p>
              <div>
                <Button type="button" variant="outline" size="sm" onClick={() => retrySteadyCopy({ ...clip, mediaId: clip.mediaId! })}>
                  <RotateCcw />
                  Try again
                </Button>
              </div>
            </div>
          )
        }
        if (state?.status === "ready") return null
        return (
          <p key={clip.id} className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden />
            Steadying {where}. It plays as shot until the copy is ready.
          </p>
        )
      })}
    </>
  )
}

/** The clip a row's picture comes from: the one it was found in, or for a mark the footage under its start. */
function clipFor(tracks: EditorTrack[], row: ReviewRow) {
  for (const track of tracks) {
    for (const clip of track.clips) {
      if (row.clipId ? clip.id === row.clipId : clip.kind === "video" && clip.startMs <= row.startMs && row.startMs < clip.startMs + clip.durationMs) {
        return clip
      }
    }
  }
  return null
}

function ReviewRowItem({
  row,
  clip,
  ticked,
  onTick,
  onPlay,
  onCut,
  onKeep,
  onLower,
  onCover,
  onSteady,
}: {
  row: ReviewRow
  clip: EditorClip | null
  ticked: boolean
  onTick: (on: boolean) => void
  onPlay: () => void
  onCut: () => void
  onKeep: () => void
  onLower?: () => void
  onCover?: () => void
  onSteady?: () => void
}) {
  const label = REVIEW_KIND_LABELS[row.kind]
  const seconds = Math.max(1, Math.round((row.endMs - row.startMs) / 1000))
  // Read out with the stretch's times, so a screen reader hears which row each button is on.
  const where = `${formatClock(row.startMs)} to ${formatClock(row.endMs)}`
  return (
    <li className={cn("grid gap-2 rounded-lg border p-2", ticked ? "border-primary bg-muted" : "bg-card")}>
      <div className="flex items-center gap-2">
        <Checkbox checked={ticked} onCheckedChange={(on) => onTick(on === true)} aria-label={`Tick ${label} at ${formatClock(row.startMs)}`} />
        <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={onPlay} aria-label={`Play ${label}, ${where}`}>
          <RowPicture clip={clip} atMs={row.startMs} />
          <span className="grid min-w-0">
            <span className="flex flex-wrap gap-1">
              <Badge variant={row.kind === "marked" ? "default" : "secondary"}>{label}</Badge>
              {row.covered ? <Badge variant="outline">Covered</Badge> : null}
            </span>
            {/* Wraps between words in a narrow panel rather than losing the length to "…". */}
            <span className="text-xs text-muted-foreground tabular-nums">
              {where}, {seconds} s
            </span>
          </span>
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onCut} aria-label={`Cut ${where}`}>
          <ScissorsIcon />
          Cut
        </Button>
        {onLower ? (
          <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onLower} aria-label={`Lower ${where}`}>
            <Volume1Icon />
            Lower
          </Button>
        ) : null}
        {onCover ? (
          <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onCover} aria-label={`${row.covered ? "Try another cover for" : "Cover"} ${where}`}>
            <AudioLinesIcon />
            {row.covered ? "Try another" : "Cover"}
          </Button>
        ) : null}
        {onSteady ? (
          <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onSteady} aria-label={`Steady ${where}`}>
            <WavesIcon />
            Steady
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="sm" className="flex-1" onClick={onKeep} aria-label={`Keep ${where}`}>
          <CheckIcon />
          Keep
        </Button>
      </div>
    </li>
  )
}

/** The footage at the row's start, from its own file. */
function RowPicture({ clip, atMs }: { clip: EditorClip | null; atMs: number }) {
  const fileMs = clip ? sourceMsAt(clip, atMs - clip.startMs) : 0
  return (
    <span className="relative h-8 w-12 shrink-0 overflow-hidden rounded-md bg-muted @[16rem]/review:h-10 @[16rem]/review:w-16" aria-hidden>
      {clip?.url ? (
        <video src={`${clip.url}#t=${(Math.max(0, fileMs) / 1000).toFixed(2)}`} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : null}
      {/* Pressing the row plays the stretch; the mark says so. */}
      <span className="absolute inset-0 grid place-items-center bg-black/30">
        <PlayIcon className="size-3.5 fill-white text-white" />
      </span>
    </span>
  )
}
