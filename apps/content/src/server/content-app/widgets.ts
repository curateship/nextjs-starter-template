import { and, count, desc, eq, gt, isNull, sql } from "drizzle-orm"

import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { videoCarousels, videoProjectVideos } from "@/server/video/schema"
import { viralProjectResults } from "@/server/viral/schema"

/**
 * The two Overview widgets Content adds to the Projects dashboard's
 * (`workspace/docs/content-app.md`, "The Projects dashboard"): what Research
 * found in the last day, one row per project, and the videos and carousels
 * still drafts, each opening its editor.
 */

/** A day, in milliseconds: Found today means the last 24 hours. */
const DAY_MS = 24 * 60 * 60 * 1000

export type FoundTodayRow = { projectId: string; projectName: string; found: number; fresh: number }
export type DraftRow = { kind: "video" | "carousel"; projectId: string; projectName: string; id: string; name: string; updatedAt: string }

/** Each project's videos Research found in the last 24 hours, most first. */
export async function readFoundToday(userId: string, database: CustomShellDb = defaultDb, at = new Date()): Promise<FoundTodayRow[]> {
  const rows = await database
    .select({
      projectId: promoProjects.id,
      projectName: promoProjects.name,
      found: count(),
      fresh: sql<number>`count(*) filter (where ${viralProjectResults.isNew})`.mapWith(Number),
    })
    .from(viralProjectResults)
    .innerJoin(promoProjects, eq(promoProjects.id, viralProjectResults.projectId))
    .where(and(eq(promoProjects.userId, userId), gt(viralProjectResults.foundAt, new Date(at.getTime() - DAY_MS))))
    .groupBy(promoProjects.id, promoProjects.name)
  return rows.sort((a, b) => b.found - a.found)
}

/** How many drafts Drafts in progress lists. */
const DRAFTS_SHOWN = 20

/**
 * The videos and carousels still drafts, last edited first, at most 20
 * (Drafts in progress; carousels since Tyler, 27 Nov 2026: "Merge Carousels
 * into projects"). Each is a project's, under the project's own id.
 */
export async function readDrafts(userId: string, database: CustomShellDb = defaultDb): Promise<DraftRow[]> {
  const [videos, carousels] = await Promise.all([
    database
      .select({
        projectId: promoProjects.id,
        projectName: promoProjects.name,
        id: videoProjectVideos.id,
        name: videoProjectVideos.name,
        updatedAt: videoProjectVideos.updatedAt,
      })
      .from(videoProjectVideos)
      .innerJoin(promoProjects, eq(promoProjects.id, videoProjectVideos.projectId))
      .where(and(eq(promoProjects.userId, userId), eq(videoProjectVideos.status, "draft"), isNull(videoProjectVideos.archivedAt)))
      .orderBy(desc(videoProjectVideos.updatedAt))
      .limit(DRAFTS_SHOWN),
    database
      .select({
        projectId: promoProjects.id,
        projectName: promoProjects.name,
        id: videoCarousels.id,
        name: videoCarousels.name,
        updatedAt: videoCarousels.updatedAt,
      })
      .from(videoCarousels)
      .innerJoin(promoProjects, eq(promoProjects.id, videoCarousels.carouselProjectId))
      .where(and(eq(promoProjects.userId, userId), eq(videoCarousels.status, "draft"), isNull(videoCarousels.archivedAt)))
      .orderBy(desc(videoCarousels.updatedAt))
      .limit(DRAFTS_SHOWN),
  ])
  return [
    ...videos.map((row) => ({ ...row, kind: "video" as const })),
    ...carousels.map((row) => ({ ...row, kind: "carousel" as const })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, DRAFTS_SHOWN)
    .map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }))
}
