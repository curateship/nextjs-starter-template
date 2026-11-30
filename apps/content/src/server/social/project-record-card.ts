import { eq } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"

/**
 * The name and picture of one Promo project, for the Video or Promo card in a
 * Project task's notes (Project's note blocks task, part 10; Tyler, 5 Nov 2026:
 * "Task's record, with name + picture"). The whole flow is in
 * `workspace/docs/project-guests.md`, "The card in Project's notes".
 *
 * The request's stamp is checked once for both kinds of project, by
 * `readCardRequest` in `src/server/video/project-record-card.ts`, before
 * `src/server/content-app/project-handoff.ts` asks here. This reads one
 * project's name and its picture, signs nobody in and changes nothing.
 */

/** One Promo project's name and picture, or null when it's gone. */
export async function recordCard(projectId: string, database: CustomShellDb = db) {
  const [project] = await database
    .select({ name: promoProjects.name, imageUrl: promoProjects.imageUrl })
    .from(promoProjects)
    .where(eq(promoProjects.id, projectId))
    .limit(1)
  if (!project) return null
  return { name: project.name, pictureUrl: project.imageUrl.startsWith("https://") ? project.imageUrl : null }
}
