import * as React from "react"

import { useEditorRuntime, useEditorSelector } from "@/components/video-editor/editor-store"
import {
  CLIP_FOOTAGE_MAX,
  loadClipFootage,
  type ClipFootage,
} from "@/lib/api/video/media"
import type { FootageSize } from "@/lib/video/export-size"

/** How often a file still being read is asked about again. */
const UNREAD_RECHECK_MS = 10_000

/**
 * Each video file on the timeline: the frames a second it was filmed at
 * (frame-rate.md), its smooth copy's size a second
 * (export-size-estimate.md) and the original's shorter side
 * (4k-export.md). A file still being read is asked about again every ten
 * seconds, so a video dropped on a moment ago settles by itself.
 * Nothing is read while `enabled` is false, such as with the Export popover
 * shut.
 */
export function useClipFootage(enabled = true) {
  const { projectId } = useEditorRuntime()
  // One string, so the read only runs again when the set of files changes,
  // not on every move of a clip.
  const key = useEditorSelector((state) =>
    [
      ...new Set(
        state.tracks.flatMap((track) =>
          track.clips.flatMap((clip) =>
            clip.kind === "video" && clip.mediaId ? [clip.mediaId] : []
          )
        )
      ),
    ]
      .sort()
      .slice(0, CLIP_FOOTAGE_MAX)
      .join(",")
  )
  const [read, setRead] = React.useState<{ key: string; rows: ClipFootage[] } | null>(null)
  const [round, setRound] = React.useState(0)

  React.useEffect(() => {
    if (!key || !enabled) return
    let active = true
    loadClipFootage(projectId, key.split(","))
      .then((rows) => {
        if (active) setRead({ key, rows })
      })
      .catch(() => {
        // Left unread: the frame rate says it is still reading and no size
        // shows, and the next round asks again.
      })
    return () => {
      active = false
    }
  }, [projectId, key, round, enabled])

  const rows = React.useMemo(
    () => (read && read.key === key ? read.rows : []),
    [read, key]
  )
  // The rate and the length are read together, so a file with a rate has
  // been read, even when its size could not be. The original's frame size is
  // read on its own by files made before it was kept (4k-export.md), so it
  // is waited for too, and the 4K row appears by itself.
  const waiting =
    enabled &&
    Boolean(key) &&
    (read?.key !== key ||
      rows.some((row) => row.frame_rate === null || row.short_side === null))

  React.useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setRound((count) => count + 1), UNREAD_RECHECK_MS)
    return () => clearTimeout(timer)
  }, [waiting, round])

  return React.useMemo(() => {
    const rates = new Map<string, number | null>()
    const sizes = new Map<string, FootageSize>()
    // Each original's shorter side, for the Export window's 4K row (4k-export.md).
    const shortSides = new Map<string, number | null>()
    // Each smooth copy that is ready, for a clip still playing a rough copy to swap to (big-files.md).
    const smooth = new Map<string, string>()
    // Files whose originals Free up space deleted, for the Export window's Best and 4K rows (free-up-space.md).
    const removed = new Set<string>()
    // A file the read did not answer for, such as one deleted from the
    // library, has nothing coming: it reads as "could not be read".
    if (read?.key === key) {
      for (const mediaId of key.split(",")) {
        rates.set(mediaId, 0)
        sizes.set(mediaId, { bytesPerSecond: null })
        shortSides.set(mediaId, 0)
      }
    }
    for (const row of rows) {
      rates.set(row.media_id, row.frame_rate)
      sizes.set(row.media_id, { bytesPerSecond: row.bytes_per_second, frameRate: row.frame_rate })
      shortSides.set(row.media_id, row.short_side)
      if (row.smooth_url) smooth.set(row.media_id, row.smooth_url)
      if (row.original_removed) removed.add(row.media_id)
    }
    return { rates, sizes, smooth, shortSides, removed }
  }, [read, key, rows])
}
