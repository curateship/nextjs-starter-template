import { and, asc, count, desc, eq, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm"

import { CAROUSEL_NOT_FOUND_MESSAGE, requireCanonicalCarouselSlides } from "@/lib/video/carousel-schema"
import { PROJECT_NOT_FOUND_MESSAGE } from "@/lib/video/projects"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { forgetVoiceCopy } from "@/server/video/fix-a-word"
import {
  deleteMediaAsAdmin,
  serializeMedia,
  type MediaItem,
} from "@/server/media/library"
import { customShellMedia } from "@/server/schema"
import type { LinkImportSource } from "@/lib/video/link-imports"
import type { MediaJobStage } from "@/lib/video/media-preparation"
import type { HdrKind } from "@/lib/video/hdr"
import { collectionIdsByMedia } from "@/server/video/media-collections"
import { linkSourcesByMedia } from "@/server/video/link-imports"
import { requeueFailedPlaybackJobs } from "@/server/video/media-workers"
import { videoPlaybackUrl } from "@/server/video/media-urls"
import {
  videoMediaCollectionItems,
  videoMediaFilmstrips,
  videoMediaProxies,
  videoMediaRecordedDates,
  videoMediaVideoOrigins,
  videoMediaWaveforms,
  videoCarouselProjectMedia,
  videoCarousels,
  videoProjectMedia,
  videoProjects,
  videoProjectVideos,
} from "@/server/video/schema"

/**
 * The studio's own view of the media library: the shell's rows plus what this
 * app knows about each one — playback proxy, filmstrip, collections. A
 * separate query rather than a change to the shell's `listOwnedMedia`, because
 * that function is a shell file and this app may not edit it.
 */

export type VideoMediaItem = MediaItem & {
  /** The address to play — the smooth proxy when ready, the original file otherwise. */
  playback_url: string
  proxy_status: string | null
  /**
   * Why the smooth copy is still waiting, in words, while it waits for room
   * on the server's disk. Null otherwise.
   */
  proxy_note: string | null
  /** The smooth copy's step and its percent while it is being made (`preparationStep`). */
  proxy_stage: MediaJobStage | null
  proxy_progress: number | null
  filmstrip_status: string | null
  filmstrip_stage: MediaJobStage | null
  filmstrip_progress: number | null
  collection_ids: string[]
  /** HDR footage read in the original, and whether its copies are in normal colour (hdr-footage.md). Absent for normal colour. */
  hdr?: HdrKind
  hdr_converted?: boolean
  /** Free up space deleted the original, so only its 720p copy is left (free-up-space.md). Absent otherwise. */
  original_removed?: true
  /** Where a file imported from a link came from; absent for any other file. */
  link_source?: LinkImportSource
  /**
   * When it was filmed, taken or recorded, read by the worker out of the file
   * (media-panel.md, "List or grid"; `recorded-date.ts`): the day a camera
   * wrote in local time, "2026-12-04", or the moment one wrote in UTC, an ISO
   * time. Both null when the file says nothing or has not been read yet.
   */
  recorded_on: string | null
  recorded_at: string | null
  /**
   * How long a video or sound runs, as the worker read it making the smooth
   * copy, the filmstrip or the sound's wave (Polish/14 Part 26). Absent for a
   * picture, and for a file none of those has been made for yet.
   */
  duration_ms?: number
}

/** The Media panel's two orders: newest upload first, or the order the files were filmed in (Polish/14 Part 28). */
export type MediaOrder = "newest" | "filmed"

export type VideoMediaListResponse = {
  media: VideoMediaItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
  /**
   * How many files each Collection row in the Media filter would show, with
   * the same type and search filters: every file, the ones in no collection,
   * and each collection by id. Only when asked for (`withCounts`).
   */
  collection_counts?: MediaCollectionCounts
}

export type MediaFileType = "image" | "video" | "audio"

export type MediaCollectionCounts = {
  all: number
  uncollected: number
  /** The files "This video only" would show; 0 when no video was named. */
  this_video: number
  by_collection: Record<string, number>
}

/** `undefined` = no filter, `null` = in no collection, a string = members of that one. */
export type CollectionFilter = string | null | undefined

export type MediaScope =
  /**
   * `videoId` is the video open in the editor: a file attached with it is
   * recorded as added from that video, and a list with it can show and count
   * "This video only".
   */
  | { type: "project"; id: string; videoId?: string }
  | { type: "carousel"; id: string }

/**
 * A file the open video added or has on its timeline: the Media panel's "This
 * video only". The video must be in the project being listed, so another
 * project's video id matches nothing.
 */
function fromThisVideo(projectId: string, videoId: string) {
  return sql`exists (select 1 from video_project_videos v where v.id = ${videoId} and v.project_id = ${projectId} and (
    exists (select 1 from ${videoMediaVideoOrigins} o where o.video_id = v.id and o.media_id = ${customShellMedia.id})
    or ${customShellMedia.id} in (select jsonb_path_query(v.timeline, '$.tracks[*].clips[*].mediaId') #>> '{}')
  ))`
}

export async function listVideoMedia({
  userId,
  page = 1,
  pageSize = 24,
  search = "",
  fileType,
  fileTypes,
  collectionId,
  thisVideoOnly = false,
  scope,
  withCounts = false,
  order = "newest",
  database = db,
}: {
  userId: string
  page?: number
  pageSize?: number
  search?: string
  fileType?: MediaFileType
  /** Any of these types. Empty or absent = every type. */
  fileTypes?: MediaFileType[]
  collectionId?: CollectionFilter
  /** Only the files of the scope's video (`scope.videoId`), not the whole project's. */
  thisVideoOnly?: boolean
  scope?: MediaScope
  withCounts?: boolean
  /** Filmed: by the moment each file was filmed, earliest first, files with no date last. */
  order?: MediaOrder
  database?: CustomShellDb
}): Promise<VideoMediaListResponse> {
  const safePage = Math.max(1, Math.floor(page))
  const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)))

  // Collected rather than nested, the way the shell's own list query does it.
  const filters: SQL[] = [eq(customShellMedia.userId, userId)]
  if (scope) {
    const mediaIds = await mediaIdsForScope(userId, scope, database)
    if (!mediaIds.length) {
      return {
        media: [],
        total: 0,
        page: safePage,
        page_size: safePageSize,
        total_pages: 1,
        ...(withCounts
          ? { collection_counts: { all: 0, uncollected: 0, this_video: 0, by_collection: {} } }
          : {}),
      }
    }
    filters.push(inArray(customShellMedia.id, mediaIds))
  }
  if (fileType) {
    filters.push(eq(customShellMedia.fileType, fileType))
  }
  if (fileTypes?.length) {
    filters.push(inArray(customShellMedia.fileType, fileTypes))
  }
  const cleanedSearch = search.trim()
  if (cleanedSearch) {
    const pattern = `%${cleanedSearch.replace(/([\\%_])/g, "\\$1")}%`
    const matches = or(
      ilike(customShellMedia.originalName, pattern),
      ilike(customShellMedia.filename, pattern),
      ilike(customShellMedia.altText, pattern)
    )
    if (matches) filters.push(matches)
  }
  // The counts leave the collection filter out, so each Collection row says
  // what picking it would show.
  const countsWhere = and(...filters)
  const thisVideo =
    scope?.type === "project" && scope.videoId ? fromThisVideo(scope.id, scope.videoId) : undefined
  if (thisVideoOnly) filters.push(thisVideo ?? sql`false`)
  if (collectionId !== undefined) {
    filters.push(
      collectionId === null
        ? sql`not exists (select 1 from video_media_collection_items i where i.media_id = ${customShellMedia.id})`
        : sql`exists (select 1 from video_media_collection_items i where i.media_id = ${customShellMedia.id} and i.collection_id = ${collectionId})`
    )
  }

  const where = and(...filters)
  const [rows, [totals], collectionCounts] = await Promise.all([
    database
      .select()
      .from(customShellMedia)
      .where(where)
      .orderBy(...mediaOrder(order))
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize),
    database.select({ total: count() }).from(customShellMedia).where(where),
    withCounts ? countByCollection(countsWhere, thisVideo, database) : undefined,
  ])

  const media = await serializeVideoMedia(rows, database)

  const total = totals?.total ?? 0
  return {
    media,
    total,
    page: safePage,
    page_size: safePageSize,
    total_pages: Math.max(1, Math.ceil(total / safePageSize)),
    ...(collectionCounts ? { collection_counts: collectionCounts } : {}),
  }
}

