import { eq } from "drizzle-orm"

import { db } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { videoPlaybackUrl } from "@/server/video/media-urls"
import { videoMediaProxies, videoViralVideos } from "@/server/video/schema"
import {
  SAVED_VIDEO_ERRORS,
  savedVideoJobs,
  type SavedVideoDetail,
} from "@/server/viral/saved-video-jobs"

/**
 * The viral video an editor video copies, and having it broken down
 * (`workspace/docs/project-first.md`). The worker is the one Research uses,
 * in `src/server/viral/saved-video-jobs.ts`, pointed at the editor's table.
 *
 * Nothing new is saved here any more: the rows are the ones Make this a
 * template made before Viral moved to its own app. Try again on the Copy
 * panel puts a failed one back in the queue.
 */

export { SAVED_VIDEO_ERRORS, type SavedVideoDetail }

export const { retrySavedVideo, loadSavedVideo, viralVideoTick } = savedVideoJobs(videoViralVideos, {
  coverFolder: "video-viral-covers",
  /** The lighter copy the editor plays once it is made, the stored file until then. */
  playbackUrl: async (mediaId) => {
    const [media] = await db
      .select({
        storagePath: customShellMedia.storagePath,
        proxyStatus: videoMediaProxies.status,
        proxyPath: videoMediaProxies.storagePath,
        roughPath: videoMediaProxies.roughPath,
      })
      .from(customShellMedia)
      .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
      .where(eq(customShellMedia.id, mediaId))
    if (!media) return null
    return videoPlaybackUrl(
      await getPublicMediaUrl(media.storagePath),
      media.proxyStatus ? { status: media.proxyStatus, storagePath: media.proxyPath, roughPath: media.roughPath } : null
    )
  },
})
