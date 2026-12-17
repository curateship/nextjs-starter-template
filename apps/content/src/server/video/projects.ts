import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  sql,
  type SQL,
} from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"

import {
  PROJECT_NAME_MAX,
  PROJECT_NAME_REQUIRED_MESSAGE,
  PROJECT_NOT_FOUND_MESSAGE,
  INTRO_OUTRO_NOT_A_VIDEO_MESSAGE,
} from "@/lib/video/projects"
import type { AspectRatio } from "@/lib/video/timeline-schema"
import { LOOK_PICTURE_NOT_AN_IMAGE_MESSAGE } from "@/lib/video/visual-style"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import {
  deleteMediaAsAdmin,
  findOwnedImageByUrl,
  serializeMedia,
} from "@/server/media/library"
import { customShellMedia } from "@/server/schema"
import { mediaStillInUse } from "@/server/video/media-in-use"
import {
  insertVideo,
  NOT_LOOKED_AT_YET,
  removeVideoFiles,
  sourcesForVideos,
  thumbnailsForVideos,
  type VideoItem,
  type VideoSource,
  type VideoThumbnail,
} from "@/server/video/project-videos"
import {
  videoActors,
  videoAiGenerations,
  videoCarousels,
  videoFirstFrames,
  videoThumbnails,
  videoProjects,
  videoProjectVideos,
  type VideoProjectRow,
} from "@/server/video/schema"

/**
 * Projects: the projects table, and what a project holds for all its videos
 * (`workspace/docs/project-videos.md`). A project's videos, and the one write
 * path for a timeline, are in `project-videos.ts`.
 */

/** A row of the projects table. */
export type ProjectItem = {
  id: string
  name: string
  /** Its videos that are not archived. */
  video_count: number
  /** Those videos' lengths added together. */
  duration_ms: number
  /** The shapes those videos are in, most used first. */
  aspects: AspectRatio[]
  /** The picture of its last edited video. */
  thumbnail_url: string | null
  /** A picture is waiting to be made, so the list looks again shortly. */
  thumbnail_pending: boolean
  /**
   * The project's look, set in Project settings (see visual-style.ts). Null
   * when it has neither a style line nor a look picture.
   */
  look: { style: string | null; picture_url: string | null } | null
  /** Videos from the library added before and after every export (intro-and-outro.md). */
  intro_media_id: string | null
  outro_media_id: string | null
  pinned: boolean
  archived: boolean
  /** The person's No project, which the Editors block makes with no project (editors-block.md). */
  no_project: boolean
  /** The actors with a first frame in this project, earliest first. */
  actors: ProjectActor[]
  /** The viral video its last edited copying video copies. */
  source: ProjectSource | null
  created_at: string
  updated_at: string
}

export type ProjectActor = { id: string; name: string; image_url: string }

export type ProjectSource = VideoSource