/**
 * The list's order. Filmed sorts by the moment the camera wrote, or its day
 * when it wrote only a day, earliest first; a camera that numbers its files
 * (DJI_0004, DJI_0005) breaks a tie by name, and files with no date come
 * last, newest upload first. The id last keeps the pages from overlapping.
 */
function mediaOrder(order: MediaOrder): SQL[] {
  if (order === "newest") return [desc(customShellMedia.createdAt), desc(customShellMedia.id)]
  return [
    sql`(select coalesce(d.recorded_at, d.recorded_on::timestamptz) from video_media_recorded_dates d where d.media_id = ${customShellMedia.id}) asc nulls last`,
    asc(customShellMedia.originalName),
    desc(customShellMedia.createdAt),
    desc(customShellMedia.id),
  ]
}

/**
 * Files in a project that look like these: the same name and the same size
 * (Polish/14 Part 29). Answers the names that match, so the Media panel can
 * ask before sending a file again.
 */
export async function findRepeatUploads(
  userId: string,
  projectId: string,
  files: { name: string; size: number }[],
  database: CustomShellDb = db
) {
  if (!files.length) return []
  const mediaIds = await mediaIdsForScope(userId, { type: "project", id: projectId }, database)
  if (!mediaIds.length) return []
  const rows = await database
    .select({ name: customShellMedia.originalName, size: customShellMedia.fileSize })
    .from(customShellMedia)
    .where(
      and(
        eq(customShellMedia.userId, userId),
        inArray(customShellMedia.id, mediaIds),
        or(...files.map((file) => and(eq(customShellMedia.originalName, file.name), eq(customShellMedia.fileSize, file.size))))
      )
    )
  return [...new Set(rows.map((row) => row.name))]
}

