import type { ContentStatus, VideoStatus } from "@/lib/video/project-videos"

/**
 * Where a video or a carousel stands, as a coloured chip: Draft on yellow,
 * Exported on green (Tyler, 17 Dec 2026: "put the status into chip ui. draft
 * with yellow bg. exported with green bg."). Posted had no colour asked for,
 * so it is grey, and Archived is blue, set apart from all three. The editor's Videos and Carousels lists use the chips; the cards
 * of a grid are grouped by status, whose dot is `STATUS_DOT_COLOURS`
 * (content-app.md).
 */
export const STATUS_CHIP_COLOURS: Record<VideoStatus, string> = {
  draft: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-100",
  exported: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  posted: "bg-muted text-muted-foreground",
  archived: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-100",
}

/** The dot before a status's name over its group of cards, in the chips' colours, strong enough to read at 8px. Uploaded, which has no chip, is purple. */
export const STATUS_DOT_COLOURS: Record<ContentStatus, string> = {
  draft: "bg-amber-500",
  exported: "bg-green-600",
  uploaded: "bg-violet-500",
  posted: "bg-zinc-400",
  archived: "bg-sky-500",
}
