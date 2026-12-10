import { and, eq, inArray } from "drizzle-orm"

import { footageFrameRate, videoFrameRate } from "@/lib/video/footage-frame-rate"
import type { ProjectTimeline } from "@/lib/video/timeline-schema"
import { db, type CustomShellDb } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * What the editor needs to know about each video file on a timeline: how
 * many frames a second it was filmed at, which sets the video's own frame
 * rate (frame-rate.md), and how big its smooth copy is a second, which the
 * Export popover's size guess is worked from (export-size-estimate.md), and
 * the original's frame size, which says whether it can be exported in 4K
 * (4k-export.md).
 */
export type ClipFootage = {
  media_id: string
  /** Frames a second, null while it is being read, 0 when it could not be. */
  frame_rate: number | null
  /** The smooth copy's bytes a second, null until it is made and read. */
  bytes_per_second: number | null
  /** Where the smooth copy plays from once it is ready, for a clip playing its rough copy to swap to (big-files.md). */
  smooth_url: string | null
  /**
   * The original's shorter side in pixels, 2160 for 4K either way up. Null
   * while it is being read, 0 when it could not be.
   */
  short_side: number | null
  /** Free up space deleted the original: Best and 4K can't be exported (free-up-space.md). */
  original_removed: boolean
}

/** The person's own video files among `mediaIds`, one entry each. */
export async function clipFootage(
  userId: string,
  mediaIds: string[],
  database: CustomShellDb = db
): Promise<ClipFootage[]> {
  if (!mediaIds.length) return []
  const rows = await database
    .select({
      mediaId: customShellMedia.id,
      status: videoMediaProxies.status,
      fileSize: videoMediaProxies.fileSize,
      storagePath: videoMediaProxies.storagePath,
      frameRate: videoMediaProxies.frameRate,
      durationMs: videoMediaProxies.durationMs,
      sourceWidth: videoMediaProxies.sourceWidth,
      sourceHeight: videoMediaProxies.sourceHeight,
      removedAt: videoMediaProxies.originalRemovedAt,
    })
    .from(customShellMedia)
    .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
    .where(
      and(
        eq(customShellMedia.userId, userId),
        eq(customShellMedia.fileType, "video"),
        inArray(customShellMedia.id, mediaIds)
      )
    )
  return Promise.all(rows.map(async (row) => {
    // A copy that failed has nothing more coming, so its rate reads as
    // "could not be read" rather than waiting forever.
    const failed = row.status === "error"
    return {
      smooth_url: row.status === "ready" && row.storagePath ? await getPublicMediaUrl(row.storagePath) : null,
      media_id: row.mediaId,
      original_removed: Boolean(row.removedAt),
      frame_rate: row.frameRate ?? (failed ? 0 : null),
      short_side:
        row.sourceWidth === null || row.sourceHeight === null
          ? failed ? 0 : null
          : Math.min(row.sourceWidth, row.sourceHeight),
      bytes_per_second:
        row.status === "ready" && row.fileSize && row.durationMs
          ? row.fileSize / (row.durationMs / 1000)
          : null,
    }
  }))
}

/**
 * The frame rate a timeline exports at, worked out on the server for an
 * export nobody pressed Export for, such as a language copy's. The same rule
 * as the editor's: the pick, or 60 when any clip was filmed at 60.
 */
export async function timelineFrameRate(
  userId: string,
  timeline: ProjectTimeline,
  database: CustomShellDb = db
) {
  const mediaIds = [
    ...new Set(
      timeline.tracks.flatMap((track) =>
        track.clips.flatMap((clip) =>
          clip.kind === "video" && clip.mediaId ? [clip.mediaId] : []
        )
      )
    ),
  ]
  const rows = await clipFootage(userId, mediaIds, database)
  const rates = new Map(rows.map((row) => [row.media_id, row.frame_rate]))
  return videoFrameRate(timeline.frameRate, footageFrameRate(timeline.tracks, rates))
}