/** Every file, the ones in no collection, the open video's and each collection, over one filter. */
async function countByCollection(
  where: SQL | undefined,
  thisVideo: SQL | undefined,
  database: CustomShellDb
): Promise<MediaCollectionCounts> {
  const [[totals], perCollection] = await Promise.all([
    database
      .select({
        all: count(),
        uncollected: sql<number>`count(*) filter (where not exists (select 1 from video_media_collection_items i where i.media_id = ${customShellMedia.id}))`.mapWith(Number),
        thisVideo: thisVideo
          ? sql<number>`count(*) filter (where ${thisVideo})`.mapWith(Number)
          : sql<number>`0`.mapWith(Number),
      })
      .from(customShellMedia)
      .where(where),
    database
      .select({
        collectionId: videoMediaCollectionItems.collectionId,
        total: count(),
      })
      .from(videoMediaCollectionItems)
      .innerJoin(
        customShellMedia,
        eq(customShellMedia.id, videoMediaCollectionItems.mediaId)
      )
      .where(where)
      .groupBy(videoMediaCollectionItems.collectionId),
  ])
  return {
    all: totals?.all ?? 0,
    uncollected: totals?.uncollected ?? 0,
    this_video: totals?.thisVideo ?? 0,
    by_collection: Object.fromEntries(
      perCollection.map((row) => [row.collectionId, row.total])
    ),
  }
}

/**
 * Library rows as the studio hands them to the browser, in the order given:
 * with the address to play and what the worker has made of each. Anything a
 * panel lets you drag onto the timeline goes through here, so a dragged file
 * becomes the same clip wherever it was dragged from.
 */
export async function serializeVideoMedia(
  rows: (typeof customShellMedia.$inferSelect)[],
  database: CustomShellDb = db
): Promise<VideoMediaItem[]> {
  const mediaIds = rows.map((row) => row.id)
  const [collections, proxies, filmstrips, linkSources, extras, recordedDates, lengths] = await Promise.all([
    collectionIdsByMedia(mediaIds, database),
    videoStateByMedia(videoMediaProxies, mediaIds, database),
    videoStateByMedia(videoMediaFilmstrips, mediaIds, database),
    linkSourcesByMedia(mediaIds, database),
    proxyExtrasByMedia(mediaIds, database),
    recordedDatesByMedia(mediaIds, database),
    lengthsByMedia(mediaIds, database),
  ])
  return Promise.all(
    rows.map(async (row) => {
      const base = await serializeMedia(row)
      const proxy = proxies.get(row.id)
      const filmstrip = filmstrips.get(row.id)
      const extra = extras.get(row.id)
      return {
        ...base,
        playback_url: await videoPlaybackUrl(base.url, proxy ? { ...proxy, roughPath: extra?.roughPath ?? null } : null),
        proxy_status: proxy?.status ?? null,
        proxy_note: proxy?.status === "queued" ? (proxy.error ?? null) : null,
        proxy_stage: proxy?.stage ?? null,
        proxy_progress: proxy?.progress ?? null,
        filmstrip_status: filmstrip?.status ?? null,
        filmstrip_stage: filmstrip?.stage ?? null,
        filmstrip_progress: filmstrip?.progress ?? null,
        collection_ids: collections.get(row.id) ?? [],
        recorded_on: recordedDates.get(row.id)?.on ?? null,
        recorded_at: recordedDates.get(row.id)?.at ?? null,
        ...(lengths.has(row.id) ? { duration_ms: lengths.get(row.id) } : {}),
        ...(linkSources.has(row.id) ? { link_source: linkSources.get(row.id) } : {}),
        ...(extra?.hdr ? { hdr: extra.hdr, hdr_converted: extra.hdrConverted } : {}),
        ...(extra?.removedAt ? { original_removed: true as const } : {}),
      }
    })
  )
}

