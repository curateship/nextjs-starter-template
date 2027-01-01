import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, or, sql } from "drizzle-orm"

import { nameThumbnails } from "@/lib/content-app/draft-thumbnails"
import type { DraftPicture } from "@/lib/content-app/editors"
import { requireCarouselFormat } from "@/lib/video/carousel-schema"
import { flowNodeName } from "@/lib/video/flow/node-kinds"
import type { VideoStatus } from "@/lib/video/project-videos"

import type { AnyPgColumn } from "drizzle-orm/pg-core"

import { carouselPicture, readVideoPictures, thumbnailPicture } from "@/server/content-app/draft-pictures"
import { carouselStatuses, videoStatuses } from "@/server/content-app/draft-status"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { customShellMedia } from "@/server/schema"
import { promoProjects } from "@/server/social/schema"
import { flowRunSpendProject } from "@/server/video/flow/runs"
import { thumbnailsForVideos } from "@/server/video/project-videos"
import {
  videoCarouselProjects,
  videoCarousels,
  videoFlowRuns,
  videoFlowRunSteps,
  videoProjects,
  videoProjectVideos,
  videoThumbnails,
} from "@/server/video/schema"
import { viralProjectResults, viralProjects } from "@/server/viral/schema"

/**
 * The Overview widgets Content adds to the Projects dashboard's
 * (`workspace/docs/content-app.md`, "The Projects dashboard"): what IG
 * Research found in the last day, one row per research project, the videos and carousels still
 * drafts, each opening its editor, and the Flow runs waiting on you.
 */

/** A day, in milliseconds: Found today means the last 24 hours. */
const DAY_MS = 24 * 60 * 60 * 1000

export type FoundTodayRow = { projectId: string; projectName: string; found: number; fresh: number }
export type DraftRow = {
  kind: "video" | "carousel" | "thumbnail"
  projectId: string
  projectName: string
  /** In the person's No project, which has no picture and shows no tile. */
  noProject: boolean
  id: string
  name: string
  updatedAt: string
  /** Draft or Exported or Posted, as its card says it. */
  status: VideoStatus
  /** Its picture, as its card on the project's Content draws it. */
  picture: DraftPicture
}

/** Each IG Research project's finds of the last 24 hours, most first, each opening the research project (`ig-research.md`). */
export async function readFoundToday(userId: string, database: CustomShellDb = defaultDb, at = new Date()): Promise<FoundTodayRow[]> {
  const rows = await database
    .select({
      projectId: viralProjects.id,
      projectName: viralProjects.name,
      found: count(),
      fresh: sql<number>`count(*) filter (where ${viralProjectResults.isNew})`.mapWith(Number),
    })
    .from(viralProjectResults)
    .innerJoin(viralProjects, eq(viralProjects.id, viralProjectResults.projectId))
    .where(and(eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "research"), gt(viralProjectResults.foundAt, new Date(at.getTime() - DAY_MS))))
    .groupBy(viralProjects.id, viralProjects.name)
  return rows.sort((a, b) => b.found - a.found)
}

/** How many drafts Drafts in progress lists. */
const DRAFTS_SHOWN = 20

/**
 * The videos, carousels and thumbnails still drafts, last edited first, at
 * most 20 (Drafts in progress; carousels since Tyler, 27 Nov 2026: "Merge
 * Carousels into projects", thumbnails since 3 Dec 2026, `editors-block.md`).
 * Each is a project's, under the project's own id, or the person's No
 * project's, named "No project". A draft is every one not archived in its
 * editor, whatever its status (content-status.md), as on a project's
 * Content; reading only a Draft status left out a flow's finished video
 * (polish batch 17). A
 * thumbnail has no Archive, so every one is listed.
 */
