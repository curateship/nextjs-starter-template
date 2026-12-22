import type { Network } from "@/lib/social/networks"
import { BUCKET_MAX_VIDEO_BYTES } from "@/lib/media/media-upload"

/**
 * The Archive's shared words and rules, read by the server and the
 * dashboard alike (`workspace/docs/archive.md`).
 */

export const ARCHIVE_ITEM_KINDS = ["video", "carousel", "picture"] as const
export type ArchiveItemKind = (typeof ARCHIVE_ITEM_KINDS)[number]

/**
 * What Content's What kind dropdown can show: an Archive kind, or Shorts, the
 * videos made tall (Tyler, 5 Dec 2026: "create a new filter for shorts").
 * Videos is then the rest. A short is still stored as a video; only its shape
 * tells them apart, so an uploaded video, whose shape is not known, is under
 * Videos.
 */
export const CONTENT_KINDS = ["video", "short", "carousel", "picture"] as const
export type ContentKind = (typeof CONTENT_KINDS)[number]

/** The shape that makes a video a short. */
export const SHORT_ASPECT = "9:16"

export type ArchiveItemStatus = "copying" | "ready"
export type ArchiveSource = "video" | "upload"
export type ArchiveSlideKind = "photo" | "video"

/**
 * The networks Write captions writes for, each within its own limits.
 * YouTube's box holds the video's description (YouTube task, part 5).
 */
export const CAPTION_NETWORKS = ["instagram", "tiktok", "threads", "youtube"] as const
export type CaptionNetwork = (typeof CAPTION_NETWORKS)[number]
export type ArchiveCaptions = Partial<Record<CaptionNetwork, string>>

/** One file still to be fetched from Video while an item is copying. */
export type ArchivePendingFile = {
  role: "main" | "cover" | "pdf" | "slide"
  /** A slide's place, from 0. */
  position?: number
  kind?: ArchiveSlideKind
  url: string
  mimeType: string
  size: number
}

export type ArchivePending = {
  files: ArchivePendingFile[]
  /** The ready item a newer version takes the place of (part 18). */
  replaceItemId?: string
  /** Networks to leave a draft in once it is ready (part 35). */
  drafts?: Network[]
}

/** How long a deleted item waits in the Bin before it is gone for good. */
export const BIN_DAYS = 30

/**
 * When a thing in the Bin goes for good, for its row: "Gone in 12 days",
 * "Gone tomorrow", or "Gone today" on its last day and while the clean-up has
 * yet to reach it. Counted in days of the calendar on this computer, so
 * "tomorrow" is tomorrow. Null when the delete date can't be read.
 */
export function binGoneWords(deletedAt: string, now: Date = new Date()): string | null {
  const deleted = new Date(deletedAt)
  if (Number.isNaN(deleted.getTime())) return null
  const goes = new Date(deleted.getTime() + BIN_DAYS * 86_400_000)
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((day(goes) - day(now)) / 86_400_000)
  if (days <= 0) return "Gone today"
  return days === 1 ? "Gone tomorrow" : `Gone in ${days} days`
}

/**
 * The biggest single file the Archive copies in: the bucket's own ceiling,
 * about 5TB, the same as Content's video uploads (`media.videoMaxBytes:
 * "bucket"`). Tyler, 16 Dec 2026: "remove the 5gb limit", after a 6.16 GB
 * export failed to land in its Archive.
 */
export const MAX_ARCHIVE_FILE_BYTES = BUCKET_MAX_VIDEO_BYTES

/** The most slides one carousel may hold. Instagram's limit is 20. */
export const MAX_ARCHIVE_SLIDES = 20

/**
 * Cloudflare R2's standard storage price, in dollars per GB a month, for the
 * storage line on each project (part 29). One place, so a new price is one edit.
 */
export const STORAGE_DOLLARS_PER_GB_MONTH = 0.015

/**
 * "1 KB", "38 MB", "12.4 GB": the one way the Archive says a size, on a card, in its panel and in the Overview's
 * Archive room. A card said "1000 Bytes" where the Archive room said "1 KB" for the same file (polish batch 13).
 */
export function fileSizeText(bytes: number): string {
  const gb = bytes / 1024 ** 3
  return bytes < 1024 ** 2 ? `${Math.max(0, Math.round(bytes / 1024))} KB` : gb < 1 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${gb.toFixed(1)} GB`
}

/** "12.4 GB, about $0.19 a month". */
export function storageLine(bytes: number): string {
  const gb = bytes / 1024 ** 3
  const size = fileSizeText(bytes)
  const dollars = gb * STORAGE_DOLLARS_PER_GB_MONTH
  const money = dollars < 0.01 ? "under $0.01" : `about $${dollars.toFixed(2)}`
  return `${size}, ${money} a month`
}

export const ARCHIVE_KIND_LABELS: Record<ArchiveItemKind, string> = {
  video: "Video",
  carousel: "Carousel",
  picture: "Picture",
}