/**
 * A document sees files uploaded on its own shelf plus files already present
 * in its saved timeline/slides. Reading the saved document keeps older work
 * visible without a one-off data backfill.
 */
export async function mediaIdsForScope(
  userId: string,
  scope: MediaScope,
  database: CustomShellDb
) {
  if (scope.type === "project") {
    const [project] = await database
      .select({ id: videoProjects.id })
      .from(videoProjects)
      .where(and(eq(videoProjects.id, scope.id), eq(videoProjects.userId, userId)))
      .limit(1)
    if (!project) throw new Error(PROJECT_NOT_FOUND_MESSAGE)

    // The shelf, plus every file on any of the project's video timelines,
    // read out of the stored JSON by the database so a project of hundreds
    // of videos never sends their timelines here.
    const [attached, onTimelines] = await Promise.all([
      database
        .select({ mediaId: videoProjectMedia.mediaId })
        .from(videoProjectMedia)
        .where(eq(videoProjectMedia.projectId, scope.id)),
      database
        .selectDistinct({
          mediaId: sql<string>`jsonb_path_query(${videoProjectVideos.timeline}, '$.tracks[*].clips[*].mediaId') #>> '{}'`,
        })
        .from(videoProjectVideos)
        .where(eq(videoProjectVideos.projectId, scope.id)),
    ])
    return Array.from(
      new Set([
        ...attached.map((row) => row.mediaId),
        ...onTimelines.flatMap((row) => (row.mediaId ? [row.mediaId] : [])),
      ])
    )
  }

  // A carousel's shelf is its carousel project's: what was uploaded in any
  // of the project's carousels, and every picture on their slides.
  const [carousel] = await database
    .select({ projectId: videoCarousels.carouselProjectId })
    .from(videoCarousels)
    .where(and(eq(videoCarousels.id, scope.id), eq(videoCarousels.userId, userId)))
    .limit(1)
  if (!carousel) throw new Error(CAROUSEL_NOT_FOUND_MESSAGE)

  const [attached, carousels] = await Promise.all([
    database
      .select({ mediaId: videoCarouselProjectMedia.mediaId })
      .from(videoCarouselProjectMedia)
      .where(eq(videoCarouselProjectMedia.projectId, carousel.projectId)),
    database
      .select({ slides: videoCarousels.slides })
      .from(videoCarousels)
      .where(eq(videoCarousels.carouselProjectId, carousel.projectId)),
  ])
  return Array.from(
    new Set([
      ...attached.map((row) => row.mediaId),
      ...carousels.flatMap((row) =>
        carouselSlidesOrNone(row.slides).flatMap((slide) =>
          slide.items.flatMap((item) =>
            item.type === "image" || item.type === "video" ? [item.mediaId] : []
          )
        )
      ),
    ])
  )
}

/** A carousel's slides, or none when they no longer read, so one bad carousel never empties the shelf. */
function carouselSlidesOrNone(value: unknown) {
  try {
    return requireCanonicalCarouselSlides(value)
  } catch {
    return []
  }
}

