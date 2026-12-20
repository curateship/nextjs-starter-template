import { and, count, desc, eq, inArray, isNull } from "drizzle-orm"

import type { CarouselDraftDetails, DraftArchiveCopy, DraftExports, VideoDraftDetails } from "@/lib/content-app/draft-details"
import { footageFrameRate } from "@/lib/video/footage-frame-rate"
import { footageIs4k } from "@/lib/video/footage-4k"
import { mediaPreparation } from "@/lib/video/media-preparation"
import { parseTimelineForReset, type ProjectTimeline } from "@/lib/video/timeline-schema"
import { listArchiveItems, listItemsBeingReplaced, readItemDrafts, readItemPosts } from "@/server/archive/items"
import { promoArchiveItems } from "@/server/archive/schema"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { promoAccounts } from "@/server/social/schema"
import { getOwnedCarouselDetail } from "@/server/video/carousels"
import { archivedFilesOf } from "@/server/video/space-press"
import { listOwnedExports } from "@/server/video/exports"
import { listLiveSharedExportIds } from "@/server/video/export-shares"
import { clipFootage } from "@/server/video/footage"
import { getOwnedVideo } from "@/server/video/project-videos"
import { readVideoSpend } from "@/server/video/project-spend"
import {
  videoExportYoutube,
  videoFlowRuns,
  videoMediaFilmstrips,
  videoMediaProxies,
  videoProjects,
  videoProjectVideos,
  videoRenderJobs,
  videoTemplates,
  videoThumbnails,
} from "@/server/video/schema"
import { serializeThumbnail } from "@/server/video/thumbnails"

/**
 * One draft's right panel, read in one go (`workspace/docs/draft-panel.md`).
 * The Content tab and the draft's editor draw the same panel; the editor has
 * the timeline open already, so only the Content tab asks for `saved`.
 */

/** How many exports the panel lists before "All exports". */
const NEWEST_EXPORTS = 3

/**
 * Who is asking: the owner, or a guest sent from Project, who sees no AI
 * spending, no share links, no Archive and no YouTube figures, as in the
 * editor today (`video-project-guests.md`).
 */
export type DraftReader = { userId: string; guest: boolean; admin: boolean }

async function draftExports(
  reader: DraftReader,
  filter: { videoId: string } | { carouselId: string },
  database: CustomShellDb,
  archived = false
): Promise<DraftExports> {
  const { serializeRenderJob } = await import("@/server/video/render-queue")
  const owner = and(
    eq(videoRenderJobs.userId, reader.userId),
    "videoId" in filter
      ? and(eq(videoRenderJobs.kind, "video"), eq(videoRenderJobs.videoId, filter.videoId))
      : and(eq(videoRenderJobs.kind, "carousel"), eq(videoRenderJobs.carouselId, filter.carouselId))
  )
  let newest: DraftExports["newest"] = []
  let total = 0
  if ("videoId" in filter) {
    const list = await listOwnedExports({ userId: reader.userId, videoId: filter.videoId, pageSize: NEWEST_EXPORTS, database })
    newest = list.exports
    total = list.total
  } else {
    // A carousel's kept ZIPs, newest first.
    const shown = and(owner, inArray(videoRenderJobs.status, ["ready", "error", "queued", "running"]))
    const [rows, [counted]] = await Promise.all([
      database.select().from(videoRenderJobs).where(shown).orderBy(desc(videoRenderJobs.createdAt)).limit(NEWEST_EXPORTS),
      database.select({ total: count() }).from(videoRenderJobs).where(shown),
    ])
    newest = rows.map((row) => serializeRenderJob(row))
    total = counted?.total ?? 0
  }
  // The newest finished one may be older than the newest three, after a few failed tries. An Archived video lists
  // none, and its newest finished one still answers What AI made.
  let ready = newest.find((job) => job.status === "ready") ?? null
  if (!ready && (archived || total > newest.length)) {
    const [row] = await database
      .select()
      .from(videoRenderJobs)
      .where(and(owner, eq(videoRenderJobs.status, "ready")))
      .orderBy(desc(videoRenderJobs.createdAt))
      .limit(1)
    ready = row ? serializeRenderJob(row) : null
  }
  const shareable = [...new Set([...newest.map((job) => job.id), ...(ready ? [ready.id] : [])])]
  const sharedIds = reader.guest ? [] : await listLiveSharedExportIds(reader.userId, shareable, database)
  return { newest, ready, total, sharedIds }
}

