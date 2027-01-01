import * as React from "react"
import { TriangleAlertIcon } from "lucide-react"

import { textLinkClassName } from "@/components/content-app/text-link"
import { Button } from "@/components/ui/button"
import { Hint } from "@/components/video-assets/hint"
import { timelineDurationMs, useEditorSelector } from "@/components/video-editor/editor-store"
import { readDescriptionAhead, useKeptDescription } from "@/components/video-editor/subtitles-description"
import { useOpeningCheck } from "@/components/video-editor/use-subtitle-check"
import { useReviewRows } from "@/components/video-editor/use-review-rows"
import { useWordsToAvoid } from "@/components/video-editor/use-words-to-avoid"
import { findGaps, type Gap } from "@/lib/video/close-gaps"
import { clashNameWords, endScreenClashes, type EndScreenClash } from "@/lib/video/end-screen"
import { moveHint, type OpeningCheck } from "@/lib/video/opening-check"
import { rowsToCheck, toCheckWords } from "@/lib/video/review-list"
import { subtitleTime } from "@/lib/video/subtitles"
import type { AspectRatio, ProjectTimeline } from "@/lib/video/timeline-schema"
import { lacksTurnOnCc } from "@/lib/video/turn-on-cc"
import { formatClock } from "@/lib/video/timeline-utils"
import { wordsFoundInVideo } from "@/lib/video/words-to-avoid"

/** How many places a warning names before it says how many more. */
const NAMED = 4

/**
 * What the Export popover checks before the export (close-gaps.md, Part 4):
 * stretches where nothing plays, which would be black in the file, stretches
 * in Trim clips not decided, words or stickers YouTube's end screen would
 * cover (youtube/end-screen.md, Features/08 Part 3), words to avoid
 * (words-to-avoid.md), a name or a text clip made long ago included, a
 * wide video with subtitles and no "Turn on CC" text (turn-on-cc.ts,
 * Features/15 Part 5), and subtitles or a Subscribe button too soon after that
 * text (opening-check.ts, Features/18 Part 2). It only
 * warns; the export still goes ahead. Opened from Content, outside the
 * editor, it has no timeline to change, so it shows nothing.
 */
export function ExportChecks({
  videoId,
  name,
  tracks,
  aspect,
  outroMs,
  onCloseGaps,
  onSeek,
  onOpenReview,
  onAddTurnOnCc,
  onMoveSubtitles,
  onMoveSticker,
}: {
  videoId: string
  /** The video's name, checked for words to avoid with its words. */
  name: string
  tracks: ProjectTimeline["tracks"]
  aspect: AspectRatio
  /** How long the outro put on at export runs, which YouTube's end screen covers first. */
  outroMs: number
  onCloseGaps: () => void
  onSeek: (ms: number) => void
  onOpenReview: () => void
  /** Lays the "Turn on CC" text and picks it. */
  onAddTurnOnCc: () => void
  /** The subtitles that start too soon after the opening, and the ones they push along. */
  onMoveSubtitles: (move: NonNullable<OpeningCheck["move"]>) => void
  /** The Subscribe button that starts too soon after the text, with its sounds. */
  onMoveSticker: (clipId: string, to: { trackId: string; toMs: number }) => void
}) {
  const gaps = findGaps(tracks)
  // Stretches in Tools → Trim clips not cut, covered or kept yet (review-list.md, Part 20).
  const undecided = rowsToCheck(useReviewRows().rows).length
  const covered = endScreenClashes(tracks, aspect, timelineDurationMs(tracks), outroMs)
  const subtitles = useEditorSelector((state) => state.subtitles)
  const avoid = useWordsToAvoid()
  // The description may not have been opened yet. One that can't be read is left out: the Description tool says why.
  const description = useKeptDescription(videoId) ?? ""
  React.useEffect(() => {
    readDescriptionAhead(videoId).catch(() => undefined)
  }, [videoId])
  const wordsFound = React.useMemo(
    () => wordsFoundInVideo({ name, description, subtitles, tracks }, avoid),
    [avoid, description, name, subtitles, tracks]
  )
  const noTurnOnCc = lacksTurnOnCc({ aspect, subtitles, tracks })
  const { earlyIds, move, sticker } = useOpeningCheck()
  if (!gaps.length && !undecided && !covered.length && !wordsFound.length && !noTurnOnCc && !earlyIds.length && !sticker) return null
  return (
    <section className="grid gap-3" aria-label="Before you export">
      <h3 className="font-medium">Before you export</h3>
      {gaps.length ? (
        <>
          <div className="flex items-start gap-2 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
            <p>
              {gaps.length === 1 ? "1 gap with nothing playing, at " : `${gaps.length} gaps with nothing playing, at `}
              <Places gaps={gaps} onSeek={onSeek} />.
            </p>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={onCloseGaps}>
              Close gaps
            </Button>
          </div>
        </>
      ) : null}
      {undecided ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-start gap-2 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
            {toCheckWords(undecided)}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onOpenReview}>
            Open Trim clips
          </Button>
        </div>
      ) : null}
      {covered.length ? (
        <div className="flex items-start gap-2 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
          <p>
            YouTube&apos;s end screen covers <Covered clashes={covered} onSeek={onSeek} />.
          </p>
        </div>
      ) : null}
      {wordsFound.length ? (
        <div className="flex items-start gap-2 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
          <p className="min-w-0 break-words">
            Words to avoid. {wordsFound.map(({ place, words }) => `${place}: ${words.join(", ")}.`).join(" ")}
          </p>
        </div>
      ) : null}
      {noTurnOnCc ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-start gap-2 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
            No Turn on CC text. Viewers only see your subtitles with CC on.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onAddTurnOnCc}>
            Add it
          </Button>
        </div>
      ) : null}
      {sticker ? (
        <OpeningLine
          words={sticker.words}
          hint={sticker.move ? `Moves the button to ${subtitleTime(sticker.move.toMs)}, with its sounds.` : null}
          onMove={() => sticker.move && onMoveSticker(sticker.clipId, sticker.move)}
        />
      ) : null}
      {earlyIds.length ? (
        <OpeningLine
          words={earlyIds.length === 1 ? "1 subtitle starts too soon after the opening." : `${earlyIds.length} subtitles start too soon after the opening.`}
          hint={move ? moveHint(move, earlyIds.length === 1 ? "it" : "the first") : null}
          onMove={() => move && onMoveSubtitles(move)}
        />
      ) : null}
      <p className="text-sm text-muted-foreground">The export can still go ahead.</p>
    </section>
  )
}

