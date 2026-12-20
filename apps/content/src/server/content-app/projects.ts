import { and, eq, inArray, isNull, sql } from "drizzle-orm"

import { ANALYSIS_TOPIC_MAX } from "@/lib/viral/analysis"
import { carouselSlideSchema, type CarouselFormat, type CarouselSlide } from "@/lib/video/carousel-schema"
import type { ArchivedFiles } from "@/lib/video/archived-videos"
import type { VideoStatus } from "@/lib/video/project-videos"
import { readThumbnailLayers, type ThumbnailDesign } from "@/lib/video/thumbnails"
import { projectDescriptionText } from "@/lib/social/project-description"
import { nameThumbnails, pickVideoThumbnails } from "@/lib/content-app/draft-thumbnails"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { videoCarouselProjects, videoProjects } from "@/server/video/schema"
import { viralProjects } from "@/server/viral/schema"

/**
 * One project in Content (`workspace/docs/content-app.md`, "One project").
 *
 * A project is one thing you promote, Promo's meaning (Tyler, 26 Nov 2026:
 * "One thing you promote"). It is a row in `promo_projects`, and its research,
 * its videos and its carousels are a row in `viral_projects`, one in
 * `video_projects` and one in `video_carousel_projects` **under the same id**
 * (carousels since Tyler, 27 Nov 2026: "Merge Carousels into projects"). The same id is the link: the project's page, its
 * Research and its video editor all open on it, and nothing has to look one up
 * from another.
 *
 * Every script is written for the project's description, so
 * `viral_projects.topic` is the description's plain words, written here
 * whenever the description is saved. That `viral_projects` row, kind `home`,
 * holds the project's Vault ideas and hooks. IG Research's projects are rows
 * of their own, kind `research`, filed under a project by
 * `content_project_id` (`workspace/docs/ig-research.md`).
 */

/** The description's plain words as Research's topic, cut to the length an analysis takes. */
export function researchTopic(description: string) {
  return projectDescriptionText(description).replace(/\s+/g, " ").trim().slice(0, ANALYSIS_TOPIC_MAX)
}

/**
 * Makes the project's research, video and carousel rows when they are missing. Run when
 * a project is made or duplicated, and again when its page opens, so a project
 * from before Content, or one whose parts were lost, gets them back. Two tabs
 * opening at once both run it: the rows are keyed by the project's id, and the
 * second insert does nothing.
 */
