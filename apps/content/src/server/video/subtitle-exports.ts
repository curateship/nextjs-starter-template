import { and, desc, eq } from "drizzle-orm"

import { scenesOfTimeline, type ExportScene } from "@/lib/video/export-scenes"
import { timelineStretch } from "@/lib/video/export-stretch"
import { withIntroOutro } from "@/lib/video/intro-outro"
import { WHOLE_TIMELINE, type ExportWindow } from "@/lib/video/subtitles"
import type { TimelineMarker } from "@/lib/video/timeline-markers"
import { requireCanonicalTimeline, type ProjectTimeline } from "@/lib/video/timeline-schema"
import { db, type CustomShellDb } from "@/server/db"
import { introOutroParts } from "@/server/video/intro-outro"
import { getOwnedVideo } from "@/server/video/project-videos"
import { videoRenderJobs } from "@/server/video/schema"

/**
 * Which part of a video an export drew (`workspace/docs/subtitles.md`, Part
 * 9), so its subtitle file fits the file. Worked out from
 * what every export already keeps, with no new column: its part, whether it
 * was drawn with an intro (the "Intro" record the render keeps at 0:00), and the
 * intro's length today, read the way the render reads it.
 */
export type SubtitleExport = {
  /** The video's name and language, for the file's name. */
  name: string
  language: string | null
  /** The description's words as typed (youtube-description.md), for an export's Copy description. */
  description: string
  /** The export the times fit, or null before any finished export: then the timeline as it is. */
  exportId: string | null
  window: ExportWindow
  /** The picture's cuts moved since that export, so the times may no longer fit the file. */
  clipsMoved: boolean
}

type Job = {
  id: string
  rangeStartMs: number | null
  rangeEndMs: number | null
  withIntroOutro: boolean
  markers: TimelineMarker[] | null
  scenes: ExportScene[] | null
  durationMs: number | null
}

export async function subtitleExportFor(
  userId: string,
  videoId: string,
  exportId: string | null,
  database: CustomShellDb = db
): Promise<SubtitleExport> {
  const video = await getOwnedVideo(userId, videoId, database)
  const timeline = requireCanonicalTimeline(video.timeline)
  const base = { name: video.name, language: video.language ?? null, description: video.description ?? "" }
  const [job] = await database
    .select({
      id: videoRenderJobs.id,
      rangeStartMs: videoRenderJobs.rangeStartMs,
      rangeEndMs: videoRenderJobs.rangeEndMs,
      withIntroOutro: videoRenderJobs.withIntroOutro,
      markers: videoRenderJobs.markers,
      scenes: videoRenderJobs.scenes,
      durationMs: videoRenderJobs.durationMs,
    })
    .from(videoRenderJobs)
    .where(
      and(
        eq(videoRenderJobs.userId, userId),
        eq(videoRenderJobs.videoId, videoId),
        eq(videoRenderJobs.status, "ready"),
        ...(exportId ? [eq(videoRenderJobs.id, exportId)] : [])
      )
    )
    .orderBy(desc(videoRenderJobs.createdAt))
    .limit(1)
  if (!job) return { ...base, exportId: null, window: WHOLE_TIMELINE, clipsMoved: false }

  const parts = await partsDrawn(job, userId, video, database)
  const window: ExportWindow =
    job.rangeStartMs !== null && job.rangeEndMs !== null
      ? { startMs: job.rangeStartMs, endMs: job.rangeEndMs, introMs: 0 }
      : { startMs: 0, endMs: null, introMs: parts.intro?.durationMs ?? 0 }
  return {
    ...base,
    exportId: job.id,
    window,
    clipsMoved: clipsMovedSince(job, timeline, window, parts),
  }
}

type Parts = Awaited<ReturnType<typeof introOutroParts>>

/**
 * The intro and outro an export was drawn with, as they are today: none for
 * a part or an export with them switched off, and no intro when its row
 * keeps no "Intro" record at 0:00.
 */
async function partsDrawn(
  job: Job,
  userId: string,
  video: Awaited<ReturnType<typeof getOwnedVideo>>,
  database: CustomShellDb
): Promise<Parts> {
  if (job.rangeStartMs !== null || !job.withIntroOutro) return { intro: null, outro: null }
  const today = await introOutroParts(userId, video.projectId, database, video)
  const hadIntro = job.markers?.some((marker) => marker.id === "intro" && marker.atMs === 0) ?? false
  return { intro: hadIntro ? today.intro : null, outro: today.outro }
}

/** Whether the picture's cuts today, drawn the way that export drew them, differ from the export's. Unknown on an export too old to keep them, so no. */
function clipsMovedSince(
  job: Job,
  timeline: ProjectTimeline,
  window: ExportWindow,
  parts: Parts
) {
  if (!job.scenes || !job.durationMs) return false
  const drawn =
    window.endMs !== null ? timelineStretch(timeline, window.startMs, window.endMs) : withIntroOutro(timeline, parts)
  const cuts = (scenes: ExportScene[]) => scenes.map((scene) => `${scene.startMs}-${scene.endMs}`).join(",")
  return cuts(scenesOfTimeline(drawn, job.durationMs)) !== cuts(job.scenes)
}
