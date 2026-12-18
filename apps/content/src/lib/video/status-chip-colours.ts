import type { VideoStatus } from "@/lib/video/project-videos"

/**
 * Where a video or a carousel stands, as a coloured chip: Draft on yellow,
 * Exported on green (Tyler, 17 Dec 2026: "put the status into chip ui. draft
 * with yellow bg. exported with green bg."). Posted had no colour asked for,
 * so it is grey. The editor's Videos and Carousels lists and the cards on a
 * project's Content all use these colours (Polish/15 Part 14). The backgrounds
 * are solid, so the words read on any picture.
 */
export const STATUS_CHIP_COLOURS: Record<VideoStatus, string> = {
  draft: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-100",
  exported: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  posted: "bg-muted text-muted-foreground",
}