/** Something in the opening that comes in too soon, with Move it, or why there is none. */
function OpeningLine({ words, hint, onMove }: { words: string; hint: string | null; onMove: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="flex min-w-0 items-start gap-2 text-sm">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-(--warn)" aria-hidden />
        <span>
          {words}
          {hint ? null : " There is no room to move it."}
        </span>
      </p>
      {hint ? (
        <Hint label={hint}>
          <Button type="button" variant="outline" size="sm" onClick={onMove}>
            Move it
          </Button>
        </Hint>
      ) : null}
    </div>
  )
}

/** "4:10, 12:32 and 2 more", each time a button that moves the playhead there. */
function Places({ gaps, onSeek }: { gaps: Gap[]; onSeek: (ms: number) => void }) {
  const named = gaps.slice(0, NAMED)
  const more = gaps.length - named.length
  return (
    <>
      {named.map((gap, index) => (
        <span key={gap.startMs}>
          {index > 0 ? (index === named.length - 1 && !more ? " and " : ", ") : null}
          <button
            type="button"
            className={textLinkClassName}
            aria-label={`Go to the gap at ${formatClock(gap.startMs)}`}
            onClick={() => onSeek(gap.startMs)}
          >
            {formatClock(gap.startMs)}
          </button>
        </span>
      ))}
      {more ? ` and ${more} more` : null}
    </>
  )
}

/**
 * "\"Thanks for walking\" under Subscribe at 12:01", each time a button that moves the playhead there. The name is
 * quoted and cut short; the button's label keeps it whole.
 */
function Covered({ clashes, onSeek }: { clashes: EndScreenClash[]; onSeek: (ms: number) => void }) {
  const named = clashes.slice(0, NAMED)
  const more = clashes.length - named.length
  return (
    <>
      {named.map((clash, index) => (
        <span key={clash.clipId}>
          {index > 0 ? (index === named.length - 1 && !more ? " and " : ", ") : null}
          {clashNameWords(clash.name)} under {clash.box.label} at{" "}
          <button
            type="button"
            className={textLinkClassName}
            aria-label={`Go to ${clash.name || "the clip"} at ${formatClock(clash.atMs)}`}
            onClick={() => onSeek(clash.atMs)}
          >
            {formatClock(clash.atMs)}
          </button>
        </span>
      ))}
      {more ? ` and ${more} more` : null}
    </>
  )
}
