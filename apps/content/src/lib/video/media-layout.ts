import type { VideoMediaItem } from "@/lib/api/video/media"
import { formatFileSize } from "@/lib/format/format-bytes"
import { formatDate, formatUtcDate } from "@/lib/format/format-time"
import { formatClock } from "@/lib/video/timeline-utils"

/**
 * The Media panel's two looks (Tyler, 5 Dec 2026: "Add 2 icons to view media
 * by list or grid"): tiles, or one row per file with its name, the day it was
 * recorded and its size (media-panel.md, "List or grid"). This browser
 * remembers the pick, as Content's own lists do; tiles to begin with.
 */
// List first, as the switch draws them (Tyler's picture, 5 Dec 2026).
export const MEDIA_LAYOUTS = ["list", "grid"] as const
export type MediaLayout = (typeof MEDIA_LAYOUTS)[number]
export const MEDIA_LAYOUT_KEY = "editor-media-layout"

/**
 * "Recorded Dec 4, 2026": when the camera says the file was made, read by the
 * worker (`recorded-date.ts`). A day the camera wrote in local time reads as
 * written. A moment it wrote in UTC reads as the day it was where the viewer
 * is, so a DJI clip filmed at 8pm on Dec 4 in Toronto reads Dec 4 there, not
 * UTC's Dec 5. A file that says nothing, or has not been read yet, gives the
 * day it was added instead, and says so.
 */
export function mediaDayWords(item: Pick<VideoMediaItem, "recorded_on" | "recorded_at" | "created_at">) {
  if (item.recorded_on) return `Recorded ${formatUtcDate(`${item.recorded_on}T00:00:00Z`)}`
  if (item.recorded_at) return `Recorded ${formatDate(item.recorded_at)}`
  return `Added ${formatDate(item.created_at)}`
}

/**
 * The Media panel's order (Polish/14 Part 28): newest upload first, or the
 * order the files were filmed in, so a walk's clips sent together read in
 * the order they were shot. This browser remembers the pick, as it does the
 * look; newest first to begin with.
 */
export const MEDIA_ORDERS = ["newest", "filmed"] as const
export const MEDIA_ORDER_KEY = "editor-media-order"
export const MEDIA_ORDER_LABELS: Record<(typeof MEDIA_ORDERS)[number], string> = {
  newest: "Newest first",
  filmed: "Filmed",
}

/**
 * Files in the Filmed order, for a drag of several (media-panel.md, "Dragging
 * several files"). The server sorts its pages by the same rule
 * (`mediaOrder` in media-list.ts), and a test there holds the two together:
 * the moment the camera wrote, or its day, earliest first, a tie by name, and
 * files with no date last.
 */
export function inFilmedOrder<T extends Pick<VideoMediaItem, "recorded_on" | "recorded_at" | "original_name" | "created_at">>(files: T[]): T[] {
  const filmedMs = (file: T) => {
    const written = file.recorded_at ?? (file.recorded_on ? `${file.recorded_on}T00:00:00Z` : null)
    return written ? Date.parse(written) : Infinity
  }
  return [...files].sort((a, b) => {
    const [first, second] = [filmedMs(a), filmedMs(b)]
    if (first !== second) return first < second ? -1 : 1
    return a.original_name.localeCompare(b.original_name, "en") || Date.parse(b.created_at) - Date.parse(a.created_at)
  })
}

/**
 * "4:12 · 1.42 GB": a video's or sound's length before its size, when the
 * worker has read it (Polish/14 Part 26). Just the size otherwise.
 */
export function lengthAndSize(item: Pick<VideoMediaItem, "file_size" | "duration_ms">) {
  const size = formatFileSize(item.file_size)
  return item.duration_ms ? `${formatClock(item.duration_ms)} · ${size}` : size
}

/**
 * " 3 clips in this video use it.", said in a delete window (Polish/14 Parts
 * 22 and 24), or nothing when no clip does.
 */
export function clipsUsingWords(count: number | undefined, it: "it" | "them") {
  if (!count) return ""
  return count === 1 ? ` 1 clip in this video uses ${it}.` : ` ${count} clips in this video use ${it}.`
}
