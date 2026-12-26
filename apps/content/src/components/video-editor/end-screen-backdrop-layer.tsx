import * as React from "react"

import { CaptionText } from "@/components/video-editor/caption-text"
import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { textOverlayCss } from "@/components/video-editor/text-overlay-css"
import { useOutroLength } from "@/components/video-editor/use-intro-outro"
import { timelineEndMs } from "@/lib/video/ads"
import {
  BACKDROP_DARKNESS,
  BACKDROP_FRAME,
  BACKDROP_OUTLINE,
  BACKDROP_OUTLINES,
  backdropLevelAt,
  backdropPlace,
  backdropWords,
  type EndScreenBackdrop,
} from "@/lib/video/end-screen-backdrop"
import { END_SCREEN_ASPECT } from "@/lib/video/end-screen"

/**
 * The end screen backdrop on the player, as the export draws it
 * (`workspace/docs/youtube/end-screen.md`). It goes last among the clips, with
 * the stacking number of the track it sits on, so it covers that track and
 * nothing above it.
 */
export function EndScreenBackdropLayer({ backdrop, textScale }: { backdrop: EndScreenBackdrop; textScale: number }) {
  const { clock, videoId } = useEditorRuntime()
  const { project } = useProjectSettings()
  const tracks = useEditorSelector((state) => state.tracks)
  const aspect = useEditorSelector((state) => state.aspect)
  const outroMs = useOutroLength(videoId, project, aspect === END_SCREEN_ASPECT)
  const place = React.useMemo(() => backdropPlace(tracks, aspect, timelineEndMs(tracks), outroMs), [aspect, outroMs, tracks])
  const words = React.useMemo(() => backdropWords(backdrop), [backdrop])
  // Nought until it comes in and one once it is up, so it draws again only over the half second between.
  const level = React.useSyncExternalStore(
    clock.subscribe,
    () => (place ? backdropLevelAt(clock.getTime(), place.fromMs) : 0),
    () => 0
  )
  if (!place || level === 0) return null
  return (
    <div
      aria-hidden="true"
      data-end-screen-backdrop=""
      className="pointer-events-none absolute inset-0"
      style={{ zIndex: tracks.length - place.trackIndex, opacity: level }}
    >
      <div className="absolute inset-0 bg-black" style={{ opacity: BACKDROP_DARKNESS }} />
      <svg
        viewBox={`0 0 ${BACKDROP_FRAME.width} ${BACKDROP_FRAME.height}`}
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
        fill="none"
        stroke="#ffffff"
        strokeOpacity={BACKDROP_OUTLINE.opacity}
        strokeWidth={BACKDROP_OUTLINE.width}
      >
        {BACKDROP_OUTLINES.map((one) => (
          <rect key={one.id} x={one.x} y={one.y} width={one.width} height={one.height} rx={one.corner} />
        ))}
      </svg>
      {words.map((one) => (
        <div
          key={one.id}
          className="absolute w-max text-center font-semibold whitespace-pre-wrap"
          style={{ ...textOverlayCss({ ...one, y: one.bottom }, textScale), transform: "translate(-50%, -100%)" }}
        >
          <CaptionText clip={{ kind: "text", text: one.text }} />
        </div>
      ))}
    </div>
  )
}
