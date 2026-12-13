import * as React from "react"

import { useEditorRuntime, type EditorClip } from "@/components/video-editor/editor-store"
import { clipScale, MIN_CLIP_SCALE } from "@/lib/video/clip-size"
import { MAX_PICTURE_IN_PICTURE_SCALE, resizesInPlayer } from "@/lib/video/video-layouts"

const CORNERS = [
  { id: "top-left", across: "left", down: "top", label: "top left" },
  { id: "top-right", across: "right", down: "top", label: "top right" },
  { id: "bottom-left", across: "left", down: "bottom", label: "bottom left" },
  { id: "bottom-right", across: "right", down: "bottom", label: "bottom right" },
] as const

/**
 * The four white corners on a picked picture or video smaller than the frame
 * (Tyler, 5 Dec 2026, frame card rework Part 10: "Resize in the player",
 * "Keeps its shape"). Dragging one grows or shrinks the clip evenly about its
 * middle, so a circle stays a circle, and the Size slider follows. One drag is
 * one undo step: the first change is kept for undo and the rest ride on it.
 * Escape mid-drag drops that step and the clip is its old size again
 * (Polish/14 Part 9).
 * A clip in a split has no corners, since its half sets its size.
 *
 * `box` is the clip's box on the stage in percent, as `pictureBoxCss` gives it.
 */
export function PictureResizeHandles({
  clip,
  box,
  stageRef,
  zIndex,
}: {
  clip: EditorClip
  box: { left: string; top: string; width: string; height: string }
  stageRef: React.RefObject<HTMLDivElement | null>
  zIndex: number
}) {
  const { dispatch } = useEditorRuntime()
  const drag = React.useRef<{ centerX: number; centerY: number; startDistance: number; startScale: number; moved: boolean } | null>(null)
  React.useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      const current = drag.current
      if (event.key !== "Escape" || !current) return
      event.preventDefault()
      event.stopPropagation()
      drag.current = null
      if (current.moved) dispatch({ type: "DROP_LAST_STEP" })
    }
    window.addEventListener("keydown", onEscape, true)
    return () => window.removeEventListener("keydown", onEscape, true)
  }, [dispatch])
  if (!resizesInPlayer(clip)) return null

  function down(event: React.PointerEvent) {
    if (event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    const stage = stageRef.current
    if (!stage) return
    const rect = stage.getBoundingClientRect()
    const centerX = rect.left + (clip.x ?? 0.5) * rect.width
    const centerY = rect.top + (clip.y ?? 0.5) * rect.height
    const startDistance = Math.hypot(event.clientX - centerX, event.clientY - centerY)
    if (startDistance < 1) return
    drag.current = { centerX, centerY, startDistance, startScale: clipScale(clip), moved: false }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }

  function move(event: React.PointerEvent) {
    const current = drag.current
    if (!current) return
    const distance = Math.hypot(event.clientX - current.centerX, event.clientY - current.centerY)
    const next = Math.round(
      Math.min(MAX_PICTURE_IN_PICTURE_SCALE, Math.max(MIN_CLIP_SCALE, (current.startScale * distance) / current.startDistance)) * 100
    ) / 100
    if (next === clipScale(clip)) return
    dispatch({ type: "UPDATE_CLIP", clipId: clip.id, patch: { scale: next }, transient: current.moved })
    current.moved = true
  }

  function up(event: React.PointerEvent) {
    if (!drag.current) return
    drag.current = null
    ;(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId)
  }

  return (
    <>
      {CORNERS.map((corner) => (
        <div
          key={corner.id}
          data-resize-corner={corner.id}
          aria-label={`Resize from the ${corner.label} corner`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 touch-none rounded-[2px] border border-black/70 bg-white select-none"
          style={{
            left: corner.across === "left" ? box.left : `calc(${box.left} + ${box.width})`,
            top: corner.down === "top" ? box.top : `calc(${box.top} + ${box.height})`,
            cursor: corner.id === "top-left" || corner.id === "bottom-right" ? "nwse-resize" : "nesw-resize",
            zIndex,
          }}
        />
      ))}
    </>
  )
}
