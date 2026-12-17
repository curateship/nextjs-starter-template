/**
 * Renames a walking video to its YouTube title. Copy it into the scratchpad,
 * fill in VIDEO_ID, USER_ID, OLD_NAME and TITLE, and run it from apps/content:
 *
 *   npx vitest run --dir $SCRATCH $SCRATCH/rename.test.ts
 *
 * It saves to the live database (.env.local.live): Tyler's real draft.
 * The name is not part of the timeline, so the version stays where it is.
 */
import { readFileSync } from "node:fs"
import { it } from "vitest"

const APP = "/Users/tyler/Library/Application Support/com.systemeverything.personalide/worktrees/workspace-29/apps/content"
const VIDEO_ID = "<video id>"
const USER_ID = "<user id>"
// The name you read just now. The rename stops if Tyler has renamed it since.
const OLD_NAME = "<old name>"
const TITLE = "<the picked title>"

it("renames the video", async () => {
  if ([...TITLE].length >= 80 || /[–—]| - /.test(TITLE)) throw new Error("title is 80 characters or more, or has a dash")
  const env = readFileSync(`${APP}/.env.local.live`, "utf8")
  const url = env.match(/^CUSTOM_SHELL_DATABASE_URL="?([^"\n]+)"?/m)?.[1]
  if (!url || !url.includes(":54390/content")) throw new Error("not the Content database")
  process.env.CUSTOM_SHELL_DATABASE_URL = url
  const { db } = await import("@/server/db")
  const { eq } = await import("drizzle-orm")
  const { videoProjectVideos } = await import("@/server/video/schema")
  const { renameVideo } = await import("@/server/video/project-videos")

  const [row] = await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, VIDEO_ID))
  if (!row || row.userId !== USER_ID) throw new Error("no such draft")
  if (row.name !== OLD_NAME) throw new Error(`the name is now "${row.name}": read it again`)

  try {
    await renameVideo(USER_ID, VIDEO_ID, TITLE, db)
  } catch (error) {
    // Thrown after the rename has landed; the check below reads the name back.
    if (!String(error).includes("storage public URL")) throw error
  }
  const [after] = await db.select({ name: videoProjectVideos.name }).from(videoProjectVideos).where(eq(videoProjectVideos.id, VIDEO_ID))
  if (after?.name !== TITLE) throw new Error(`rename did not land: "${after?.name}"`)
}, 60_000)
