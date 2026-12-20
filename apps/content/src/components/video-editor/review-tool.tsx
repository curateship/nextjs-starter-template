import * as React from "react"
import { AudioLinesIcon, CheckIcon, Loader2Icon, PlayIcon, RotateCcw, ScanSearchIcon, ScissorsIcon, Volume1Icon, WavesIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import { ToolCard, ToolPanelFrame } from "@/components/video-editor/tool-panel-frame"
import { useEditorRuntime, useEditorSelector, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { clipSteadyKey, retrySteadyCopy, useSteadyCopies } from "@/components/video-editor/steady-copy-store"
import { startWalkScans, useReviewRows, type FileScan } from "@/components/video-editor/use-review-rows"
import { useWalkEditSettings } from "@/components/video-editor/use-walk-edit-settings"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { COVER_NO_ROOM, layCover, nextCover } from "@/lib/video/cover-music"
import { countKinds, REVIEW_KIND_LABELS, rowsToCheck, toCheckWords, type ReviewKind, type ReviewRow } from "@/lib/video/review-list"
import { asSentence } from "@/lib/video/as-sentence"
import { sourceMsAt } from "@/lib/video/clip-playback"
import { formatClock } from "@/lib/video/timeline-utils"

/** How loud a loud burst plays after Lower: a quarter of its level, about 12 dB down. */
const LOWERED_VOLUME = 0.25

/** The dot beside each kind. Music, Loud and Shaky are Tyler's picture of 19 Dec 2026. */
const KIND_DOTS: Record<ReviewKind, string> = {
  still: "bg-slate-400",
  fumble: "bg-rose-500",
  loud: "bg-orange-600",
  dark: "bg-stone-700 dark:bg-stone-500",
  bright: "bg-amber-400",
  shaky: "bg-violet-600",
  blurry: "bg-teal-500",
  music: "bg-blue-600",
  marked: "bg-foreground",
}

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
  const { rows, files } = useReviewRows()
  const settings = useWalkEditSettings()
  const toCheck = rowsToCheck(rows).length
  const kinds = countKinds(rows)
  const [picked, setPicked] = React.useState<ReviewKind | null>(null)
  // The last row of the picked kind went (cut, or kept), so the list goes back to All.
  if (picked && !kinds.some(([kind]) => kind === picked)) setPicked(null)
  const shown = picked ? rows.filter((row) => row.kind === picked) : rows

  function cut(row: ReviewRow) {
    if (store.refuseIfLocked()) return
    dispatch({
      type: "REVIEW_CUT",
      stretches: [{ startMs: row.startMs, endMs: row.endMs }],
      markIds: row.markId ? [row.markId] : [],
    })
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
    <ToolPanelFrame back={back} title="Trim clips" count={toCheck ? toCheckWords(toCheck) : undefined}>
      <div className="@container/review grid grid-cols-[minmax(0,1fr)]">
        {/* The panel's one section, so no card round it. */}
        <ToolCard
          solo
          icon={<ScissorsIcon />}
          id="tools-review-stretches"
          title="Stretches"
          description={
            <>
              Spots worth a look, in time order. To add your own while it plays, press <Key>I</Key> at the start and <Key>O</Key> at the end.
            </>
          }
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
                <div role="group" aria-label="Which kinds" className="flex flex-wrap gap-2">
                  <KindButton label="All" count={rows.length} pressed={picked === null} onClick={() => setPicked(null)} />
                  {kinds.map(([kind, count]) => (
                    <KindButton key={kind} label={REVIEW_KIND_LABELS[kind]} count={count} pressed={picked === kind} onClick={() => setPicked(kind)} />
                  ))}
                </div>
                {/* Out to the panel's edges, past the body's 15px, so each line runs the panel's whole width. */}
                <ul className="-mx-3.75 border-t">
                  {shown.map((row) => (
                    <ReviewRowItem
                      key={row.key}
                      row={row}
                      clip={clipFor(tracks, row)}
                      onPlay={() => play(row)}
                      onCut={() => cut(row)}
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

/** One kind's filter, as the Subtitles panel draws its own. */
function KindButton({ label, count, pressed, onClick }: { label: string; count: number; pressed: boolean; onClick: () => void }) {
  return (
    <Button type="button" size="sm" variant={pressed ? "default" : "secondary"} aria-pressed={pressed} className="rounded-full" onClick={onClick}>
      {label}
      <span className="tabular-nums opacity-60">{count}</span>
    </Button>
  )
}

/** A key to press, drawn as one. */
function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded-md border border-b-2 bg-background px-1.5 py-0.5 font-sans text-xs font-medium text-foreground">{children}</kbd>
  )
}

function ReviewRowItem({
  row,
  clip,
  onPlay,
  onCut,
  onKeep,
  onLower,
  onCover,
  onSteady,
}: {
  row: ReviewRow
  clip: EditorClip | null
  onPlay: () => void
  onCut: () => void
  onKeep: () => void
  onLower?: () => void
  onCover?: () => void
  onSteady?: () => void
}) {
  const label = REVIEW_KIND_LABELS[row.kind]
  const seconds = Math.max(1, Math.round((row.endMs - row.startMs) / 1000))
  const [from, to] = [formatClock(row.startMs), formatClock(row.endMs)]
  // Read out with the stretch's times, so a screen reader hears which row each button is on.
  const where = `${from} to ${to}`
  return (
    <li className="flex flex-wrap items-center gap-2 border-b px-3.75 py-2.5 @[19rem]/review:flex-nowrap @[19rem]/review:gap-3">
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 @[19rem]/review:gap-3"
        onClick={onPlay}
        aria-label={`Play ${label}, ${where}`}
      >
        <RowPicture clip={clip} atMs={row.startMs} />
        <span className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", KIND_DOTS[row.kind])} />
            {label}
            {row.covered ? <Badge variant="outline">Covered</Badge> : null}
          </span>
          {/* The length drops under the times in a narrow panel rather than being cut. */}
          <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground tabular-nums">
            <span className="whitespace-nowrap">{`${from}–${to}`}</span>
            <span className="hidden @[19rem]/review:inline">·</span>
            <span className="whitespace-nowrap">{seconds} s</span>
          </span>
        </span>
      </button>
      {/* One grey box of icons, named on hover. In a narrow panel it is a row of its own under the words. */}
      <div className="flex w-full shrink-0 justify-around rounded-lg bg-muted p-1 @[19rem]/review:w-auto">
        <RowAction name="Cut" where={where} icon={<ScissorsIcon />} onClick={onCut} />
        {onLower ? <RowAction name="Lower" where={where} icon={<Volume1Icon />} onClick={onLower} /> : null}
        {onCover ? (
          <RowAction name={row.covered ? "Try another cover" : "Cover"} where={where} icon={<AudioLinesIcon />} onClick={onCover} />
        ) : null}
        {onSteady ? <RowAction name="Steady" where={where} icon={<WavesIcon />} onClick={onSteady} /> : null}
        <RowAction name="Keep" where={where} icon={<CheckIcon />} onClick={onKeep} />
      </div>
    </li>
  )
}

function RowAction({ name, where, icon, onClick }: { name: string; where: string; icon: React.ReactNode; onClick: () => void }) {
  return (
    <Hint label={name}>
      <Button type="button" variant="ghost" size="icon-sm" className="hover:bg-background" aria-label={`${name} ${where}`} onClick={onClick}>
        {icon}
      </Button>
    </Hint>
  )
}

/** The footage at the row's start, from its own file. */
function RowPicture({ clip, atMs }: { clip: EditorClip | null; atMs: number }) {
  const fileMs = clip ? sourceMsAt(clip, atMs - clip.startMs) : 0
  return (
    <span className="relative h-9 w-14 shrink-0 overflow-hidden rounded-md bg-muted @[19rem]/review:h-12 @[19rem]/review:w-19" aria-hidden>
      {clip?.url ? (
        <video src={`${clip.url}#t=${(Math.max(0, fileMs) / 1000).toFixed(2)}`} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : null}
      {/* Clicking the row plays the stretch; the mark says so. */}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-5 place-items-center rounded-full bg-white/90 @[19rem]/review:size-6">
          <PlayIcon className="size-2.5 fill-black text-black" />
        </span>
      </span>
    </span>
  )
}