export type ProjectListResponse = {
  projects: ProjectItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export function cleanProjectName(value: string) {
  const name = value.trim().replace(/\s+/g, " ")
  if (!name) {
    throw new Error(PROJECT_NAME_REQUIRED_MESSAGE)
  }
  return name.slice(0, PROJECT_NAME_MAX)
}

export async function getOwnedProject(
  userId: string,
  projectId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select()
    .from(videoProjects)
    .where(and(eq(videoProjects.id, projectId), eq(videoProjects.userId, userId)))
    .limit(1)
  if (!row) {
    throw new Error(PROJECT_NOT_FOUND_MESSAGE)
  }
  return row
}

/** What a projects table row shows beside the project's own columns. */
type ProjectExtras = {
  videos: { count: number; durationMs: number; aspects: AspectRatio[] }
  thumbnail: VideoThumbnail
  lookPictures: Map<string, string>
  actors: ProjectActor[]
  source: ProjectSource | null
}

const NO_VIDEOS = { count: 0, durationMs: 0, aspects: [] as AspectRatio[] }

function serializeProject(
  row: VideoProjectRow,
  { videos, thumbnail, lookPictures, actors, source }: ProjectExtras
): ProjectItem {
  const lookPicture = row.styleMediaId
    ? (lookPictures.get(row.styleMediaId) ?? null)
    : null
  return {
    id: row.id,
    name: row.name,
    video_count: videos.count,
    duration_ms: videos.durationMs,
    aspects: videos.aspects,
    thumbnail_url: thumbnail.url,
    thumbnail_pending: thumbnail.pending,
    look:
      row.style || lookPicture
        ? { style: row.style, picture_url: lookPicture }
        : null,
    intro_media_id: row.introMediaId,
    outro_media_id: row.outroMediaId,
    pinned: row.pinnedAt !== null,
    archived: row.archivedAt !== null,
    no_project: row.isNoProject,
    actors,
    source,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  }
}

/**
 * The count, length and shapes of a page of projects' videos, in one query.
 * Archived videos are left out, as the Videos tab leaves them out.
 */
async function videoTotalsFor(rows: VideoProjectRow[], database: CustomShellDb) {
  const totals = new Map<string, ProjectExtras["videos"]>()
  if (!rows.length) return totals
  const found = await database
    .select({
      projectId: videoProjectVideos.projectId,
      aspect: videoProjectVideos.aspect,
      count: sql<number>`count(*)::int`,
      durationMs: sql<number>`coalesce(sum(${videoProjectVideos.durationMs}), 0)::int`,
    })
    .from(videoProjectVideos)
    .where(
      and(
        inArray(videoProjectVideos.projectId, rows.map((row) => row.id)),
        isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.deletedAt)
      )
    )
    .groupBy(videoProjectVideos.projectId, videoProjectVideos.aspect)
    .orderBy(desc(sql`3`))
  for (const row of found) {
    const total = totals.get(row.projectId) ?? { count: 0, durationMs: 0, aspects: [] }
    total.count += row.count
    total.durationMs += row.durationMs
    total.aspects.push(row.aspect as AspectRatio)
    totals.set(row.projectId, total)
  }
  return totals
}

/**
 * Each project's last edited video, for its picture, and its last edited
 * video that copies a viral video, for the "Copies" line. Two queries.
 */
async function latestVideosFor(rows: VideoProjectRow[], database: CustomShellDb) {
  const thumbnails = new Map<string, VideoThumbnail>()
  const sources = new Map<string, ProjectSource>()
  if (!rows.length) return { thumbnails, sources }
  const ids = rows.map((row) => row.id)
  const [latest, copying] = await Promise.all([
    database
      .selectDistinctOn([videoProjectVideos.projectId], {
        id: videoProjectVideos.id,
        projectId: videoProjectVideos.projectId,
        updatedAt: videoProjectVideos.updatedAt,
      })
      .from(videoProjectVideos)
      .where(and(inArray(videoProjectVideos.projectId, ids), isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.deletedAt)))
      .orderBy(videoProjectVideos.projectId, desc(videoProjectVideos.updatedAt)),
    database
      .selectDistinctOn([videoProjectVideos.projectId], {
        projectId: videoProjectVideos.projectId,
        userId: videoProjectVideos.userId,
        sourceViralVideoId: videoProjectVideos.sourceViralVideoId,
      })
      .from(videoProjectVideos)
      .where(
        and(
          inArray(videoProjectVideos.projectId, ids),
          isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.deletedAt),
          isNotNull(videoProjectVideos.sourceViralVideoId)
        )
      )
      .orderBy(videoProjectVideos.projectId, desc(videoProjectVideos.updatedAt)),
  ])
  const [pictures, copied] = await Promise.all([
    thumbnailsForVideos(latest, database),
    sourcesForVideos(copying, database),
  ])
  for (const row of latest) {
    thumbnails.set(row.projectId, pictures.get(row.id) ?? NOT_LOOKED_AT_YET)
  }
  for (const row of copying) {
    const source = row.sourceViralVideoId ? copied.get(row.sourceViralVideoId) : undefined
    if (source) sources.set(row.projectId, source)
  }
  return { thumbnails, sources }
}

/**
 * The addresses of the look pictures of a page of projects, in one query. The
 * column is only ever set to the owner's own picture and is blanked when the
 * picture is deleted. The owner is checked here as well, so a picture can only
 * ever be shown to the person it belongs to.
 */
async function lookPicturesFor(
  rows: VideoProjectRow[],
  database: CustomShellDb
) {
  const withPicture = rows.filter((row) => row.styleMediaId)
  const pictures = new Map<string, string>()
  if (!withPicture.length) return pictures
  const media = await database
    .select()
    .from(customShellMedia)
    .where(
      and(
        inArray(customShellMedia.id, [
          ...new Set(withPicture.map((row) => row.styleMediaId!)),
        ]),
        inArray(customShellMedia.userId, [
          ...new Set(withPicture.map((row) => row.userId)),
        ])
      )
    )
  for (const row of media) {
    pictures.set(row.id, (await serializeMedia(row)).url)
  }
  return pictures
}