export async function readDrafts(userId: string, database: CustomShellDb = defaultDb): Promise<DraftRow[]> {
  // A project's own, or the No project, which has no `promo_projects` row and is named by its own row.
  const inProject = (isNoProject: AnyPgColumn) => or(isNotNull(promoProjects.id), eq(isNoProject, true))
  const [videos, carousels, thumbnails] = await Promise.all([
    database
      .select({
        projectId: videoProjects.id,
        projectName: sql<string>`coalesce(${promoProjects.name}, ${videoProjects.name})`,
        noProject: sql<boolean>`${promoProjects.id} is null`,
        id: videoProjectVideos.id,
        name: videoProjectVideos.name,
        updatedAt: videoProjectVideos.updatedAt,
      })
      .from(videoProjectVideos)
      .innerJoin(videoProjects, eq(videoProjects.id, videoProjectVideos.projectId))
      .leftJoin(promoProjects, eq(promoProjects.id, videoProjects.id))
      .where(and(eq(videoProjects.userId, userId), isNull(videoProjectVideos.archivedAt), isNull(videoProjectVideos.markedArchivedAt), isNull(videoProjectVideos.deletedAt), inProject(videoProjects.isNoProject)))
      .orderBy(desc(videoProjectVideos.updatedAt))
      .limit(DRAFTS_SHOWN),
    database
      .select({
        projectId: videoCarouselProjects.id,
        projectName: sql<string>`coalesce(${promoProjects.name}, ${videoCarouselProjects.name})`,
        noProject: sql<boolean>`${promoProjects.id} is null`,
        id: videoCarousels.id,
        name: videoCarousels.name,
        updatedAt: videoCarousels.updatedAt,
        slides: videoCarousels.slides,
        format: videoCarousels.format,
      })
      .from(videoCarousels)
      .innerJoin(videoCarouselProjects, eq(videoCarouselProjects.id, videoCarousels.carouselProjectId))
      .leftJoin(promoProjects, eq(promoProjects.id, videoCarouselProjects.id))
      .where(and(eq(videoCarouselProjects.userId, userId), isNull(videoCarousels.archivedAt), isNull(videoCarousels.deletedAt), inProject(videoCarouselProjects.isNoProject)))
      .orderBy(desc(videoCarousels.updatedAt))
      .limit(DRAFTS_SHOWN),
    database
      .select({
        projectId: videoProjects.id,
        projectName: sql<string>`coalesce(${promoProjects.name}, ${videoProjects.name})`,
        noProject: sql<boolean>`${promoProjects.id} is null`,
        id: videoThumbnails.id,
        title: videoThumbnails.title,
        name: videoThumbnails.name,
        shape: videoThumbnails.shape,
        videoName: videoProjectVideos.name,
        createdAt: videoThumbnails.createdAt,
        updatedAt: videoThumbnails.updatedAt,
      })
      .from(videoThumbnails)
      .innerJoin(videoProjects, eq(videoProjects.id, videoThumbnails.projectId))
      .leftJoin(promoProjects, eq(promoProjects.id, videoProjects.id))
      .leftJoin(videoProjectVideos, eq(videoProjectVideos.id, videoThumbnails.videoId))
      // A thumbnail for a video in the Bin waits there with it.
      .where(and(eq(videoThumbnails.userId, userId), inProject(videoProjects.isNoProject), isNull(videoProjectVideos.deletedAt))),
  ])
  // Every thumbnail is read, lightly, so each is named as its project's own list names it ("Wide thumbnail 2");
  // the designs are read below for the few shown.
  const latest = [
    ...videos.map((row) => ({ ...row, kind: "video" as const })),
    ...carousels.map((row) => ({ ...row, kind: "carousel" as const })),
    ...nameThumbnails(thumbnails).map((row) => ({ ...row, kind: "thumbnail" as const })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, DRAFTS_SHOWN)
  const shownThumbnailIds = latest.flatMap((row) => (row.kind === "thumbnail" ? [row.id] : []))
  const designs = new Map(
    (shownThumbnailIds.length
      ? await database
          .select({
            id: videoThumbnails.id,
            shape: videoThumbnails.shape,
            backgroundColor: videoThumbnails.backgroundColor,
            layers: videoThumbnails.layers,
            storagePath: customShellMedia.storagePath,
          })
          .from(videoThumbnails)
          .leftJoin(customShellMedia, eq(customShellMedia.id, videoThumbnails.mediaId))
          .where(inArray(videoThumbnails.id, shownThumbnailIds))
      : []
    ).map((row) => [row.id, row])
  )
  const shownVideos = latest.flatMap((row) => (row.kind === "video" ? [row] : []))
  const frames = await thumbnailsForVideos(shownVideos, database)
  const videoPictures = await readVideoPictures(
    userId,
    shownVideos.map((row) => ({ id: row.id, frameUrl: frames.get(row.id)?.url ?? null })),
    database
  )
  const [ofVideos, ofCarousels] = await Promise.all([
    videoStatuses(shownVideos.map(({ id }) => id), database),
    carouselStatuses(latest.flatMap((row) => (row.kind === "carousel" ? [row.id] : [])), database),
  ])
  return Promise.all(
    latest.map(async (row) => ({
      kind: row.kind,
      projectId: row.projectId,
      projectName: row.projectName,
      noProject: row.noProject,
      id: row.id,
      name: row.name,
      updatedAt: row.updatedAt.toISOString(),
      // A thumbnail is always a draft.
      status: (row.kind === "video" ? ofVideos.get(row.id) : row.kind === "carousel" ? ofCarousels.get(row.id) : undefined) ?? "draft",
      picture:
        row.kind === "video"
          ? (videoPictures.get(row.id) ?? { url: null })
          : row.kind === "carousel"
            ? carouselPicture(row.slides, requireCarouselFormat(row.format))
            : await thumbnailDesignPicture(designs.get(row.id)),
    }))
  )
}

/** A shown thumbnail's picture; one deleted between the two reads has none. */
function thumbnailDesignPicture(design: Parameters<typeof thumbnailPicture>[0] | undefined): Promise<DraftPicture> {
  return design ? thumbnailPicture(design) : Promise.resolve({ url: null })
}

/** Why a run waits on you, as Runs waiting on you says it. */
export type RunWaitReason = "ok" | "input" | "save" | "failed"

export type RunWaitingRow = {
  runId: string
  name: string
  /** The project it is saved into, else the one it was started from; none for a run started on the Flow row. */
  projectId: string | null
  projectName: string | null
  reason: RunWaitReason
  /** The step that waits or failed; none when every step is made and only Save is left. */
  stepTitle: string | null
  updatedAt: string
}

/** How many runs Runs waiting on you lists. */
const RUNS_SHOWN = 20

/**
 * The Flow runs waiting on you, last changed first, at most 20 (Tyler, 28 Nov
 * 2026: "Runs waiting on you", "Yes, on top"): a step made and waiting for its
 * OK or its price's OK, a step waiting for its boxes and its button, every
 * step made with only Save left, or a step that failed. A run is never a draft
 * (flow.md: "Flow should not create draft until it is saved"), so it is listed
 * here and not in Drafts in progress.
 */
export async function readRunsWaiting(userId: string, database: CustomShellDb = defaultDb): Promise<RunWaitingRow[]> {
  const runs = await database
    .select()
    .from(videoFlowRuns)
    .where(and(eq(videoFlowRuns.userId, userId), inArray(videoFlowRuns.status, ["waiting", "failed"])))
    .orderBy(desc(videoFlowRuns.updatedAt))
    .limit(RUNS_SHOWN)
  if (!runs.length) return []
  const runIds = runs.map((run) => run.id)
  const projectIds = [...new Set(runs.map(flowRunSpendProject).filter((id): id is string => id !== null))]
  const [steps, projects] = await Promise.all([
    database
      .select({ runId: videoFlowRunSteps.runId, nodeId: videoFlowRunSteps.nodeId, status: videoFlowRunSteps.status })
      .from(videoFlowRunSteps)
      .where(and(inArray(videoFlowRunSteps.runId, runIds), inArray(videoFlowRunSteps.status, ["needs_ok", "needs_input", "failed"])))
      .orderBy(asc(videoFlowRunSteps.position)),
    projectIds.length
      ? database.select({ id: videoProjects.id, name: videoProjects.name }).from(videoProjects).where(inArray(videoProjects.id, projectIds))
      : Promise.resolve([]),
  ])
  const names = new Map(projects.map((project) => [project.id, project.name]))
  return runs.map((run) => {
    const own = steps.filter((step) => step.runId === run.id)
    // A failed step first, then one made and waiting for its OK, then one waiting for its boxes.
    const step = own.find((one) => one.status === "failed") ?? own.find((one) => one.status === "needs_ok") ?? own[0] ?? null
    const node = step ? run.graph.nodes.find((one) => one.id === step.nodeId) : undefined
    const projectId = flowRunSpendProject(run)
    const reason: RunWaitReason =
      run.status === "failed" || step?.status === "failed" ? "failed" : step?.status === "needs_ok" ? "ok" : step ? "input" : "save"
    return {
      runId: run.id,
      name: run.flowName,
      projectId,
      projectName: projectId ? (names.get(projectId) ?? null) : null,
      reason,
      stepTitle: node ? flowNodeName(node) : null,
      updatedAt: run.updatedAt.toISOString(),
    }
  })
}
