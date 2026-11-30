import { and, eq, inArray, sql } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import { customShellMedia } from "@/server/schema"
import { isUniqueViolation } from "@/server/video/unique-violation"
import { writePendingAnalysis } from "@/server/viral/ai-analysis"
import { parseVideoLink } from "@/server/viral/download"
import {
  SAVED_VIDEO_ERRORS,
  savedVideoJobs,
  type SavedVideoDetail,
} from "@/server/viral/saved-video-jobs"
import { viralVideos } from "@/server/viral/schema"
import { fillVaultCopies } from "@/server/viral/vault"
import type { SavedVideoStatus } from "@/lib/viral/creators"

/**
 * Saving a video in Research, and having it broken down. Pressing Download or
 * AI analyse writes a `waiting` row and returns; the worker in
 * `saved-video-jobs.ts` does the rest.
 */

export { SAVED_VIDEO_ERRORS, type SavedVideoDetail }

const jobs = savedVideoJobs(viralVideos, {
  coverFolder: "viral-covers",
  /**
   * The bucket's own address, exactly as the editor does it: a `<video>`
   * asking an app route for byte ranges is refused outright by the dev
   * server, so a file served that way would never play while developing.
   */
  playbackUrl: async (mediaId) => {
    const [media] = await db
      .select({ storagePath: customShellMedia.storagePath })
      .from(customShellMedia)
      .where(eq(customShellMedia.id, mediaId))
    return media ? getPublicMediaUrl(media.storagePath) : null
  },
  // A vault item saved before the download landed gets its copy now.
  onStored: fillVaultCopies,
  // An Analyse pressed while this was downloading is written now.
  onBrokenDown: writePendingAnalysis,
})

export const { retrySavedVideo, loadSavedVideo, viralVideoTick } = jobs
const { detailFor } = jobs

/** Analyse with AI: download if needed, then break it down. */
export async function saveVideoForBreakdown(
  ownerId: string,
  url: string,
  /** The Viral project it was saved from, so its AI cost counts there. */
  viralProjectId: string | null = null
): Promise<SavedVideoDetail> {
  return saveVideo(ownerId, url, viralProjectId, true)
}

/**
 * Writes the row the worker will pick up, or hands back the one that is
 * already there. Pressing a button twice, or saving the same video from two
 * Viral projects, is one row — the unique index says so and this
 * reads it back rather than refusing.
 *
 * `analyse` false is Download: the worker stops once the file is in the
 * library. AI analyse on a video already saved with Download turns the AI on
 * for that same row. A `downloaded` one goes back in the queue, and the
 * worker hands Gemini the stored file. One still downloading is broken down
 * as soon as its download lands. The project it was pressed in is then the
 * one whose spend limit the breakdown counts against.
 */
export async function saveVideo(
  ownerId: string,
  url: string,
  viralProjectId: string | null,
  analyse: boolean
): Promise<SavedVideoDetail> {
  const link = parseVideoLink(url)
  const at = now()

  try {
    const [created] = await db
      .insert(viralVideos)
      .values({
        id: uuid(),
        ownerId,
        platform: link.platform,
        platformVideoId: link.platformVideoId,
        sourceUrl: url,
        status: "waiting",
        wantsAnalysis: analyse,
        viralProjectId,
        createdAt: at,
        updatedAt: at,
      })
      .returning()
    if (created) return await detailFor(created)
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
  }

  const [existing] = await db
    .select()
    .from(viralVideos)
    .where(
      and(
        eq(viralVideos.ownerId, ownerId),
        eq(viralVideos.platform, link.platform),
        eq(viralVideos.platformVideoId, link.platformVideoId)
      )
    )
  if (!existing) throw new Error(SAVED_VIDEO_ERRORS.notFound)
  if (!analyse || existing.wantsAnalysis) return detailFor(existing)

  const [turnedOn] = await db
    .update(viralVideos)
    .set({
      wantsAnalysis: true,
      status: sql`case when ${viralVideos.status} = 'downloaded' then 'waiting' else ${viralVideos.status} end`,
      viralProjectId: viralProjectId ?? existing.viralProjectId,
      updatedAt: now(),
    })
    .where(
      and(
        eq(viralVideos.id, existing.id),
        eq(viralVideos.wantsAnalysis, false)
      )
    )
    .returning()
  return detailFor(turnedOn ?? existing)
}

/**
 * Where several saved videos have got to, in one read. The screen asks this
 * every few seconds while any of its cards is still downloading or being
 * watched, so a card keeps saying so after somebody clicks another video. Ids
 * that are not this person's are left out.
 */
export async function listSavedVideoStatuses(
  ownerId: string,
  ids: string[]
): Promise<{ id: string; status: SavedVideoStatus }[]> {
  if (!ids.length) return []
  const rows = await db
    .select({ id: viralVideos.id, status: viralVideos.status })
    .from(viralVideos)
    .where(
      and(eq(viralVideos.ownerId, ownerId), inArray(viralVideos.id, ids))
    )
  return rows.map((row) => ({ id: row.id, status: row.status as SavedVideoStatus }))
}