/** Attach a newly uploaded, owned media row to one owned editor document. */
export async function attachMediaToScope(
  userId: string,
  scope: MediaScope,
  mediaId: string,
  database: CustomShellDb = db
) {
  const [media] = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId)))
    .limit(1)
  if (!media) throw new Error("Media not found")

  if (scope.type === "project") {
    const [project] = await database
      .select({ id: videoProjects.id })
      .from(videoProjects)
      .where(and(eq(videoProjects.id, scope.id), eq(videoProjects.userId, userId)))
      .limit(1)
    if (!project) throw new Error(PROJECT_NOT_FOUND_MESSAGE)
    // The same file as one Free up space deleted the original of puts that original back (free-up-space.md).
    const { putOriginalBack } = await import("@/server/video/free-up-space")
    if (await putOriginalBack(userId, scope.id, mediaId, database)) return
    const createdAt = now()
    await database
      .insert(videoProjectMedia)
      .values({ projectId: scope.id, mediaId, createdAt })
      .onConflictDoNothing()
    // Which video it came from, for "This video only". A video outside this
    // project, or not the owner's, records nothing; the file is still added.
    if (scope.videoId) {
      const [video] = await database
        .select({ id: videoProjectVideos.id })
        .from(videoProjectVideos)
        .where(
          and(
            eq(videoProjectVideos.id, scope.videoId),
            eq(videoProjectVideos.projectId, scope.id),
            eq(videoProjectVideos.userId, userId)
          )
        )
        .limit(1)
      if (video) {
        await database
          .insert(videoMediaVideoOrigins)
          .values({ videoId: video.id, mediaId, createdAt })
          .onConflictDoNothing()
      }
    }
    return
  }

  // Uploaded in a carousel, it goes on its carousel project's shelf.
  const [carousel] = await database
    .select({ projectId: videoCarousels.carouselProjectId })
    .from(videoCarousels)
    .where(and(eq(videoCarousels.id, scope.id), eq(videoCarousels.userId, userId)))
    .limit(1)
  if (!carousel) throw new Error(CAROUSEL_NOT_FOUND_MESSAGE)
  await database
    .insert(videoCarouselProjectMedia)
    .values({ projectId: carousel.projectId, mediaId, createdAt: now() })
    .onConflictDoNothing()
}

/**
 * Put every file that clips pasted into a project use on that project's shelf,
 * and name the ones that could not be. A file that has been deleted, or that
 * belongs to somebody else, is reported back rather than thrown: one missing
 * file must not stop the rest of a paste from landing.
 */
export async function attachPastedMediaToProject(
  userId: string,
  projectId: string,
  mediaIds: string[],
  database: CustomShellDb = db
): Promise<{ missingMediaIds: string[] }> {
  const [project] = await database
    .select({ id: videoProjects.id })
    .from(videoProjects)
    .where(and(eq(videoProjects.id, projectId), eq(videoProjects.userId, userId)))
    .limit(1)
  if (!project) throw new Error(PROJECT_NOT_FOUND_MESSAGE)

  const wanted = Array.from(new Set(mediaIds))
  if (!wanted.length) return { missingMediaIds: [] }
  const owned = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(
      and(
        eq(customShellMedia.userId, userId),
        inArray(customShellMedia.id, wanted)
      )
    )
  if (owned.length) {
    const createdAt = now()
    await database
      .insert(videoProjectMedia)
      .values(owned.map((row) => ({ projectId, mediaId: row.id, createdAt })))
      .onConflictDoNothing()
  }
  const found = new Set(owned.map((row) => row.id))
  return { missingMediaIds: wanted.filter((id) => !found.has(id)) }
}

/** Try a person's own file's failed smooth copy and filmstrip again. */
export async function retryOwnedMediaPreparation(
  userId: string,
  mediaId: string,
  database: CustomShellDb = db
) {
  const [media] = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId)))
    .limit(1)
  if (!media) throw new Error("Media not found")
  await requeueFailedPlaybackJobs(mediaId, database)
}

/** Delete one owned file that is visible on the requested editor shelf. */
export async function deleteMediaFromScope(
  userId: string,
  scope: MediaScope,
  mediaId: string,
  database: CustomShellDb = db,
  deleteMedia: typeof deleteMediaAsAdmin = deleteMediaAsAdmin
) {
  const visibleMediaIds = await mediaIdsForScope(userId, scope, database)
  if (!visibleMediaIds.includes(mediaId)) throw new Error("Media not found")

  const [media] = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(and(eq(customShellMedia.id, mediaId), eq(customShellMedia.userId, userId)))
    .limit(1)
  if (!media) throw new Error("Media not found")

  // A copy of the voice made from this file by Fix a word goes with it.
  await forgetVoiceCopy(mediaId, database)
  const result = await deleteMedia([mediaId], database)
  if (result.deletedCount !== 1) throw new Error("Media not found")
}