/** The Archive copies of every one of these exports, and where each went out. */
async function archiveCopies(reader: DraftReader, exportIds: string[], database: CustomShellDb): Promise<DraftArchiveCopy[]> {
  if (reader.guest || !exportIds.length) return []
  const { items } = await listArchiveItems(reader.userId, { projectId: null, exportIds }, database)
  const [exportedAt, replacing] = await Promise.all([
    exportTimes(reader.userId, items.map((item) => item.id), database),
    listItemsBeingReplaced(reader.userId, exportIds, database),
  ])
  return Promise.all(
    items.map(async (item) => {
      const [posts, drafts] = await Promise.all([readItemPosts(item.id, database), readItemDrafts(item.id, database)])
      return {
        id: item.id,
        projectId: item.projectId,
        kind: item.kind,
        // An item a re-export is still copying onto is arriving, not ready (Polish/13 Part 2).
        status: replacing.has(item.id) ? "copying" : item.status,
        title: item.title,
        coverUrl: item.coverUrl,
        createdAt: item.createdAt,
        exportedAt: exportedAt.get(item.id) ?? item.createdAt,
        posts,
        drafts,
      }
    })
  )
}

/** When the export each of these Archive items holds now was made, by item id. */
async function exportTimes(userId: string, itemIds: string[], database: CustomShellDb) {
  if (!itemIds.length) return new Map<string, string>()
  const rows = await database
    .select({ id: promoArchiveItems.id, at: videoRenderJobs.createdAt })
    .from(promoArchiveItems)
    .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, promoArchiveItems.videoExportId))
    .where(and(eq(promoArchiveItems.userId, userId), inArray(promoArchiveItems.id, itemIds)))
  return new Map(rows.map((row) => [row.id, row.at.toISOString()]))
}

/** The project's YouTube channels still in use, for Post to YouTube on the Exports card. */
async function projectYoutubeChannels(userId: string, projectId: string, database: CustomShellDb) {
  const [row] = await database
    .select({ total: count() })
    .from(promoAccounts)
    .where(
      and(
        eq(promoAccounts.userId, userId),
        eq(promoAccounts.projectId, projectId),
        eq(promoAccounts.platform, "youtube"),
        isNull(promoAccounts.retiredAt)
      )
    )
  return row?.total ?? 0
}

/** Every export id of a video or a carousel, for its Archive copies, which may come from an older export. */
async function allExportIds(userId: string, filter: { videoId: string } | { carouselId: string }, database: CustomShellDb) {
  const rows = await database
    .select({ id: videoRenderJobs.id })
    .from(videoRenderJobs)
    .where(
      and(
        eq(videoRenderJobs.userId, userId),
        "videoId" in filter ? eq(videoRenderJobs.videoId, filter.videoId) : eq(videoRenderJobs.carouselId, filter.carouselId)
      )
    )
  return rows.map((row) => row.id)
}

function mediaIdsOf(timeline: ProjectTimeline) {
  return [
    ...new Set(
      timeline.tracks.flatMap((track) => track.clips.flatMap((clip) => (clip.kind === "video" && clip.mediaId ? [clip.mediaId] : [])))
    ),
  ]
}

/** How many video files on the timeline the worker is still getting ready (`getting-media-ready.md`). */
async function preparingCount(userId: string, mediaIds: string[], database: CustomShellDb) {
  if (!mediaIds.length) return 0
  const rows = await database
    .select({
      fileType: customShellMedia.fileType,
      proxyStatus: videoMediaProxies.status,
      filmstripStatus: videoMediaFilmstrips.status,
    })
    .from(customShellMedia)
    .leftJoin(videoMediaProxies, eq(videoMediaProxies.mediaId, customShellMedia.id))
    .leftJoin(videoMediaFilmstrips, eq(videoMediaFilmstrips.mediaId, customShellMedia.id))
    .where(and(eq(customShellMedia.userId, userId), inArray(customShellMedia.id, mediaIds)))
  return rows.filter(
    (row) =>
      mediaPreparation({ file_type: row.fileType, proxy_status: row.proxyStatus, filmstrip_status: row.filmstripStatus }) === "preparing"
  ).length
}

