import { and, eq } from "drizzle-orm"

import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { getOwnedVideo } from "@/server/video/project-videos"
import { videoEditorViews } from "@/server/video/schema"

/**
 * Where a person left a video's timeline, kept on the server as well as in
 * the browser, so another computer opens the video the same way
 * (`workspace/docs/remembered-view.md`). The view is checked by the caller
 * with the browser's own schema; here it is stored as given.
 */
export async function readEditorViewRow(
  userId: string,
  videoId: string,
  person: string,
  database: CustomShellDb = db
): Promise<unknown> {
  await getOwnedVideo(userId, videoId, database)
  const [row] = await database
    .select({ view: videoEditorViews.view })
    .from(videoEditorViews)
    .where(and(eq(videoEditorViews.person, person), eq(videoEditorViews.videoId, videoId)))
    .limit(1)
  return row?.view ?? null
}

export async function saveEditorViewRow(
  userId: string,
  videoId: string,
  person: string,
  view: unknown,
  database: CustomShellDb = db
) {
  await getOwnedVideo(userId, videoId, database)
  const at = now()
  await database
    .insert(videoEditorViews)
    .values({ person, videoId, view, updatedAt: at })
    .onConflictDoUpdate({ target: [videoEditorViews.person, videoEditorViews.videoId], set: { view, updatedAt: at } })
}
