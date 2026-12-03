import { and, eq } from "drizzle-orm"

import { NO_PROJECT_NAME } from "@/lib/content-app/channel-tracker/project-sums"
import { uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { videoCarouselProjects, videoProjects } from "@/server/video/schema"

/**
 * The person's one No project (`workspace/docs/editors-block.md`; Tyler,
 * 3 Dec 2026: "We're just adding an extra wrinkle to it so that users can
 * generate video or carousel thats off projects"). It is a video project and
 * a carousel project under one id, flagged `is_no_project`, with no
 * `promo_projects` row, so the video, carousel and thumbnail editors open on
 * it as on any project, and no list of projects shows it.
 */

/** The id of the person's No project, if it was ever made. */
export async function findNoProjectId(userId: string, database: CustomShellDb = defaultDb): Promise<string | null> {
  const [row] = await database
    .select({ id: videoProjects.id })
    .from(videoProjects)
    .where(and(eq(videoProjects.userId, userId), eq(videoProjects.isNoProject, true)))
    .limit(1)
  return row?.id ?? null
}

/**
 * The id of the person's No project, made the first time something is made
 * with no project. Two tabs making it at once both land on the same one: the
 * second insert meets the one-per-person index and does nothing.
 */
export async function noProjectId(userId: string, database: CustomShellDb = defaultDb): Promise<string> {
  const found = await findNoProjectId(userId, database)
  if (found) return ensureCarouselHalf(userId, found, database)
  const at = new Date()
  await database
    .insert(videoProjects)
    .values({ id: uuid(), userId, name: NO_PROJECT_NAME, isNoProject: true, createdAt: at, updatedAt: at })
    .onConflictDoNothing()
  const made = await findNoProjectId(userId, database)
  if (!made) throw new Error("No project could not be made. Try again.")
  return ensureCarouselHalf(userId, made, database)
}

async function ensureCarouselHalf(userId: string, id: string, database: CustomShellDb) {
  const at = new Date()
  await database
    .insert(videoCarouselProjects)
    .values({ id, userId, name: NO_PROJECT_NAME, isNoProject: true, createdAt: at, updatedAt: at })
    .onConflictDoNothing()
  return id
}
