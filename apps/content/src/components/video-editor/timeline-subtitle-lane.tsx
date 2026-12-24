import * as React from "react"
import { SubtitlesIcon } from "lucide-react"

import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useSubtitlesUi } from "@/components/video-editor/subtitles-ui"
import { Hint } from "@/components/video-assets/hint"
import { nearestSnap, snapThresholdMs } from "@/lib/video/timeline-snapping"
import { msToPx, pxToMs } from "@/lib/video/timeline-utils"
import type { TimelineWindow } from "@/lib/video/timeline-virtualization"
import { changeSubtitle, MIN_SUBTITLE_MS, subtitleRoom, subtitleTime, type Subtitle } from "@/lib/video/subtitles"

/**
 * The subtitle lane (`workspace/docs/subtitles.md`, Part 4): the video's
 * subtitles as blocks on a lane of their own, right under the ruler and above
 * every other lane. It shows once the video has a line or the Subtitles tab is
 * open, holds nothing but subtitles, and no clip tool touches it.
 *
 * Dragging a block moves its line and dragging an edge changes its start or
 * end, snapping to clip edges, the playhead and the other lines, and
 * never past the line beside it. The drag is drawn here and saved once on
 * release, so one Undo puts it back. A click picks its row in the Subtitles
 * tab, and a double click puts the cursor in its words.
 */

export const SUBTITLE_LANE_H = 30
/** How wide an edge's grip is, inside the block. */
const EDGE_PX = 6

/** Whether the lane is drawn: the video has a line, or the Subtitles tab is open. */
export function useSubtitleLaneShown() {
  const ui = useSubtitlesUi()
  const count = useEditorSelector((state) => state.subtitles.length)
  return Boolean(ui) && (count > 0 || Boolean(ui?.tabOpen))
}

export function SubtitleLane({
  pps,
  range,
  gutterPx,
  readOnly,
  guide,
  seek,
}: {
  pps: number
  range: TimelineWindow
  gutterPx: number
  readOnly: boolean
  guide: { show: (leftPx: number) => void; hide: () => void }
  /** The same handlers the lanes use, so a press on empty lane moves the playhead. */
  seek: {
    down: (event: React.PointerEvent) => void
    move: (event: React.PointerEvent) => void
    up: (event: React.PointerEvent) => void
    cancel: (event: React.PointerEvent) => void
  }
}) {
  const lines = useEditorSelector((state) => state.subtitles)
  // The lines are kept in time order, so the next one's start is the one after it.
  const shown = lines
    .map((line, index) => ({ line, nextStartMs: lines[index + 1]?.startMs ?? null }))
    .filter(({ line }) => line.endMs >= range.startMs && line.startMs <= range.endMs)
  return (
    <div data-subtitle-lane style={{ display: "flex", height: SUBTITLE_LANE_H }} aria-label="Subtitle track">
      <div
        className="flex items-center gap-1.5 text-[10px] font-medium text-muted-foreground"
        style={{
          width: gutterPx,
          flex: "none",
          padding: "0 10px",
          background: "var(--panel)",
          position: "sticky",
          left: 0,
          zIndex: 2,
        }}
      >
        <SubtitlesIcon size={13} aria-hidden />
        Subtitles
      </div>
      <div
        onPointerDown={seek.down}
        onPointerMove={seek.move}
        onPointerUp={seek.up}
        onPointerCancel={seek.cancel}
        onLostPointerCapture={seek.cancel}
        style={{ position: "relative", flex: 1 }}
      >
        {shown.map(({ line, nextStartMs }) => (
          <SubtitleBlock
            key={line.id}
            line={line}
            nextStartMs={nextStartMs}
            pps={pps}
            gutterPx={gutterPx}
            readOnly={readOnly}
            guide={guide}
          />
        ))}
      </div>
    </div>
  )
}

type Drag = {
  mode: "move" | "start" | "end"
  pointerId: number
  startX: number
  moved: boolean
  room: { minMs: number; maxMs: number }
  candidates: number[]
  /** Stops listening for Escape, which puts the block back mid-drag. */
  stopEscape: () => void
}

