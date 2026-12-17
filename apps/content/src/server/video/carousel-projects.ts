import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import { carouselLookSchema, readCarouselLook, CAROUSEL_FOOTER_MAX, type CarouselLook } from "@/lib/video/carousel-look"
import {
  CAROUSEL_PROJECT_NOT_FOUND_MESSAGE,
} from "@/lib/video/carousel-projects"
import { type CarouselFormat } from "@/lib/video/carousel-schema"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { carouselThumbnail, requireOwnedCarouselProject } from "@/server/video/carousels"
import { videoCarouselProjects, videoCarousels, type VideoCarouselProjectRow } from "@/server/video/schema"

/**
 * A project's carousel side: the carousel project under the project's own id
 * (`src/server/content-app/projects.ts`), which holds its carousels and keeps
 * what they share, the picture shelf, the look a new carousel starts with and
 * the caption footer (`workspace/docs/carousel-project-carousels.md`). It is
 * made, named and deleted with the project; the carousels in one are in
 * `carousels.ts`. Since 27 Nov 2026 there is no list of carousel projects of
 * its own (Tyler: "Merge Carousels into projects").
 */

/** A project's carousel side, as the carousel editor opens it. */
export type CarouselProjectItem = {
  id: string
  name: string
  /** Its carousels that are not archived. */
  carousel_count: number
  /** Their slides added together. */
  slide_count: number
  /** The shapes those carousels are in, most used first. */
  formats: CarouselFormat[]
  /** The first picture of its last edited carousel. */
  thumbnail_url: string | null
  look: CarouselLook
  caption_footer: string
  folder_id: string | null
  pinned: boolean
  archived: boolean
  /** The person's No project, which the Editors block makes with no project (editors-block.md). */
  no_project: boolean
  created_at: string
  updated_at: string
}


type Totals = { carousels: number; slides: number; formats: CarouselFormat[]; thumbnail: string | null }
const NO_CAROUSELS: Totals = { carousels: 0, slides: 0, formats: [], thumbnail: null }

/** The counts, shapes and picture of a page of projects, in two queries. */
async function totalsFor(rows: VideoCarouselProjectRow[], database: CustomShellDb) {
  const totals = new Map<string, Totals>()
  if (!rows.length) return totals
  const ids = rows.map((row) => row.id)
  const live = and(inArray(videoCarousels.carouselProjectId, ids), isNull(videoCarousels.archivedAt), isNull(videoCarousels.deletedAt))
  const [grouped, latest] = await Promise.all([
    database
      .select({
        projectId: videoCarousels.carouselProjectId,
        format: videoCarousels.format,
        count: sql<number>`count(*)::int`,
        slides: sql<number>`coalesce(sum(jsonb_array_length(${videoCarousels.slides})), 0)::int`,
      })
      .from(videoCarousels)
      .where(live)
      .groupBy(videoCarousels.carouselProjectId, videoCarousels.format)
      .orderBy(desc(sql`3`)),
    database
      .selectDistinctOn([videoCarousels.carouselProjectId], {
        projectId: videoCarousels.carouselProjectId,
        slides: videoCarousels.slides,
      })
      .from(videoCarousels)
      .where(live)
      .orderBy(videoCarousels.carouselProjectId, desc(videoCarousels.updatedAt)),
  ])
  for (const row of grouped) {
    const total = totals.get(row.projectId) ?? { ...NO_CAROUSELS, formats: [] }
    total.carousels += row.count
    total.slides += row.slides
    total.formats.push(row.format as CarouselFormat)
    totals.set(row.projectId, total)
  }
  for (const row of latest) {
    const total = totals.get(row.projectId)
    if (total) total.thumbnail = carouselThumbnail(row.slides)
  }
  return totals
}

function serialize(row: VideoCarouselProjectRow, totals: Totals): CarouselProjectItem {
  return {
    id: row.id,
    name: row.name,
    carousel_count: totals.carousels,
    slide_count: totals.slides,
    formats: totals.formats,
    thumbnail_url: totals.thumbnail,
    look: readCarouselLook(row.look),
    caption_footer: row.captionFooter,
    folder_id: row.folderId,
    pinned: row.pinnedAt !== null,
    archived: row.archivedAt !== null,
    no_project: row.isNoProject,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  }
}

async function serializeOne(row: VideoCarouselProjectRow, database: CustomShellDb) {
  const totals = await totalsFor([row], database)
  return serialize(row, totals.get(row.id) ?? NO_CAROUSELS)
}

export async function getOwnedCarouselProjectItem(
  userId: string,
  projectId: string,
  database: CustomShellDb = db
) {
  return serializeOne(await requireOwnedCarouselProject(userId, projectId, database), database)
}

/**
 * The look a new carousel in the project starts with and its caption footer,
 * set from the project's ⋮, Carousels tab, saved together. Neither changes a
 * carousel already made. The name is the project's own.
 */
export async function saveCarouselProjectSettings(
  userId: string,
  projectId: string,
  settings: { look: CarouselLook; captionFooter: string },
  database: CustomShellDb = db
): Promise<CarouselProjectItem> {
  const [row] = await database
    .update(videoCarouselProjects)
    .set({
      look: carouselLookSchema.parse(settings.look),
      captionFooter: settings.captionFooter.trim().slice(0, CAROUSEL_FOOTER_MAX),
      updatedAt: now(),
    })
    .where(and(eq(videoCarouselProjects.id, projectId), eq(videoCarouselProjects.userId, userId)))
    .returning()
  if (!row) throw new Error(CAROUSEL_PROJECT_NOT_FOUND_MESSAGE)
  return serializeOne(row, database)
}

/**
 * Deletes a project's carousel side with every carousel in it, when the
 * project is deleted. Their kept exports stay, as they do when one carousel
 * is deleted, and the pictures stay in the media library.
 */
export async function deleteOwnedCarouselProjects(
  userId: string,
  projectIds: string[],
  database: CustomShellDb = db
): Promise<{ deleted_ids: string[] }> {
  const ids = [...new Set(projectIds)]
  if (!ids.length) return { deleted_ids: [] }
  const rows = await database
    .delete(videoCarouselProjects)
    .where(and(eq(videoCarouselProjects.userId, userId), inArray(videoCarouselProjects.id, ids)))
    .returning({ id: videoCarouselProjects.id })
  return { deleted_ids: rows.map((row) => row.id) }
}
