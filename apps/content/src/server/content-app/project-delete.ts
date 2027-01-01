import { and, count, eq, inArray } from "drizzle-orm"

import type { ProjectDeleteImpact } from "@/lib/content-app/project-delete-words"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { projectDeleteRefusal } from "@/server/social/projects"
import { promoProjects } from "@/server/social/schema"
import { videoCarousels, videoProjectVideos, videoThumbnails } from "@/server/video/schema"
import { viralProjectResults, viralVaultItems } from "@/server/viral/schema"

/**
 * What goes with these projects, counted for the question before they are
 * deleted, and why any of them can't be (`deleteProject`). Another person's
 * project counts for nothing.
 */
export async function projectDeleteImpact(userId: string, ids: string[], db: CustomShellDb = defaultDb): Promise<ProjectDeleteImpact> {
  const projects = await db
    .select({ id: promoProjects.id, name: promoProjects.name })
    .from(promoProjects)
    .where(and(eq(promoProjects.userId, userId), inArray(promoProjects.id, [...new Set(ids)])))
  const refusals: string[] = []
  const going: string[] = []
  for (const project of projects) {
    const refusal = await projectDeleteRefusal(project, db)
    if (refusal) refusals.push(refusal)
    else going.push(project.id)
  }
  if (!going.length) return { projects: 0, refusals, videos: 0, carousels: 0, thumbnails: 0, ideas: 0, research: 0 }
  const [[videos], [carousels], [thumbnails], [ideas], [research]] = await Promise.all([
    db.select({ n: count() }).from(videoProjectVideos).where(inArray(videoProjectVideos.projectId, going)),
    db.select({ n: count() }).from(videoCarousels).where(inArray(videoCarousels.carouselProjectId, going)),
    db.select({ n: count() }).from(videoThumbnails).where(inArray(videoThumbnails.projectId, going)),
    db.select({ n: count() }).from(viralVaultItems).where(inArray(viralVaultItems.projectId, going)),
    db.select({ n: count() }).from(viralProjectResults).where(inArray(viralProjectResults.projectId, going)),
  ])
  return {
    projects: going.length,
    refusals,
    videos: videos.n,
    carousels: carousels.n,
    thumbnails: thumbnails.n,
    ideas: ideas.n,
    research: research.n,
  }
}