/** The most a line's words reach past its block, so a short line still reads. */
const WORDS_MAX_PX = 320

function SubtitleBlock({
  line,
  nextStartMs,
  pps,
  gutterPx,
  readOnly,
  guide,
}: {
  line: Subtitle
  /** Where the next line starts, so these words stop before its block. Null for the last line. */
  nextStartMs: number | null
  pps: number
  gutterPx: number
  readOnly: boolean
  guide: { show: (leftPx: number) => void; hide: () => void }
}) {
  const { store, dispatch, clock } = useEditorRuntime()
  const ui = useSubtitlesUi()
  const drag = React.useRef<Drag | null>(null)
  const [preview, setPreview] = React.useState<{ startMs: number; endMs: number } | null>(null)
  // A block that goes away mid-drag takes its Escape listener with it.
  React.useEffect(() => () => drag.current?.stopEscape(), [])
  const startMs = preview?.startMs ?? line.startMs
  const endMs = preview?.endMs ?? line.endMs
  const picked = ui?.picked === line.id
  const label = `Subtitle from ${subtitleTime(line.startMs)} to ${subtitleTime(line.endMs)}: ${line.text.trim() || "no words yet"}`

  /** A press on the block, or on its words beside it, which only ever move the line. */
  function down(event: React.PointerEvent<HTMLElement>, wordsOnly = false) {
    if (event.button !== 0) return
    // A press on a block belongs to the block, never to the playhead.
    event.stopPropagation()
    if (readOnly) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left
    const edges = !wordsOnly && box.width > EDGE_PX * 3
    const mode = edges && x <= EDGE_PX ? "start" : edges && x >= box.width - EDGE_PX ? "end" : "move"
    const { tracks, subtitles } = store.getSnapshot().state
    // Escape mid-drag puts the block back and saves nothing. Caught before the
    // editor's own Escape, which would let go of the picked clips too.
    const onEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== "Escape") return
      keyEvent.preventDefault()
      keyEvent.stopPropagation()
      cancel()
    }
    window.addEventListener("keydown", onEscape, true)
    drag.current = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      moved: false,
      room: subtitleRoom(subtitles, line.id),
      candidates: [
        0,
        clock.getTime(),
        ...tracks.flatMap((track) => track.clips.flatMap((clip) => [clip.startMs, clip.startMs + clip.durationMs])),
        ...subtitles.filter((other) => other.id !== line.id).flatMap((other) => [other.startMs, other.endMs]),
      ].sort((a, b) => a - b),
      stopEscape: () => window.removeEventListener("keydown", onEscape, true),
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function where(active: Drag, event: React.PointerEvent) {
    const delta = pxToMs(event.clientX - active.startX, pps)
    const threshold = event.altKey ? 0 : snapThresholdMs(pps)
    const snap = (ms: number) => nearestSnap(active.candidates, ms, threshold)
    const { minMs, maxMs } = active.room
    if (active.mode === "start") {
      const wanted = line.startMs + delta
      const hit = snap(wanted)
      const start = Math.round(Math.min(line.endMs - MIN_SUBTITLE_MS, Math.max(minMs, hit ?? wanted)))
      return { startMs: start, endMs: line.endMs, guideMs: hit === start ? hit : null }
    }
    if (active.mode === "end") {
      const wanted = line.endMs + delta
      const hit = snap(wanted)
      const end = Math.round(Math.max(line.startMs + MIN_SUBTITLE_MS, Math.min(maxMs, hit ?? wanted)))
      return { startMs: line.startMs, endMs: end, guideMs: hit === end ? hit : null }
    }
    const length = line.endMs - line.startMs
    const wanted = line.startMs + delta
    // Either edge may land on something; the start is tried first.
    const startHit = snap(wanted)
    const endHit = startHit === null ? snap(wanted + length) : null
    const start = startHit ?? (endHit !== null ? endHit - length : wanted)
    const clamped = Math.round(Math.min(Math.max(start, minMs), maxMs - length))
    const guideMs = clamped === start ? (startHit ?? endHit) : null
    return { startMs: clamped, endMs: clamped + length, guideMs }
  }

  function move(event: React.PointerEvent) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    if (!active.moved && Math.abs(event.clientX - active.startX) < 4) return
    active.moved = true
    const next = where(active, event)
    setPreview({ startMs: next.startMs, endMs: next.endMs })
    if (next.guideMs === null) guide.hide()
    else guide.show(gutterPx + msToPx(next.guideMs, pps))
  }

  function up(event: React.PointerEvent) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    active.stopEscape()
    drag.current = null
    guide.hide()
    setPreview(null)
    if (!active.moved) {
      // The clips picked before are let go, or Delete would take them away
      // while this line looks picked.
      dispatch({ type: "SELECT_CLIP", clipId: null })
      ui?.pick(line.id)
      ui?.openTab()
      return
    }
    const next = where(active, event)
    if (next.startMs === line.startMs && next.endMs === line.endMs) return
    dispatch({
      type: "SET_SUBTITLES",
      subtitles: changeSubtitle(store.getSnapshot().state.subtitles, line.id, { startMs: next.startMs, endMs: next.endMs }),
    })
  }

  function cancel() {
    drag.current?.stopEscape()
    drag.current = null
    guide.hide()
    setPreview(null)
  }

  const leftPx = msToPx(startMs, pps)
  const widthPx = Math.max(4, msToPx(endMs - startMs, pps))
  // The words start in the block and run on past a short one, up to the next
  // line's block (Tyler, 5 Dec 2026: "this needs to show the caption").
  const roomPx = nextStartMs === null ? WORDS_MAX_PX : Math.max(widthPx, msToPx(nextStartMs - startMs, pps)) - 8
  const words = line.text.trim()
  return (
    <>
      {words && roomPx > 12 ? (
        // The words drag the line too (Tyler, 5 Dec 2026: "i cant drag the text box?"), since a
        // short line's block is a sliver beside them. Drawn first, so over the block itself the
        // block wins and keeps its edges for changing the start and end.
        <span
          aria-hidden
          data-subtitle-words={line.id}
          onPointerDown={(event) => down(event, true)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onDoubleClick={() => ui?.focusWords(line.id)}
          className="absolute top-1 bottom-1 flex items-center px-1.5 text-[11px] leading-none text-foreground select-none"
          style={{
            left: leftPx,
            maxWidth: Math.min(WORDS_MAX_PX, roomPx),
            cursor: readOnly ? "default" : "grab",
            touchAction: "none",
          }}
        >
          <span className="truncate">{words}</span>
        </span>
      ) : null}
      <Hint label={words || "No words yet"}>
        <button
          type="button"
          data-subtitle-block={line.id}
          aria-label={label}
          aria-pressed={picked}
          onPointerDown={(event) => down(event)}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onDoubleClick={() => ui?.focusWords(line.id)}
          className="absolute top-1 bottom-1 min-w-1 overflow-hidden rounded-sm border focus-visible:outline-2 focus-visible:outline-ring"
          style={{
            left: leftPx,
            width: widthPx,
            cursor: readOnly ? "default" : "grab",
            touchAction: "none",
            background: "color-mix(in oklch, var(--acc), transparent 82%)",
            borderColor: picked ? "var(--acc)" : "color-mix(in oklch, var(--acc), transparent 55%)",
            boxShadow: picked ? "0 0 0 1px var(--acc)" : undefined,
          }}
        >
          {readOnly ? null : (
            <>
              <span aria-hidden className="absolute inset-y-0 left-0 cursor-col-resize" style={{ width: EDGE_PX }} />
              <span aria-hidden className="absolute inset-y-0 right-0 cursor-col-resize" style={{ width: EDGE_PX }} />
    </>
        )}
      </button>
    </Hint>
    </>
  )
}