export async function readVideoDraftDetails(
  reader: DraftReader,
  videoId: string,
  { withSaved }: { withSaved: boolean },
  database: CustomShellDb = defaultDb
): Promise<VideoDraftDetails> {
  const video = await getOwnedVideo(reader.userId, videoId, database)
  const { timeline } = parseTimelineForReset(video.timeline)
  const mediaIds = mediaIdsOf(timeline)

  const [template, original, copies, run, exports, exportIds, youtube, thumbnails, preparing, spend, footage, project] =
    await Promise.all([
      video.templateId
        ? database
            .select({ id: videoTemplates.id, name: videoTemplates.name })
            .from(videoTemplates)
            .where(and(eq(videoTemplates.id, video.templateId), eq(videoTemplates.userId, reader.userId)))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : null,
      video.languageOf
        ? database
            .select({ id: videoProjectVideos.id, name: videoProjectVideos.name })
            .from(videoProjectVideos)
            .where(and(eq(videoProjectVideos.id, video.languageOf), eq(videoProjectVideos.userId, reader.userId)))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : null,
      database
        .select({ id: videoProjectVideos.id, name: videoProjectVideos.name, language: videoProjectVideos.language })
        .from(videoProjectVideos)
        .where(and(eq(videoProjectVideos.languageOf, video.id), eq(videoProjectVideos.userId, reader.userId), isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.deletedAt)))
        .orderBy(videoProjectVideos.name),
      database
        .select({ runId: videoFlowRuns.id, flowName: videoFlowRuns.flowName })
        .from(videoFlowRuns)
        .where(and(eq(videoFlowRuns.userId, reader.userId), eq(videoFlowRuns.videoId, video.id)))
        .limit(1)
        .then((rows) => rows[0] ?? null),
      draftExports(reader, { videoId: video.id }, database, video.markedArchivedAt !== null),
      allExportIds(reader.userId, { videoId: video.id }, database),
      // The curve is the site's channel's, an admin's alone (`retention-curve.md`).
      reader.admin && !reader.guest
        ? database
            .select({ exportId: videoExportYoutube.exportId })
            .from(videoExportYoutube)
            .innerJoin(videoRenderJobs, eq(videoRenderJobs.id, videoExportYoutube.exportId))
            .where(and(eq(videoRenderJobs.videoId, video.id), eq(videoRenderJobs.userId, reader.userId)))
            .orderBy(desc(videoRenderJobs.createdAt))
            .limit(1)
            .then((rows) => rows[0]?.exportId ?? null)
        : null,
      database
        .select()
        .from(videoThumbnails)
        .where(and(eq(videoThumbnails.videoId, video.id), eq(videoThumbnails.userId, reader.userId)))
        .orderBy(desc(videoThumbnails.createdAt))
        .then((rows) => Promise.all(rows.map((row) => serializeThumbnail(row, database)))),
      preparingCount(reader.userId, mediaIds, database),
      reader.guest ? null : readVideoSpend(reader.userId, video.id, database),
      // Read in the editor too, for the Size line's 4K.
      clipFootage(reader.userId, mediaIds, database),
      withSaved
        ? database
            .select({ intro: videoProjects.introMediaId, outro: videoProjects.outroMediaId })
            .from(videoProjects)
            .where(eq(videoProjects.id, video.projectId))
            .limit(1)
            .then((rows) => rows[0] ?? null)
        : null,
    ])

  const wentOut = await archiveCopies(reader, exportIds, database)
  const archivedFiles = await archivedFilesOf(video.markedArchivedAt ? [video.id] : [], database)
  const youtubeChannels = reader.guest ? 0 : await projectYoutubeChannels(reader.userId, video.projectId, database)
  const rates = new Map(footage.map((row) => [row.media_id, row.frame_rate]))
  // A file the footage read did not answer for has nothing coming, as in the editor.
  for (const mediaId of mediaIds) if (!rates.has(mediaId)) rates.set(mediaId, 0)

  return {
    id: video.id,
    projectId: video.projectId,
    name: video.name,
    aspect: video.aspect,
    durationMs: video.durationMs,
    clipCount: video.clipCount,
    lanes: timeline.tracks.length,
    updatedAt: video.updatedAt.toISOString(),
    lastEditedBy: video.lastEditedBy,
    origin: {
      promoBrief: video.promoBrief,
      viralScript: video.viralScript,
      viralNotes: video.viralNotes,
      viralVaultUrl: video.viralVaultUrl,
    },
    template,
    language: video.language,
    original,
    copies,
    fromRun: run,
    exports,
    archived: video.markedArchivedAt
      ? { ...(archivedFiles.get(video.id) ?? { goAt: null, unfinished: false }), youtubeUrl: video.youtubeUrl, cloudDriveUrl: video.cloudDriveUrl }
      : null,
    youtubeExportId: youtube,
    wentOut,
    youtubeChannels,
    thumbnails,
    preparing,
    footage4k: footageIs4k(timeline.tracks, new Map(footage.map((row) => [row.media_id, row.short_side]))),
    originalsDeleted: footage.some((row) => row.original_removed),
    spend,
    description: video.description ?? "",
    subtitles: timeline.subtitles ?? [],
    saved: withSaved
      ? {
          timeline,
          frameRate: { picked: timeline.frameRate ?? null, footage: footageFrameRate(timeline.tracks, rates) },
          footageSizes: footage.map((row) => ({ mediaId: row.media_id, bytesPerSecond: row.bytes_per_second })),
          hasIntroOutro: Boolean(video.introMediaId || video.outroMediaId || project?.intro || project?.outro),
        }
      : null,
  }
}

export async function readCarouselDraftDetails(
  reader: DraftReader,
  carouselId: string,
  database: CustomShellDb = defaultDb
): Promise<CarouselDraftDetails> {
  const carousel = await getOwnedCarouselDetail(reader.userId, carouselId, database)
  const [exports, exportIds] = await Promise.all([
    draftExports(reader, { carouselId: carousel.id }, database),
    allExportIds(reader.userId, { carouselId: carousel.id }, database),
  ])
  return {
    id: carousel.id,
    projectId: carousel.project_id ?? "",
    name: carousel.name,
    format: carousel.format,
    slides: carousel.slide_count,
    isTemplate: carousel.is_template,
    updatedAt: carousel.updated_at,
    exports,
    wentOut: await archiveCopies(reader, exportIds, database),
  }
}
