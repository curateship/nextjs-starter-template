/**
 * Template for one save to a walking video's timeline. Copy it into the
 * scratchpad, fill in VIDEO_ID, USER_ID, EXPECTED_VERSION and change(), and
 * run it from apps/content:
 *
 *   npx vitest run --dir $SCRATCH $SCRATCH/step.test.ts
 *
 * It saves to the live database (.env.local.live): Tyler's real draft.
 */
import { readFileSync } from "node:fs"
import { randomUUID } from "node:crypto"
import { it } from "vitest"

const APP = "/Users/tyler/Library/Application Support/com.systemeverything.personalide/worktrees/workspace-29/apps/content"
const VIDEO_ID = "<video id>"
const USER_ID = "<user id>"
// The version you read just now. The save stops if Tyler has saved since.
const EXPECTED_VERSION = 0

/** Returns the new timeline. Never edit `tl` in place. */
function change(tl: any): any {
  const footage = tl.tracks[1]
  void randomUUID
  return { ...tl, tracks: [tl.tracks[0], { ...footage, clips: footage.clips }, ...tl.tracks.slice(2)] }
}

it("saves the timeline", async () => {
  const env = readFileSync(`${APP}/.env.local.live`, "utf8")
  const url = env.match(/^CUSTOM_SHELL_DATABASE_URL="?([^"\n]+)"?/m)?.[1]
  if (!url || !url.includes(":54390/content")) throw new Error("not the Content database")
  process.env.CUSTOM_SHELL_DATABASE_URL = url
  const { db } = await import("@/server/db")
  const { eq } = await import("drizzle-orm")
  const { videoProjectVideos } = await import("@/server/video/schema")
  const { writeVideoTimeline } = await import("@/server/video/project-videos")

  const [row] = await db.select().from(videoProjectVideos).where(eq(videoProjectVideos.id, VIDEO_ID))
  if (!row || row.userId !== USER_ID) throw new Error("no such draft")
  if (row.version !== EXPECTED_VERSION) throw new Error(`draft moved on to version ${row.version}: read it again`)
  const next = change(row.timeline)

  // Checks worth keeping on every save: footage laid end to end with no
  // gap, and every subtitle readable.
  const clips = [...next.tracks[1].clips].sort((a: any, b: any) => a.startMs - b.startMs)
  for (let i = 1; i < clips.length; i++) {
    const end = clips[i - 1].startMs + clips[i - 1].durationMs
    if (Math.abs(clips[i].startMs - end) > 1) throw new Error(`gap or overlap at ${clips[i].startMs}ms`)
  }
  for (const s of next.subtitles ?? []) {
    const lines = s.text.split("\n")
    const cps = s.text.replace(/\n/g, "").length / ((s.endMs - s.startMs) / 1000)
    if (lines.length > 2 || lines.some((l: string) => [...l].length > 42) || cps > 20) throw new Error("subtitle fails the check: " + s.text)
  }

  try {
    await writeVideoTimeline(USER_ID, VIDEO_ID, next, row.version, db)
  } catch (error) {
    // Thrown after the save has landed; check the version in the database.
    if (!String(error).includes("storage public URL")) throw error
  }
}, 300_000)
