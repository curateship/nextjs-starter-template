import { and, inArray, isNotNull } from "drizzle-orm"

import { requireCanonicalTimeline } from "@/lib/video/timeline-schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoMediaProxies } from "@/server/video/schema"

/**
 * Which files lost their originals to Free up space (`free-up-space.md`), for
 * the places that need only to know: the Export window's Best and 4K rows,
 * the queue that refuses them, the Video card's Size line and the clips'
 * footage. Kept apart from `free-up-space.ts`, which pulls in the render and
 * the exports.
 */

/** The video files on a saved timeline, once each. */
export function timelineVideoMediaIds(timeline: unknown) {
  return [
    ...new Set(
      requireCanonicalTimeline(timeline).tracks.flatMap((track) =>
        track.clips.flatMap((clip) => (clip.kind === "video" && clip.mediaId ? [clip.mediaId] : []))
      )
    ),
  ]
}

/** Those of `mediaIds` whose originals were deleted. */
export async function freedMediaIds(mediaIds: string[], db: CustomShellDb = defaultDb): Promise<Set<string>> {
  if (!mediaIds.length) return new Set()
  const rows = await db
    .select({ id: videoMediaProxies.mediaId })
    .from(videoMediaProxies)
    .where(and(inArray(videoMediaProxies.mediaId, mediaIds), isNotNull(videoMediaProxies.originalRemovedAt)))
  return new Set(rows.map((row) => row.id))
}

/** Whether any video file on this timeline lost its original. */
export async function timelineOriginalsDeleted(timeline: unknown, db: CustomShellDb = defaultDb) {
  return (await freedMediaIds(timelineVideoMediaIds(timeline), db)).size > 0
}