/**
 * Each big video's rough 360p copy, while it has one (big-files.md), each
 * HDR video's kind (hdr-footage.md), and whether Free up space deleted its
 * original (free-up-space.md). Only rows with any of them.
 */
async function proxyExtrasByMedia(mediaIds: string[], database: CustomShellDb) {
  type Extra = { roughPath: string | null; hdr: HdrKind | null; hdrConverted: boolean; removedAt: Date | null }
  if (!mediaIds.length) return new Map<string, Extra>()
  const rows = await database
    .select({
      mediaId: videoMediaProxies.mediaId,
      roughPath: videoMediaProxies.roughPath,
      hdr: videoMediaProxies.hdr,
      hdrConverted: videoMediaProxies.hdrConverted,
      removedAt: videoMediaProxies.originalRemovedAt,
    })
    .from(videoMediaProxies)
    .where(
      and(
        inArray(videoMediaProxies.mediaId, mediaIds),
        or(isNotNull(videoMediaProxies.roughPath), isNotNull(videoMediaProxies.hdr), isNotNull(videoMediaProxies.originalRemovedAt))
      )
    )
  return new Map(rows.map(({ mediaId, ...extra }) => [mediaId, extra] as const))
}

/**
 * How long each video or sound runs, from what the worker already keeps: the
 * smooth copy's length first, then the filmstrip's, then the sound wave's.
 * Nothing new is stored for this.
 */
async function lengthsByMedia(mediaIds: string[], database: CustomShellDb) {
  const lengths = new Map<string, number>()
  if (!mediaIds.length) return lengths
  const [proxies, filmstrips, waves] = await Promise.all(
    [videoMediaProxies, videoMediaFilmstrips, videoMediaWaveforms].map((table) =>
      database
        .select({ mediaId: table.mediaId, durationMs: table.durationMs })
        .from(table)
        .where(and(inArray(table.mediaId, mediaIds), isNotNull(table.durationMs)))
    )
  )
  // Read from the last to the first, so the first that knows the length wins.
  for (const rows of [waves, filmstrips, proxies]) {
    for (const row of rows) if (row.durationMs && row.durationMs > 0) lengths.set(row.mediaId, row.durationMs)
  }
  return lengths
}

/** When each file was filmed, for the files the worker found it in. */
async function recordedDatesByMedia(mediaIds: string[], database: CustomShellDb) {
  type Recorded = { on: string | null; at: string | null }
  if (!mediaIds.length) return new Map<string, Recorded>()
  const rows = await database
    .select({ mediaId: videoMediaRecordedDates.mediaId, on: videoMediaRecordedDates.recordedOn, at: videoMediaRecordedDates.recordedAt })
    .from(videoMediaRecordedDates)
    .where(
      and(
        inArray(videoMediaRecordedDates.mediaId, mediaIds),
        or(isNotNull(videoMediaRecordedDates.recordedOn), isNotNull(videoMediaRecordedDates.recordedAt))
      )
    )
  return new Map(rows.map(({ mediaId, on, at }) => [mediaId, { on, at: at ? new Date(at).toISOString() : null }] as const))
}

async function videoStateByMedia(
  table: typeof videoMediaProxies | typeof videoMediaFilmstrips,
  mediaIds: string[],
  database: CustomShellDb
) {
  const byMedia = new Map<
    string,
    {
      status: string
      storagePath: string | null
      error: string | null
      stage: MediaJobStage | null
      progress: number | null
    }
  >()
  if (!mediaIds.length) return byMedia
  const rows = await database
    .select({
      mediaId: table.mediaId,
      status: table.status,
      storagePath: table.storagePath,
      error: table.error,
      stage: table.stage,
      progress: table.progress,
    })
    .from(table)
    .where(inArray(table.mediaId, mediaIds))
  for (const row of rows) {
    byMedia.set(row.mediaId, {
      status: row.status,
      storagePath: row.storagePath,
      error: row.error,
      // Only a job under way has a step; a finished or waiting row keeps
      // its last one, which no longer means anything.
      stage: row.status === "generating" ? row.stage : null,
      progress: row.status === "generating" ? row.progress : null,
    })
  }
  return byMedia
}
