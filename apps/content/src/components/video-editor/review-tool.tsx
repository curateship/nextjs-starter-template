import * as React from "react"
import { AudioLinesIcon, CheckIcon, Loader2Icon, PlayIcon, RotateCcw, ScanSearchIcon, ScissorsIcon, Volume1Icon, Volume2Icon, WavesIcon, WindIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import { ToolCard, ToolPanelFrame } from "@/components/video-editor/tool-panel-frame"
import { useEditorRuntime, useEditorSelector, type EditorClip, type EditorTrack } from "@/components/video-editor/editor-store"
import { clipSteadyKey, retrySteadyCopy, useSteadyCopies } from "@/components/video-editor/steady-copy-store"
import { fileIsScanning, startWalkScans, useReviewRows, type FileScan } from "@/components/video-editor/use-review-rows"
import { saveFinderLevel, useWalkEditSettings } from "@/components/video-editor/use-walk-edit-settings"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { COVER_NO_ROOM, layCover, nextCover } from "@/lib/video/cover-music"
import {
  countKinds,
  LOWERED_VOLUME,
  REVIEW_KIND_LABELS,
  rowsToCheck,
  toCheckWords,
  WINDY_FIX_STRENGTH,
  type ReviewKind,
  type ReviewRow,
} from "@/lib/video/review-list"
import { CHOICES_COUNTED, levelOffer } from "@/lib/video/review-marks"
import { asSentence } from "@/lib/video/as-sentence"
import { sourceMsAt } from "@/lib/video/clip-playback"
import { formatClock } from "@/lib/video/timeline-utils"
import type { FinderId } from "@/lib/video/walk-edit-settings"
import type { SteadyCopyState } from "@/lib/api/video/steady-copies"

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
  windy: "bg-cyan-500",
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
  const choices = useEditorSelector((state) => state.reviewChoices)
  const offer = levelOffer(choices, settings)
  const toCheck = rowsToCheck(rows).length
  const kinds = countKinds(rows)
  const [picked, setPicked] = React.useState<ReviewKind | null>(null)
  // The last row of the picked kind went (cut, or kept), so the list goes back to All.
  if (picked && !kinds.some(([kind]) => kind === picked)) setPicked(null)
  const shown = picked ? rows.filter((row) => row.kind === picked) : rows
  const steadied = React.useMemo(
    () => tracks.flatMap((track) => track.clips.filter((clip) => clip.kind === "video" && clip.steady && clip.mediaId)),
    [tracks]
  )
  const steadyStates = useSteadyCopies(steadied)
  const steadyOf = (row: ReviewRow) => {
    const clip = row.steadied ? steadied.find((each) => each.id === row.clipId) : undefined
    return clip ? (steadyStates.get(clipSteadyKey(clip))?.status ?? "preparing") : undefined
  }

  function cut(row: ReviewRow) {
    if (store.refuseIfLocked()) return
    const before = store.getSnapshot().state.tracks
    const atMs = clock.getTime()
    dispatch({
      type: "REVIEW_CUT",
      stretches: [{ startMs: row.startMs, endMs: row.endMs }],
      markIds: row.markId ? [row.markId] : [],
      kind: foundKind(row),
    })
    // The playhead goes to the join, or stays on the moment it was on when that moved up.
    if (store.getSnapshot().state.tracks === before || atMs <= row.startMs) return
    clock.seek(atMs < row.endMs ? row.startMs : atMs - (row.endMs - row.startMs))
  }
  function keep(row: ReviewRow) {
    if (store.refuseIfLocked()) return
    // One he fixed first was worth finding, so its Keep says nothing against the finder.
    const fixed = row.lowered || row.covered || row.steadied
    dispatch({ type: "REVIEW_KEEP", keys: row.markId ? [] : [row.key], markIds: row.markId ? [row.markId] : [], kind: fixed ? undefined : foundKind(row) })
  }
  async function listFewer({ kind, level }: NonNullable<typeof offer>) {
    if (store.refuseIfLocked()) return
    try {
      await saveFinderLevel(kind, level)
      dispatch({ type: "REVIEW_CHOICES_CLEAR", kind })
    } catch (error) {
      showErrorToast(error instanceof Error ? error.message : "The level could not be changed.")
    }
  }
  function notNow(kind: FinderId) {
    if (!store.refuseIfLocked()) dispatch({ type: "REVIEW_CHOICES_CLEAR", kind })
  }
  function change(row: ReviewRow, patch: { volume?: number; steady?: boolean; wind?: typeof WINDY_FIX_STRENGTH }) {
    if (!row.clipId || store.refuseIfLocked()) return
    dispatch({ type: "REVIEW_PATCH", clipId: row.clipId, startMs: row.startMs, endMs: row.endMs, patch })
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
    <ToolPanelFrame
      back={back}
      title="Trim clips"
      count={toCheck ? toCheckWords(toCheck) : undefined}
      foot={
        <>
          Spots worth a look, in time order. To add your own while it plays, press <Key>I</Key> at the start and <Key>O</Key> at the end.
        </>
      }
    >
      <div className="@container/review grid grid-cols-[minmax(0,1fr)]">
        {/* The panel's one section, so no card round it. */}
        <ToolCard solo icon={<ScissorsIcon />} id="tools-review-stretches" title="Stretches">
            {markOpen ? (
              <p className="text-sm font-medium" role="status">
                Marking. Press O where it ends, or Esc to drop it.
              </p>
            ) : null}
            <ScanStatus files={files} />
            <SteadyStatus clips={steadied} states={steadyStates} listed={new Set(rows.flatMap((row) => (row.steadied && row.clipId ? [row.clipId] : [])))} />
            {offer ? (
              <div className="grid gap-2" role="status">
                <p className="text-sm">
                  You kept {offer.keeps} of the last {CHOICES_COUNTED} {REVIEW_KIND_LABELS[offer.kind]} finds.{" "}
                  <span className="text-muted-foreground">This changes {REVIEW_KIND_LABELS[offer.kind]} for every video.</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void listFewer(offer)}>
                    {/* From Finds more, one level nearer is Medium, not the worst alone. */}
                    {offer.level === "low" ? "List only the worst" : "List fewer"}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => notNow(offer.kind)}>
                    Not now
                  </Button>
                </div>
              </div>
            ) : null}
            {rows.length ? (
              <>
                <div role="group" aria-label="Which kinds" className="flex flex-wrap gap-2">
                  <KindButton label="All" count={rows.length} pressed={picked === null} onClick={() => setPicked(null)} />
                  {kinds.map(([kind, count]) => (
                    <KindButton key={kind} label={REVIEW_KIND_LABELS[kind]} count={count} pressed={picked === kind} onClick={() => setPicked(kind)} />
                  ))}
                </div>
                {/* Out to the panel's edges, past the body's 15px, so each line runs the panel's whole width and the last
                    row ends on the note's own line. */}
                <ul className="-mx-3.75 -mb-3.75 border-t">
                  {shown.map((row, index) => (
                    <ReviewRowItem
                      // A find a cut runs through is a row for each piece, all with the find's one key.
                      key={`${row.key}#${shown.slice(0, index).filter((before) => before.key === row.key).length}`}
                      row={row}
                      steady={steadyOf(row)}
                      clip={clipFor(tracks, row)}
                      onPlay={() => play(row)}
                      onCut={() => cut(row)}
                      onKeep={() => keep(row)}
                      onLower={
                        (row.kind === "loud" || row.kind === "music") && row.clipId
                          ? () => change(row, { volume: row.lowered ? 1 : LOWERED_VOLUME })
                          : undefined
                      }
                      // A cover plays at its footage's level, so lowered music goes back to full volume first.
                      onCover={row.kind === "music" && row.clipId && !row.lowered ? () => cover(row) : undefined}
                      onSteady={row.kind === "shaky" && row.clipId ? () => change(row, { steady: row.steadied ? undefined : true }) : undefined}
                      // Lower wind noise at Medium on this stretch alone (Tyler, 23 Dec 2026: "Lower wind, Medium").
                      onWind={row.kind === "windy" && row.clipId ? () => change(row, { wind: row.lowered ? undefined : WINDY_FIX_STRENGTH }) : undefined}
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

/** The finder that found a row; none for a stretch marked by hand. */
function foundKind(row: ReviewRow): FinderId | undefined {
  return row.kind === "marked" ? undefined : row.kind
}

function emptyWords(files: FileScan[]) {
  if (!files.length) return "Nothing to trim: there is no footage on the timeline."
  if (files.some((file) => file.state?.status === "ready")) return "Nothing found. Every stretch was cut, kept, or looked fine."
  return "Nothing found yet. The list fills in once the footage is scanned."
}

/** Which footage files are scanned, being scanned, not scanned, or failed, with Scan and Try again. */
function ScanStatus({ files }: { files: FileScan[] }) {
  const unscanned = files.filter((file) => file.state?.status === "none")
  const scanning = files.filter(fileIsScanning)
  const failed = files.filter((file) => file.state?.status === "failed")
  // Scanned before the Music finder, with sound to listen to (Features/08 Part 5): only a new scan finds music.
  const musicOn = useWalkEditSettings().finders.music.on
  const beforeMusic = musicOn
    ? files.filter((file) => file.state?.status === "ready" && !file.state.again && file.state.metrics.loud.length > 0 && !file.state.metrics.tone)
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
 * The steadied copies that need a line of their own: each that failed, with why, and each still being made for a
 * clip with no row saying so (kept, or steadied from its ⋮). A copy that is ready says nothing.
 */
function SteadyStatus({ clips, states, listed }: { clips: EditorClip[]; states: Map<string, SteadyCopyState>; listed: Set<string> }) {
  return (
    <>
      {clips.map((clip) => {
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
        if (state?.status === "ready" || listed.has(clip.id)) return null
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

/** What a steadied row says about its copy. */
const STEADY_WORDS: Record<SteadyCopyState["status"], string> = {
  preparing: "Steadying",
  ready: "Steadied",
  failed: "Not steady",
}

function ReviewRowItem({
  row,
  steady,
  clip,
  onPlay,
  onCut,
  onKeep,
  onLower,
  onCover,
  onSteady,
  onWind,
}: {
  row: ReviewRow
  /** Where the row's steadied copy stands, with Steady on. */
  steady?: SteadyCopyState["status"]
  clip: EditorClip | null
  onPlay: () => void
  onCut: () => void
  onKeep: () => void
  onLower?: () => void
  onCover?: () => void
  onSteady?: () => void
  onWind?: () => void
}) {
  const label = REVIEW_KIND_LABELS[row.kind]
  const seconds = Math.max(1, Math.round((row.endMs - row.startMs) / 1000))
  const [from, to] = [formatClock(row.startMs), formatClock(row.endMs)]
  // Read out with the stretch's times, so a screen reader hears which row each button is on.
  const where = `${from} to ${to}`
  return (
    <li className="flex flex-wrap items-center gap-2 border-b px-3.75 py-2.5 last:border-b-0 @[19rem]/review:flex-nowrap @[19rem]/review:gap-3">
      <button
        type="button"
        className="group/play flex min-w-0 flex-1 items-center gap-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 @[19rem]/review:gap-3"
        onClick={onPlay}
        aria-label={`Play ${label}, ${where}`}
      >
        <RowPicture clip={clip} atMs={row.startMs} seconds={seconds} />
        <span className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", KIND_DOTS[row.kind])} />
            {label}
            {row.covered ? <Badge variant="outline">Covered</Badge> : null}
            {row.lowered ? <Badge variant="outline">{row.kind === "windy" ? "Wind lowered" : "Lowered"}</Badge> : null}
            {steady ? (
              <Badge variant="outline" role="status" className="px-1.5 @[19rem]/review:px-2">
                {/* No room for the spinner beside the word in a narrow panel. */}
                {steady === "preparing" ? <Loader2Icon className="hidden motion-safe:animate-spin @[19rem]/review:block" aria-hidden /> : null}
                {STEADY_WORDS[steady]}
              </Badge>
            ) : null}
          </span>
          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">{`${from}–${to}`}</span>
          {steady === "preparing" ? <span className="text-xs text-muted-foreground">Plays as shot until ready</span> : null}
        </span>
      </button>
      {/* One grey box of icons, named on hover. In a narrow panel it is a row of its own under the words. */}
      <div className="flex w-full shrink-0 justify-around rounded-lg bg-muted p-1 @[19rem]/review:w-auto">
        <RowAction name="Cut" where={where} icon={<ScissorsIcon />} onClick={onCut} />
        {onLower ? (
          <RowAction name={row.lowered ? "Full volume" : "Lower"} where={where} icon={row.lowered ? <Volume2Icon /> : <Volume1Icon />} onClick={onLower} />
        ) : null}
        {onCover ? (
          <RowAction name={row.covered ? "Try another cover" : "Cover"} where={where} icon={<AudioLinesIcon />} onClick={onCover} />
        ) : null}
        {onSteady ? (
          <RowAction name={row.steadied ? "Turn Steady off" : "Steady"} where={where} icon={row.steadied ? <RotateCcw /> : <WavesIcon />} onClick={onSteady} />
        ) : null}
        {onWind ? (
          <RowAction name={row.lowered ? "Wind back" : "Lower wind"} where={where} icon={row.lowered ? <RotateCcw /> : <WindIcon />} onClick={onWind} />
        ) : null}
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

/** The footage at the row's start, from its own file, with the stretch's length in the corner. */
function RowPicture({ clip, atMs, seconds }: { clip: EditorClip | null; atMs: number; seconds: number }) {
  const fileMs = clip ? sourceMsAt(clip, atMs - clip.startMs) : 0
  return (
    <span className="relative h-9 w-14 shrink-0 overflow-hidden rounded-md bg-muted @[19rem]/review:h-12 @[19rem]/review:w-19" aria-hidden>
      {clip?.url ? (
        <video src={`${clip.url}#t=${(Math.max(0, fileMs) / 1000).toFixed(2)}`} muted playsInline preload="metadata" className="size-full object-cover" />
      ) : null}
      {/* It gives way to the play mark, which would sit on it. */}
      <span className="absolute right-0.5 bottom-0.5 rounded-sm bg-black/70 px-1 text-[10px] leading-4 font-medium text-white tabular-nums transition-opacity group-hover/play:opacity-0 group-focus-visible/play:opacity-0 @[19rem]/review:right-1 @[19rem]/review:bottom-1">
        {seconds}s
      </span>
      {/* Clicking the row plays the stretch; the mark says so while the pointer, or the keyboard, is on it. */}
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-5 place-items-center rounded-full bg-white/90 opacity-0 transition-opacity group-hover/play:opacity-100 group-focus-visible/play:opacity-100 @[19rem]/review:size-6">
          <PlayIcon className="size-2.5 fill-black text-black" />
        </span>
      </span>
    </span>
  )
}