const actorPicture = alias(customShellMedia, "project_actor_picture")

/**
 * The actors with a first frame in each of a page of projects, in one query.
 * An actor whose picture is gone is left out rather than drawn broken.
 */
async function actorsFor(rows: VideoProjectRow[], database: CustomShellDb) {
  const actors = new Map<string, ProjectActor[]>()
  if (!rows.length) return actors
  const found = await database
    .selectDistinctOn([videoFirstFrames.projectId, videoActors.id], {
      projectId: videoFirstFrames.projectId,
      actor: videoActors,
      picture: actorPicture,
      firstAt: videoFirstFrames.createdAt,
    })
    .from(videoFirstFrames)
    .innerJoin(videoActors, eq(videoActors.id, videoFirstFrames.actorId))
    .innerJoin(
      actorPicture,
      and(
        eq(actorPicture.id, videoActors.imageMediaId),
        eq(actorPicture.userId, videoActors.userId)
      )
    )
    .where(
      inArray(
        videoFirstFrames.projectId,
        rows.map((row) => row.id)
      )
    )
    .orderBy(
      videoFirstFrames.projectId,
      videoActors.id,
      videoFirstFrames.createdAt
    )
  found.sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime())
  for (const row of found) {
    if (!row.projectId) continue
    const list = actors.get(row.projectId) ?? []
    list.push({
      id: row.actor.id,
      name: row.actor.name,
      image_url: (await serializeMedia(row.picture)).url,
    })
    actors.set(row.projectId, list)
  }
  return actors
}

/**
 * Everything a page of rows shows besides its own columns, in a handful of
 * queries however many rows there are.
 */
async function extrasFor(rows: VideoProjectRow[], database: CustomShellDb) {
  const [videos, latest, lookPictures, actors] = await Promise.all([
    videoTotalsFor(rows, database),
    latestVideosFor(rows, database),
    lookPicturesFor(rows, database),
    actorsFor(rows, database),
  ])
  return (row: VideoProjectRow): ProjectExtras => ({
    videos: videos.get(row.id) ?? NO_VIDEOS,
    // A project with no video yet has no picture to wait for.
    thumbnail: latest.thumbnails.get(row.id) ?? { url: null, pending: false },
    lookPictures,
    actors: actors.get(row.id) ?? [],
    source: latest.sources.get(row.id) ?? null,
  })
}

/** One row, pictures included. Every single-project answer goes through here. */
export async function serializeOneProject(
  row: VideoProjectRow,
  database: CustomShellDb
) {
  return serializeProject(row, (await extrasFor([row], database))(row))
}

export async function listOwnedProjects({
  userId,
  page = 1,
  pageSize = 24,
  search = "",
  actorId,
  database = db,
}: {
  userId: string
  page?: number
  pageSize?: number
  search?: string
  /** Only projects with a first frame of this actor. */
  actorId?: string
  database?: CustomShellDb
}): Promise<ProjectListResponse> {
  const safePage = Math.max(1, Math.floor(page))
  const safePageSize = Math.min(100, Math.max(1, Math.floor(pageSize)))

  const filters: SQL[] = [
    eq(videoProjects.userId, userId),
    // A project archived in the old Video app stays out of the list.
    isNull(videoProjects.archivedAt),
  ]
  if (actorId) {
    filters.push(
      inArray(
        videoProjects.id,
        database
          .select({ id: sql<string>`${videoFirstFrames.projectId}` })
          .from(videoFirstFrames)
          .where(
            and(
              eq(videoFirstFrames.userId, userId),
              eq(videoFirstFrames.actorId, actorId)
            )
          )
      )
    )
  }
  const cleanedSearch = search.trim()
  if (cleanedSearch) {
    // The wildcards are escaped so a search for "%" finds a project called
    // "100%" instead of matching everything.
    filters.push(
      ilike(videoProjects.name, `%${cleanedSearch.replace(/([\\%_])/g, "\\$1")}%`)
    )
  }
  const where = and(...filters)

  const [rows, [totals]] = await Promise.all([
    database
      .select()
      .from(videoProjects)
      .where(where)
      // Pinned projects first, so a page never leaves one out, and No project last, which Move to project
      // offers beside the projects (`editors-block.md`).
      .orderBy(
        videoProjects.isNoProject,
        sql`${videoProjects.pinnedAt} is null`,
        desc(videoProjects.updatedAt),
        desc(videoProjects.id)
      )
      .limit(safePageSize)
      .offset((safePage - 1) * safePageSize),
    database.select({ total: count() }).from(videoProjects).where(where),
  ])

  const extras = await extrasFor(rows, database)
  const total = totals?.total ?? 0
  return {
    projects: rows.map((row) => serializeProject(row, extras(row))),
    total,
    page: safePage,
    page_size: safePageSize,
    total_pages: Math.max(1, Math.ceil(total / safePageSize)),
  }
}

