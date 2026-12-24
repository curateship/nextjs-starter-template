import * as React from "react"

import {
  useEditorRuntime,
  type EditorClip,
} from "@/components/video-editor/editor-store"
import {
  cornerFadeFromDrag,
  cornerFadeKeys,
  cornerFadeMs,
  fitFadePair,
} from "@/lib/video/clip-fades"
import { msToPx, pxToMs } from "@/lib/video/timeline-utils"

type End = "in" | "out"

/**
 * A handle in each top corner of a clip on the timeline. Dragging one in
 * from the edge fades the clip in or out, the way DaVinci Resolve does it,
 * and the faded part is shaded with a slope from the corner (clip-fades.md).
 *
 * The handles set the same fades as the sliders on the right. A drag is drawn
 * here and saved once on release, so one Undo puts it back.
 */
export function ClipFadeHandles({
  clip,
  pps,
  widthPx,
  selected,
  editable,
}: {
  clip: EditorClip
  pps: number
  widthPx: number
  selected: boolean
  /** Off on a locked lane, a read-only project and with the cut tool on. */
  editable: boolean
}) {
  const { dispatch } = useEditorRuntime()
  const drag = React.useRef<{
    end: End
    pointerId: number
    startX: number
    originMs: number
    // A press that never travels 4px is a click: it picks the clip and
    // saves nothing, like a click on the clip's body.
    moved: boolean
    /** Stops listening for Escape, which puts the fade back mid-drag. */
    stopEscape: () => void
  } | null>(null)
  // A clip that goes away mid-drag takes its Escape listener with it.
  React.useEffect(() => () => drag.current?.stopEscape(), [])
  const [draft, setDraft] = React.useState<{
    end: End
    ms: number | undefined
  } | null>(null)

  const hasFades = cornerFadeKeys(clip.kind, "in").length > 0
  if (!hasFades) return null

  const storedIn = cornerFadeMs(clip, "in")
  const storedOut = cornerFadeMs(clip, "out")
  const wantedIn = draft?.end === "in" ? (draft.ms ?? 0) : storedIn
  const wantedOut = draft?.end === "out" ? (draft.ms ?? 0) : storedOut
  // Drawn as they play: two fades longer than the clip meet in the middle.
  const shown = fitFadePair(wantedIn, wantedOut, clip.durationMs)
  const inPx = msToPx(shown.inMs, pps)
  const outPx = msToPx(shown.outMs, pps)

  // A clip too thin to grab two corners of shows only the fades it has.
  const roomForHandles = editable && widthPx >= 28

  function down(end: End) {
    return (event: React.PointerEvent<HTMLSpanElement>) => {
      if (event.button !== 0) return
      // The handle's press is the handle's, never the clip's move.
      event.stopPropagation()
      dispatch({ type: "SELECT_CLIP", clipId: clip.id })
      // Escape mid-drag puts the fade back and saves nothing. Caught before
      // the editor's own Escape, which would let go of the clip too.
      const onEscape = (keyEvent: KeyboardEvent) => {
        if (keyEvent.key !== "Escape") return
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        cancel()
      }
      window.addEventListener("keydown", onEscape, true)
      drag.current = {
        end,
        pointerId: event.pointerId,
        startX: event.clientX,
        originMs: end === "in" ? shown.inMs : shown.outMs,
        moved: false,
        stopEscape: () => window.removeEventListener("keydown", onEscape, true),
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    }
  }
  // One place turns a pointer position into the fade it means, so the label
  // being watched and the value saved on release can never disagree.
  function fadeAt(
    active: NonNullable<typeof drag.current>,
    clientX: number
  ): number | undefined {
    // In from the left edge is to the right; in from the right edge is to the left.
    const delta = pxToMs(clientX - active.startX, pps)
    const distance = Math.max(
      0,
      active.originMs + (active.end === "in" ? delta : -delta)
    )
    return cornerFadeFromDrag(distance, clip.durationMs)
  }
  function move(event: React.PointerEvent) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    event.stopPropagation()
    if (!active.moved && Math.abs(event.clientX - active.startX) < 4) return
    active.moved = true
    setDraft({ end: active.end, ms: fadeAt(active, event.clientX) })
  }
  function up(event: React.PointerEvent) {
    const active = drag.current
    if (!active || active.pointerId !== event.pointerId) return
    event.stopPropagation()
    active.stopEscape()
    drag.current = null
    setDraft(null)
    if (!active.moved) return
    const value = fadeAt(active, event.clientX)
    const patch: Partial<EditorClip> = {}
    for (const key of cornerFadeKeys(clip.kind, active.end)) {
      if (clip[key] !== value) patch[key] = value
    }
    if (Object.keys(patch).length === 0) return
    dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch })
  }
  function cancel() {
    drag.current?.stopEscape()
    drag.current = null
    setDraft(null)
  }

  const handle = (end: End) => {
    const offset = end === "in" ? inPx : outPx
    return (
      <span
        data-fade-handle={end}
        aria-hidden
        onPointerDown={down(end)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        className={
          draft || selected
            ? "absolute grid place-items-center"
            : "absolute grid place-items-center opacity-0 transition-opacity group-hover/clip:opacity-100"
        }
        style={{
          top: 0,
          // The grab area is 12px wide, centred on the fade's end and kept
          // inside the clip so the corner itself can always be caught.
          [end === "in" ? "left" : "right"]: Math.max(
            0,
            Math.min(widthPx - 12, offset - 6)
          ),
          width: 12,
          height: 12,
          zIndex: 5,
          cursor: "ew-resize",
          touchAction: "none",
        }}
      >
        <span
          style={{
            width: 7,
            height: 7,
            borderRadius: 2,
            background: "#fff",
            boxShadow: "0 0 0 1px rgba(0,0,0,.35), 0 1px 2px rgba(0,0,0,.4)",
          }}
        />
      </span>
    )
  }

  const slope = (end: End, px: number) =>
    px > 0 ? (
      <svg
        data-fade-shade={end}
        aria-hidden
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          [end === "in" ? "left" : "right"]: 0,
          width: px,
          height: "100%",
          pointerEvents: "none",
          zIndex: 3,
        }}
      >
        <polygon
          points={end === "in" ? "0,0 100,0 0,100" : "0,0 100,0 100,100"}
          fill="rgba(0,0,0,.42)"
        />
        <line
          x1={0}
          y1={end === "in" ? 100 : 0}
          x2={100}
          y2={end === "in" ? 0 : 100}
          stroke="rgba(255,255,255,.85)"
          strokeWidth={1.25}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    ) : null

  const draftLabel = draft
    ? `Fade ${draft.end} ${draft.ms === undefined ? "off" : `${(draft.ms / 1000).toFixed(1)}s`}`
    : null

  return (
    <>
      {slope("in", inPx)}
      {slope("out", outPx)}
      {roomForHandles ? handle("in") : null}
      {roomForHandles ? handle("out") : null}
      {draftLabel && draft ? (
        <span
          role="status"
          style={{
            position: "absolute",
            top: 13,
            [draft.end === "in" ? "left" : "right"]: Math.max(
              2,
              Math.min(widthPx - 70, (draft.end === "in" ? inPx : outPx) - 30)
            ),
            fontSize: 9,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            padding: "1px 5px",
            borderRadius: 5,
            background: "rgba(0,0,0,.7)",
            color: "#fff",
            whiteSpace: "nowrap",
            pointerEvents: "none",
            zIndex: 6,
          }}
        >
          {draftLabel}
        </span>
      ) : null}
    </>
  )
}