export async function ensureProjectParts(projectId: string, database: CustomShellDb = defaultDb): Promise<boolean> {
  const [project] = await database
    .select({
      id: promoProjects.id,
      userId: promoProjects.userId,
      name: promoProjects.name,
      description: promoProjects.description,
    })
    .from(promoProjects)
    .where(eq(promoProjects.id, projectId))
    .limit(1)
  if (!project) return false
  const at = new Date()
  await database
    .insert(viralProjects)
    .values({
      id: project.id,
      ownerId: project.userId,
      name: project.name,
      topic: researchTopic(project.description),
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing()
  await database
    .insert(videoProjects)
    .values({ id: project.id, userId: project.userId, name: project.name, createdAt: at, updatedAt: at })
    .onConflictDoNothing()
  await database
    .insert(videoCarouselProjects)
    .values({ id: project.id, userId: project.userId, name: project.name, createdAt: at, updatedAt: at })
    .onConflictDoNothing()
  return true
}

/**
 * Keeps the research, video and carousel rows named as the project is, and Research's
 * topic on its description, after either is saved.
 */
export async function syncProjectParts(projectId: string, database: CustomShellDb = defaultDb) {
  const [project] = await database
    .select({ name: promoProjects.name, description: promoProjects.description })
    .from(promoProjects)
    .where(eq(promoProjects.id, projectId))
    .limit(1)
  if (!project) return
  const at = new Date()
  await database
    .update(viralProjects)
    .set({ name: project.name, topic: researchTopic(project.description), updatedAt: at })
    .where(eq(viralProjects.id, projectId))
  await database.update(videoProjects).set({ name: project.name, updatedAt: at }).where(eq(videoProjects.id, projectId))
  await database.update(videoCarouselProjects).set({ name: project.name, updatedAt: at }).where(eq(videoCarouselProjects.id, projectId))
}

/**
 * Deletes a project's videos, carousels and research before the project
 * itself goes. Video's and Research's own deletes take their files out of
 * storage, so they run here rather than as a cascade, which would leave the
 * files behind. A video whose files would not come out keeps the whole
 * project, with why. The project's carousels go with it, with no question
 * (Tyler, 27 Nov 2026: "Merge Carousels into projects"); their kept exports
 * stay, as when a carousel is deleted from its list. A carousel in another
 * project that was made from this one's videos stays there, made from none.
 */
export async function deleteProjectParts(userId: string, projectId: string, database: CustomShellDb = defaultDb) {
  // Imported here: both reach back into the project's own modules.
  const { deleteOwnedProjects } = await import("@/server/video/projects")
  const { deleteViralProjects } = await import("@/server/viral/projects")
  const { deleteOwnedCarouselProjects } = await import("@/server/video/carousel-projects")
  const [video] = await database
    .select({ id: videoProjects.id })
    .from(videoProjects)
    .where(eq(videoProjects.id, projectId))
    .limit(1)
  if (video) {
    const { failed_ids } = await deleteOwnedProjects(userId, [projectId], database, false)
    if (failed_ids.length) {
      throw new Error("A file of one of this project's videos would not come out of storage. Try deleting the project again.")
    }
  }
  await deleteOwnedCarouselProjects(userId, [projectId], database)
  await deleteViralProjects(userId, [projectId])
}

/** Which of these ids are projects, so a research or video row is known to belong to one. */
export async function projectIdsAmong(ids: string[], database: CustomShellDb = defaultDb): Promise<Set<string>> {
  const unique = [...new Set(ids)]
  if (!unique.length) return new Set()
  const rows = await database.select({ id: promoProjects.id }).from(promoProjects).where(inArray(promoProjects.id, unique))
  return new Set(rows.map((row) => row.id))
}

/** The drafts Content lists: the project's videos and its carousels. */
export type ProjectParts = {
  /** `thumbnailUrl` is the video's picture: its main thumbnail, else its first clip's frame (`project-thumbnails.md`). */
  videos: Array<{
    id: string
    name: string
    /** Draft, Exported or Posted, worked out from its exports and posts (content-status.md). */
    status: VideoStatus
    durationMs: number
    updatedAt: string
    archived: boolean
    thumbnailUrl: string | null
    /**
     * The thumbnail made for it that its card and right panel show in place of
     * `thumbnailUrl`: the starred one, else the newest (Tyler, 5 Dec 2026). Its
     * drawn picture when it has one, else its layers to draw.
     */
    thumbnail: { pictureUrl: string | null; design: ThumbnailDesign } | null
    /** The Flow run that saved it into the project, so its draft names the flow (Tyler, 28 Nov 2026). */
    fromRun: { runId: string; flowName: string } | null
    /** Its shape, "9:16", "16:9", "1:1" or "4:5", which its card is drawn in. */
    aspect: string
    /** How its files stand once it is Archived (archived-videos.md); null on any other video. */
    archivedFiles: ArchivedFiles | null
  }>
  /**
   * The project's carousels still in the carousel editor; `thumbnailUrl` is
   * the first slide's first picture, and `cover` the first slide itself with
   * its shape, which a card draws when the slide has no picture.
   */
  carousels: Array<{
    id: string
    name: string
    /** Draft, Exported or Posted, worked out from its exports and posts (content-status.md). */
    status: VideoStatus
    slides: number
    updatedAt: string
    archived: boolean
    isTemplate: boolean
    thumbnailUrl: string | null
    cover: { slide: CarouselSlide; format: CarouselFormat } | null
    /** Its shape, which its card is drawn in. */
    format: CarouselFormat
  }>
  /** The project's thumbnails (`thumbnails.md`): its title or its shape as its name, and the video it is for. */
  thumbnails: Array<{
    id: string
    name: string
    updatedAt: string
    pictureUrl: string | null
    shape: "wide" | "tall"
    forVideo: string | null
    /** Its layers, which a card draws while it has no picture. */
    design: ThumbnailDesign
  }>
}

/** The project's videos, carousels and thumbnails, made first if missing. */
export async function readProjectParts(userId: string, projectId: string, database: CustomShellDb = defaultDb): Promise<ProjectParts> {
  await ensureProjectParts(projectId, database)
  return readProjectDrafts(userId, projectId, database)
}

/**
 * A video project's videos, carousels and thumbnails as drafts, the person's
 * own only, with nothing made. The Editors block reads it for a draft's right
 * panel, the No project's included, which has no project page.
 */
export async function readProjectDrafts(userId: string, projectId: string, database: CustomShellDb = defaultDb): Promise<ProjectParts> {
  const { listProjectVideos } = await import("@/server/video/project-videos")
  const { listProjectCarousels } = await import("@/server/video/carousels")
  const { videoCarousels, videoFlowRuns, videoProjectVideos, videoThumbnails } = await import("@/server/video/schema")
  const { customShellMedia } = await import("@/server/schema")
  const { getPublicMediaUrl } = await import("@/server/media/storage")
  const [listed, carousels, thumbs] = await Promise.all([
    listProjectVideos({ userId, projectId, sort: "edited", database }),
    listProjectCarousels({ userId, projectId, sort: "edited", database }),
    database
      .select({
        id: videoThumbnails.id,
        title: videoThumbnails.title,
        name: videoThumbnails.name,
        shape: videoThumbnails.shape,
        backgroundColor: videoThumbnails.backgroundColor,
        layers: videoThumbnails.layers,
        updatedAt: videoThumbnails.updatedAt,
        createdAt: videoThumbnails.createdAt,
        isMain: videoThumbnails.isMain,
        videoId: videoThumbnails.videoId,
        forVideo: videoProjectVideos.name,
        storagePath: customShellMedia.storagePath,
      })
      .from(videoThumbnails)
      .leftJoin(videoProjectVideos, eq(videoProjectVideos.id, videoThumbnails.videoId))
      .leftJoin(customShellMedia, eq(customShellMedia.id, videoThumbnails.mediaId))
      // A thumbnail for a video in the Bin waits there with it, and comes back on Put back.
      .where(and(eq(videoThumbnails.projectId, projectId), eq(videoThumbnails.userId, userId), isNull(videoProjectVideos.deletedAt))),
  ])
  // The runs that saved a video here, so the draft says which flow made it.
  const runs = listed.videos.length
    ? await database
        .select({ videoId: videoFlowRuns.videoId, runId: videoFlowRuns.id, flowName: videoFlowRuns.flowName })
        .from(videoFlowRuns)
        .where(and(eq(videoFlowRuns.userId, userId), inArray(videoFlowRuns.videoId, listed.videos.map((video) => video.id))))
    : []
  const runOf = new Map(runs.map((run) => [run.videoId, { runId: run.runId, flowName: run.flowName }]))
  // Each video's shape, which its card is drawn in (Tyler, 28 Nov 2026: "fixed height and relative width").
  const shapes = listed.videos.length
    ? await database
        .select({ id: videoProjectVideos.id, aspect: videoProjectVideos.aspect })
        .from(videoProjectVideos)
        .where(inArray(videoProjectVideos.id, listed.videos.map((video) => video.id)))
    : []
  const shapeOf = new Map(shapes.map((row) => [row.id, row.aspect]))
  // Each carousel's first slide, for the cards that have no picture to show.
  const firstSlides = carousels.carousels.length
    ? await database
        .select({ id: videoCarousels.id, first: sql<unknown>`${videoCarousels.slides}->0` })
        .from(videoCarousels)
        .where(inArray(videoCarousels.id, carousels.carousels.map((carousel) => carousel.id)))
    : []
  const coverOf = new Map(firstSlides.map((row) => [row.id, carouselSlideSchema.safeParse(row.first)]))
  const pictureOf = new Map(
    await Promise.all(thumbs.map(async (row) => [row.id, row.storagePath ? await getPublicMediaUrl(row.storagePath) : null] as const))
  )
  // Each video's own thumbnail: the starred one, else the newest made, as the draft panel picks it.
  const thumbnailOf = pickVideoThumbnails(thumbs)
  return {
    videos: listed.videos.map((video) => ({
      id: video.id,
      name: video.name,
      status: video.status,
      durationMs: video.duration_ms,
      updatedAt: video.updated_at,
      archived: video.archived,
      thumbnailUrl: video.thumbnail_url,
      thumbnail: (() => {
        const row = thumbnailOf.get(video.id)
        return row
          ? {
              pictureUrl: pictureOf.get(row.id) ?? null,
              design: { shape: row.shape, backgroundColor: row.backgroundColor, layers: readThumbnailLayers(row.layers) },
            }
          : null
      })(),
      fromRun: runOf.get(video.id) ?? null,
      aspect: shapeOf.get(video.id) ?? "",
      archivedFiles: video.archived_files,
    })),
    carousels: carousels.carousels.map((carousel) => ({
      id: carousel.id,
      name: carousel.name,
      status: carousel.status,
      slides: carousel.slide_count,
      updatedAt: carousel.updated_at,
      archived: carousel.archived,
      isTemplate: carousel.is_template,
      thumbnailUrl: carousel.thumbnail_url,
      cover: (() => {
        const first = coverOf.get(carousel.id)
        return first?.success ? { slide: first.data, format: carousel.format } : null
      })(),
      format: carousel.format,
    })),
    thumbnails: nameThumbnails(thumbs.map((row) => ({ ...row, projectId, videoName: row.forVideo }))).map((row) => ({
        id: row.id,
        name: row.name,
        updatedAt: row.updatedAt.toISOString(),
        pictureUrl: pictureOf.get(row.id) ?? null,
        shape: row.shape,
        forVideo: row.forVideo,
        design: { shape: row.shape, backgroundColor: row.backgroundColor, layers: readThumbnailLayers(row.layers) },
      })),
  }
}

/**
 * Makes a project of every research, video or carousel row of this person's
 * that has none, under the same id and name. Research and video rows are still
 * made outside a project's page: Viral's New project, Duplicate and sample, and
 * Video's New project and Duplicate. A carousel project made before carousels
 * joined projects becomes a project too (Tyler, 27 Nov 2026: "Becomes a
 * project"). Run after each of those and whenever a list of projects is read,
 * so a row never stays loose (Part 5 of the task: "Video's projects become the
 * project's videos").
 */
export async function adoptLooseParts(userId: string, database: CustomShellDb = defaultDb): Promise<string[]> {
  const [research, videos, carousels] = await Promise.all([
    database
      .select({ id: viralProjects.id, name: viralProjects.name })
      .from(viralProjects)
      .leftJoin(promoProjects, eq(promoProjects.id, viralProjects.id))
      // An IG Research project is a row of the tool's own, never a project's (`ig-research.md`).
      .where(and(eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "home"), isNull(promoProjects.id))),
    database
      .select({ id: videoProjects.id, name: videoProjects.name })
      .from(videoProjects)
      .leftJoin(promoProjects, eq(promoProjects.id, videoProjects.id))
      // The No project holds what the Editors block makes with no project, and never becomes one (`editors-block.md`).
      .where(and(eq(videoProjects.userId, userId), eq(videoProjects.isNoProject, false), isNull(promoProjects.id))),
    database
      .select({ id: videoCarouselProjects.id, name: videoCarouselProjects.name })
      .from(videoCarouselProjects)
      .leftJoin(promoProjects, eq(promoProjects.id, videoCarouselProjects.id))
      .where(and(eq(videoCarouselProjects.userId, userId), eq(videoCarouselProjects.isNoProject, false), isNull(promoProjects.id))),
  ])
  const loose = new Map([...carousels, ...videos, ...research].map((row) => [row.id, row.name]))
  if (!loose.size) return []
  const at = new Date()
  await database
    .insert(promoProjects)
    .values([...loose].map(([id, name]) => ({ id, userId, name: name.slice(0, PROJECT_NAME_MAX), createdAt: at, updatedAt: at })))
    .onConflictDoNothing()
  for (const id of loose.keys()) await ensureProjectParts(id, database)
  return [...loose.keys()]
}

/** The longest name `promo_projects` holds; research and video names may be longer. */
const PROJECT_NAME_MAX = 120
