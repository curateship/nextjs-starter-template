import { and, desc, eq, isNull } from "drizzle-orm"

import { NO_PROJECT_NAME } from "@/lib/content-app/channel-tracker/project-sums"
import { NO_PROJECT, STACK_PICTURES, type EditorItemRow, type EditorKey, type EditorList, type EditorProjectRow } from "@/lib/content-app/editors"
import { THUMBNAIL_SHAPE_WORDS, nameThumbnails } from "@/lib/content-app/draft-thumbnails"
import { videoLength } from "@/lib/video/timeline-utils"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"
import { readVideoPictures, thumbnailPicture } from "@/server/content-app/draft-pictures"
import { findNoProjectId } from "@/server/content-app/editors/no-project"
import { listProjectCarousels } from "@/server/video/carousels"
import { listProjectVideos } from "@/server/video/project-videos"
import { videoProjects, videoProjectVideos, videoThumbnails } from "@/server/video/schema"

/**
 * What the Editors block's lists show (`workspace/docs/editors-block.md`): a
 * table of projects for each editor, and one project's videos, carousels or
 * thumbnails. Every read is the signed-in admin's own.
 */

/** One project's list for an editor: the id its editors open under, and its items. */
export async function readEditorList(userId: string, editor: EditorKey, project: string, database: CustomShellDb = defaultDb): Promise<EditorList> {
  if (project === NO_PROJECT) {
    const projectId = await findNoProjectId(userId, database)
    return { projectId, name: NO_PROJECT_NAME, items: projectId ? await readEditorItems(userId, editor, projectId, database) : [] }
  }
  const [row] = await database
    .select({ id: videoProjects.id, name: promoProjects.name })
    .from(videoProjects)
    .innerJoin(promoProjects, eq(promoProjects.id, videoProjects.id))
    .where(and(eq(videoProjects.id, project), eq(videoProjects.userId, userId)))
    .limit(1)
  if (!row) throw new Error("That project isn't there any more.")
  return { projectId: row.id, name: row.name, items: await readEditorItems(userId, editor, row.id, database) }
}

/** One project's videos, carousels or thumbnails, by its real id, last changed first, the archived left out. */
async function readEditorItems(userId: string, editor: EditorKey, projectId: string, database: CustomShellDb): Promise<EditorItemRow[]> {
  if (editor === "video") {
    const { videos } = await listProjectVideos({ userId, projectId, sort: "edited", database })
    // The picture its card on Content shows: its own thumbnail, else its main thumbnail or first clip's frame.
    const pictures = await readVideoPictures(userId, videos.map((video) => ({ id: video.id, frameUrl: video.thumbnail_url })), database)
    return videos.map((video) => ({
      id: video.id,
      name: video.name,
      picture: pictures.get(video.id) ?? { url: video.thumbnail_url },
      // "Empty" with no clips, as its card on Content says (Polish/15 Part 4).
      line: `${videoLength(video.duration_ms)} · ${video.aspect}`,
      editedAt: video.updated_at,
    }))
  }
  if (editor === "carousel") {
    const { carousels } = await listProjectCarousels({ userId, projectId, sort: "edited", database })
    return carousels.map((carousel) => ({
      id: carousel.id,
      name: carousel.name,
      // Its first picture, else its first slide drawn small, as its card and right panel draw it.
      picture: carousel.thumbnail_url
        ? { url: carousel.thumbnail_url }
        : { url: null, cover: carousel.first_slide ? { slide: carousel.first_slide, format: carousel.format, count: carousel.slide_count } : undefined },
      line: `${carousel.slide_count} ${carousel.slide_count === 1 ? "slide" : "slides"} · ${carousel.format}`,
      editedAt: carousel.updated_at,
    }))
  }
  return readProjectThumbnails(userId, projectId, database)
}

/** A project's thumbnails as list rows: a name told apart from the others (`nameThumbnails`), and the video it is for. */
async function readProjectThumbnails(userId: string, projectId: string, database: CustomShellDb): Promise<EditorItemRow[]> {
  const rows = await database
    .select({
      id: videoThumbnails.id,
      shape: videoThumbnails.shape,
      title: videoThumbnails.title,
        name: videoThumbnails.name,
      backgroundColor: videoThumbnails.backgroundColor,
      layers: videoThumbnails.layers,
      createdAt: videoThumbnails.createdAt,
      updatedAt: videoThumbnails.updatedAt,
      videoName: videoProjectVideos.name,
      storagePath: customShellMedia.storagePath,
    })
    .from(videoThumbnails)
    .leftJoin(videoProjectVideos, eq(videoProjectVideos.id, videoThumbnails.videoId))
    .leftJoin(customShellMedia, eq(customShellMedia.id, videoThumbnails.mediaId))
    // A thumbnail for a video in the Bin waits there with it.
    .where(and(eq(videoThumbnails.projectId, projectId), eq(videoThumbnails.userId, userId), isNull(videoProjectVideos.deletedAt)))
    .orderBy(desc(videoThumbnails.updatedAt))
  return Promise.all(
    nameThumbnails(rows.map((row) => ({ ...row, projectId }))).map(async (row) => ({
      id: row.id,
      name: row.name,
      picture: await thumbnailPicture(row),
      line: row.videoName ? `${THUMBNAIL_SHAPE_WORDS[row.shape]} · For ${row.videoName}` : THUMBNAIL_SHAPE_WORDS[row.shape],
      editedAt: row.updatedAt.toISOString(),
    }))
  )
}

/**
 * An editor's Projects table: every project of the person's that holds at
 * least one of what this editor makes, then No project when it holds any.
 * A project whose video or carousel half was never made holds none.
 */
export async function readEditorProjects(userId: string, editor: EditorKey, database: CustomShellDb = defaultDb): Promise<EditorProjectRow[]> {
  const [projects, noProject] = await Promise.all([
    database
      .select({ id: promoProjects.id, name: promoProjects.name })
      .from(promoProjects)
      .innerJoin(videoProjects, eq(videoProjects.id, promoProjects.id))
      .where(eq(promoProjects.userId, userId)),
    findNoProjectId(userId, database),
  ])
  const all = [...projects.map((project) => ({ ...project, key: project.id })), ...(noProject ? [{ id: noProject, name: NO_PROJECT_NAME, key: NO_PROJECT }] : [])]
  const items = await Promise.all(all.map((project) => readEditorItems(userId, editor, project.id, database)))
  return all.flatMap((project, index) => {
    const own = items[index]
    if (!own.length) return []
    return [
      {
        id: project.key,
        projectId: project.id,
        name: project.name,
        count: own.length,
        editedAt: own.reduce((last, item) => (item.editedAt > last ? item.editedAt : last), own[0].editedAt),
        pictures: own.slice(0, STACK_PICTURES).map((item) => ({ id: item.id, ...item.picture })),
      },
    ]
  })
}