export async function getOwnedProjectItem(
  userId: string,
  projectId: string,
  database: CustomShellDb = db
): Promise<ProjectItem> {
  return serializeOneProject(await getOwnedProject(userId, projectId, database), database)
}

/** A new project with its first video, named after the project. */
export async function createOwnedProject(
  userId: string,
  name: string,
  database: CustomShellDb = db
): Promise<{ project: ProjectItem; video: VideoItem["id"] }> {
  const createdAt = now()
  const cleanedName = cleanProjectName(name)
  const created = await database.transaction(async (tx) => {
    const [row] = await tx
      .insert(videoProjects)
      .values({
        id: uuid(),
        userId,
        name: cleanedName,
        createdAt,
        updatedAt: createdAt,
      })
      .returning()
    const video = await insertVideo(
      userId,
      row.id,
      { name: cleanedName },
      tx
    )
    return { row, videoId: video.id }
  })
  const [project] = await database
    .select()
    .from(videoProjects)
    .where(eq(videoProjects.id, created.row.id))
  return { project: await serializeOneProject(project, database), video: created.videoId }
}

/**
 * Project settings: the name and the look, saved together. Neither is part
 * of a timeline, so an editor open on one of the videos carries on saving.
 * The look picture arrives as the address the Media picker handed back and
 * is kept by its library id; anything that is not one of the person's own
 * pictures is refused. Each video's spend limit is its own
 * (`saveVideoSpendLimit`).
 */
export async function saveOwnedProjectSettings(
  userId: string,
  projectId: string,
  settings: {
    name: string
    style: string | null
    lookPictureUrl: string | null
    /** Left out keeps what is set. Null takes it off. */
    introMediaId?: string | null
    outroMediaId?: string | null
  },
  database: CustomShellDb = db
): Promise<ProjectItem> {
  for (const mediaId of [settings.introMediaId, settings.outroMediaId]) {
    if (mediaId) await requireOwnedVideoFile(userId, mediaId, database)
  }
  let styleMediaId: string | null = null
  if (settings.lookPictureUrl) {
    const picture = await findOwnedImageByUrl(
      userId,
      settings.lookPictureUrl,
      database
    )
    if (picture?.fileType !== "image") {
      throw new Error(LOOK_PICTURE_NOT_AN_IMAGE_MESSAGE)
    }
    styleMediaId = picture.id
  }
  const [row] = await database
    .update(videoProjects)
    .set({
      name: cleanProjectName(settings.name),
      style: settings.style?.trim() || null,
      styleMediaId,
      ...(settings.introMediaId !== undefined ? { introMediaId: settings.introMediaId } : {}),
      ...(settings.outroMediaId !== undefined ? { outroMediaId: settings.outroMediaId } : {}),
      updatedAt: now(),
    })
    .where(and(eq(videoProjects.id, projectId), eq(videoProjects.userId, userId)))
    .returning()
  if (!row) {
    throw new Error(PROJECT_NOT_FOUND_MESSAGE)
  }
  return serializeOneProject(row, database)
}

async function requireOwnedVideoFile(userId: string, mediaId: string, database: CustomShellDb) {
  const [media] = await database
    .select({ id: customShellMedia.id })
    .from(customShellMedia)
    .where(
      and(
        eq(customShellMedia.id, mediaId),
        eq(customShellMedia.userId, userId),
        eq(customShellMedia.fileType, "video")
      )
    )
    .limit(1)
  if (!media) throw new Error(INTRO_OUTRO_NOT_A_VIDEO_MESSAGE)
}

