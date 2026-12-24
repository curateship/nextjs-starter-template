/**
 * The facts about a video in a project that the browser and the server both
 * need (`workspace/docs/project-videos.md`). Browser-safe, like
 * `src/lib/video/projects.ts`.
 */

import type { ArchiveSource } from "@/lib/archive/items"

export const VIDEO_NOT_FOUND_MESSAGE = "Video not found"
export const VIDEO_NAME_REQUIRED_MESSAGE = "Video name is required"
export const VIDEO_NAME_MAX = 200

/**
 * Where a video or a carousel is in its life, worked out from its exports and
 * its Archive copies' posts (content-status.md;
 * `src/server/content-app/draft-status.ts`). The editor's lists and the
 * Content dashboard say the same word. Archived is the one set by hand, on a
 * finished video only: its files are deleted and its words kept
 * (archived-videos.md).
 */
export const VIDEO_STATUSES = ["draft", "exported", "posted", "archived"] as const
export type VideoStatus = (typeof VIDEO_STATUSES)[number]

/** The statuses a carousel can have: never Archived, which is a video's alone. */
export const CAROUSEL_STATUSES = ["draft", "exported", "posted"] as const satisfies readonly VideoStatus[]
export type CarouselStatus = (typeof CAROUSEL_STATUSES)[number]

export const VIDEO_STATUS_LABELS: Record<VideoStatus, string> = {
  draft: "Draft",
  exported: "Exported",
  posted: "Posted",
  archived: "Archived",
}

/**
 * The statuses on a project's Content, which holds uploads beside the videos:
 * a file uploaded as it is was never exported here, so until it is posted it
 * is Uploaded (Tyler, 20 Dec 2026: "If its from uploaded then it shoudlnt say
 * "Exported"?").
 */
export const CONTENT_STATUSES = ["draft", "exported", "uploaded", "posted", "archived"] as const
export type ContentStatus = (typeof CONTENT_STATUSES)[number]

export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = { ...VIDEO_STATUS_LABELS, uploaded: "Uploaded" }

/** A posting copy's status: Uploaded or Exported, by where its file came from, until one of its posts goes out, then Posted. */
export function archiveItemStatus({ source, posted }: { source: ArchiveSource; posted: number }): ContentStatus {
  if (posted > 0) return "posted"
  return source === "upload" ? "uploaded" : "exported"
}

/** A group of the editor's Videos and Carousels lists: the pinned ones, which stay on top, then one per status. */
export type PieceGroup = "pinned" | VideoStatus
/** How many of the whole list are in each group, with no entry for an empty one. */
export type PieceGroupCounts = Partial<Record<PieceGroup, number>>

/** The orders the Videos tab can list a project's videos in. */
export const VIDEO_SORTS = ["edited", "newest", "name"] as const
export type VideoSort = (typeof VIDEO_SORTS)[number]

export const VIDEO_SORT_LABELS: Record<VideoSort, string> = {
  edited: "Last edited",
  newest: "Newest",
  name: "Name",
}

/** The name a brand new video gets, numbered so the list tells them apart. */
export function newVideoName(count: number) {
  return `Video ${count + 1}`
}
