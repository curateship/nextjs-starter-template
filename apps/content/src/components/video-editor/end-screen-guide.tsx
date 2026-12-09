import * as React from "react"

import { useEditorRuntime } from "@/components/video-editor/editor-store"
import { useProjectSettings } from "@/components/video-editor/project-settings-context"
import { useOutroLength } from "@/components/video-editor/use-outro-length"
import { END_SCREEN_ASPECT, END_SCREEN_BOXES, inEndScreen } from "@/lib/video/end-screen"
import type { AspectRatio } from "@/lib/video/timeline-schema"

/**
 * Where YouTube's end screen sits, drawn faintly over the player while the
 * playhead is in a wide video's last 20 seconds (Features/08 Part 3;
 * `workspace/docs/youtube/end-screen.md`): the video box bottom left and the
 * round Subscribe bottom right, as Part 7 sets them on upload. Never part of
 * the export. The outro put on at export takes the first of the 20 seconds.
 * It reads the clock as a yes or no, so it draws again only when the
 * playhead crosses into or out of the end screen.
 */
export function EndScreenGuide({ aspect, durationMs }: { aspect: AspectRatio; durationMs: number }) {
  const { clock, videoId } = useEditorRuntime()
  const { project } = useProjectSettings()
  const wide = aspect === END_SCREEN_ASPECT
  const outroMs = useOutroLength(videoId, project.outro_media_id, wide)
  const showing = React.useSyncExternalStore(
    clock.subscribe,
    () => wide && inEndScreen(clock.getTime(), durationMs, outroMs),
    () => false
  )
  if (!showing) return null
  return (
    <div aria-hidden="true" data-end-screen-guide="" className="pointer-events-none absolute inset-0" style={{ zIndex: 94 }}>
      {END_SCREEN_BOXES.map((box) => (
        <div
          key={box.id}
          data-end-screen-box={box.id}
          className={`absolute flex items-center justify-center border border-dashed border-white/50 bg-black/20 text-xs font-medium text-white/80 ${box.id === "subscribe" ? "rounded-full" : "rounded-sm"}`}
          style={{ left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.width * 100}%`, height: `${box.height * 100}%` }}
        >
          {box.id === "subscribe" ? "Subscribe" : "End screen video"}
        </div>
      ))}
    </div>
  )
}