/**
 * The pictures and clips a project's first frames and AI clips were made as,
 * and its thumbnails' drawn pictures (`thumbnails.md`). They belong to the
 * project, so they go when it goes, unless something else uses them by then
 * (see `mediaStillInUse`).
 */
async function madeForProjects(projectIds: string[], database: CustomShellDb) {
  if (!projectIds.length) return []
  const [frames, clips, thumbnails] = await Promise.all([
    database
      .select({ id: videoFirstFrames.imageMediaId })
      .from(videoFirstFrames)
      .where(inArray(videoFirstFrames.projectId, projectIds)),
    database
      .select({
        output: videoAiGenerations.outputMediaId,
        start: videoAiGenerations.firstFrameMediaId,
      })
      .from(videoAiGenerations)
      .where(inArray(videoAiGenerations.projectId, projectIds)),
    database
      .select({ id: videoThumbnails.mediaId })
      .from(videoThumbnails)
      .where(inArray(videoThumbnails.projectId, projectIds)),
  ])
  return [
    ...new Set([
      ...frames.map((row) => row.id),
      ...thumbnails.map((row) => row.id).filter((id): id is string => !!id),
      ...clips.flatMap((row) => [row.output, row.start]).filter(
        (id): id is string => !!id
      ),
    ]),
  ]
}

/**
 * Deleting projects, with every video in them. The library files a project
 * merely used are left alone on purpose: they are the person's own library,
 * shared with every other project, and a delete here must never take footage
 * away from somewhere else.
 *
 * What was made for the project does go. Its first frames and AI clips go with
 * the row, and their pictures and clips leave storage afterwards unless
 * another project, an actor or a carousel still uses them. A picture that will
 * not come out is logged and left in the library, where it can be deleted by
 * hand; the project is gone either way.
 *
 * Its videos' exports and pictures do go, because their rows go with it.
 * Their files are removed from storage first, the same way deleting an export
 * does it, and a project with a file that would not come out is kept and
 * comes back in `failed_ids`, so no file is ever left with nothing pointing
 * at it.
 */
export async function deleteOwnedProjects(
  userId: string,
  projectIds: string[],
  database: CustomShellDb = db,
  /**
   * The delete window asks each time (workspace/docs/carousel-projects.md):
   * true deletes the carousels made from the projects too, false keeps them
   * with no "made from" project.
   */
  deleteCarousels = false
): Promise<{ deleted_ids: string[]; failed_ids: string[] }> {
  const uniqueIds = Array.from(new Set(projectIds))
  if (!uniqueIds.length) return { deleted_ids: [], failed_ids: [] }

  const videos = await database
    .select({ id: videoProjectVideos.id, projectId: videoProjectVideos.projectId })
    .from(videoProjectVideos)
    .innerJoin(videoProjects, eq(videoProjects.id, videoProjectVideos.projectId))
    .where(and(eq(videoProjects.userId, userId), inArray(videoProjects.id, uniqueIds)))
  const clean = await removeVideoFiles(videos.map((video) => video.id), database)
  const failed = new Set(
    videos.filter((video) => !clean.has(video.id)).map((video) => video.projectId)
  )

  const failedIds = Array.from(failed)
  const deletable = uniqueIds.filter((id) => !failed.has(id))
  if (!deletable.length) return { deleted_ids: [], failed_ids: failedIds }

  const made = await madeForProjects(deletable, database)
  // Carousels and projects go together or not at all, so a failure never
  // leaves a project whose carousels were already deleted.
  const rows = await database.transaction(async (tx) => {
    if (deleteCarousels) {
      // The carousels' own kept exports stay, as when a carousel is deleted
      // from its list (workspace/docs/carousel-exports.md).
      await tx
        .delete(videoCarousels)
        .where(
          and(
            eq(videoCarousels.userId, userId),
            inArray(videoCarousels.projectId, deletable)
          )
        )
    }
    return tx
      .delete(videoProjects)
      .where(
        and(
          eq(videoProjects.userId, userId),
          inArray(videoProjects.id, deletable)
        )
      )
      .returning({ id: videoProjects.id })
  })

  const inUse = await mediaStillInUse(userId, made, database)
  const unused = made.filter((id) => !inUse.has(id))
  if (unused.length) {
    try {
      await deleteMediaAsAdmin(unused, database)
    } catch (error) {
      console.error("A deleted project's AI pictures stayed in storage", error)
    }
  }

  return { deleted_ids: rows.map((row) => row.id), failed_ids: failedIds }
}
