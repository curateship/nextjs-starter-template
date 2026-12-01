import { and, eq, inArray, sql } from "drizzle-orm"

import { viralSays } from "@/lib/viral/viral"
import { now } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { promoJobs } from "@/server/social/schema"
import { listIgReaders, NO_IG_READER_MESSAGE, type IgPool } from "@/server/content-app/ig-research/readers"
import { viralVideoComments, type ViralCommentRow } from "@/server/viral/schema"

/**
 * The Top comments card on a find's right panel (`workspace/docs/ig-research.md`).
 * Tyler, 4 Nov 2026: "20 comments only", with no AI reading them; 30 Nov
 * 2026: "On a press", so a reel only glanced at spends nothing of a reading
 * account's day.
 *
 * - **Read comments** queues one read on a reading account (`ig_comments`);
 *   it counts as one post seen.
 * - **Kept for a day**, so opening the find again costs nothing.
 * - **The sample** gets made-up comments and nothing is asked.
 */

const KEEP_MS = 24 * 60 * 60 * 1000

export type ViralComments =
  | { state: "ready"; comments: ViralCommentRow[]; readAt: string }
  | { state: "disabled" }
  /** Never read, or read more than a day ago: the card offers Read comments. */
  | { state: "unread" }
  /** Queued on a reading account; the card asks again until it lands. */
  | { state: "reading" }

/** What the card shows now. Never reads Instagram. */
export async function loadVideoComments(
  ownerId: string,
  video: { platform: string; platformVideoId: string; sample: boolean },
  db: CustomShellDb = defaultDb,
  at: Date = now()
): Promise<ViralComments> {
  if (video.sample) return { state: "ready", comments: sampleComments(), readAt: at.toISOString() }
  const [kept] = await db
    .select()
    .from(viralVideoComments)
    .where(and(eq(viralVideoComments.platform, video.platform), eq(viralVideoComments.platformVideoId, video.platformVideoId)))
  if (kept && at.getTime() - kept.readAt.getTime() < KEEP_MS) {
    return kept.disabled ? { state: "disabled" } : { state: "ready", comments: kept.comments, readAt: kept.readAt.toISOString() }
  }
  return (await commentsWaiting(ownerId, video.platformVideoId, db)) ? { state: "reading" } : { state: "unread" }
}

/** True while a read of this post's comments is waiting or running. */
async function commentsWaiting(ownerId: string, code: string, db: CustomShellDb): Promise<boolean> {
  const [row] = await db
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, ownerId),
        eq(promoJobs.kind, "ig_comments"),
        inArray(promoJobs.status, ["queued", "running"]),
        sql`${promoJobs.payload}->>'code' = ${code}`
      )
    )
    .limit(1)
  return Boolean(row)
}

/**
 * Read comments, pressed: queues one read on a reading account, or says why
 * it can't. Pressed in IG Account Tracker, it counts against the tracker's
 * share of the day (`pool`, `ig-account-tracker.md`).
 */
export async function queueVideoComments(
  ownerId: string,
  projectId: string,
  video: { platform: string; platformVideoId: string; sample: boolean },
  db: CustomShellDb = defaultDb,
  pool: IgPool = "research"
): Promise<ViralComments> {
  if (video.sample) throw viralSays("A sample's posts are made up, so there are no comments to read. Make your own research project to try it.")
  if (video.platform !== "instagram") throw viralSays("Only an Instagram post's comments are read here.")
  if (await commentsWaiting(ownerId, video.platformVideoId, db)) return { state: "reading" }
  if (!(await listIgReaders(ownerId, db)).length) throw viralSays(NO_IG_READER_MESSAGE)
  try {
    await queueJob(ownerId, "ig_comments", { projectId, code: video.platformVideoId, ...(pool === "tracker" ? { pool } : {}) }, db)
  } catch (error) {
    throw viralSays(error instanceof Error ? error.message : "The comments could not be asked for.")
  }
  return { state: "reading" }
}

/** Keeps one post's comments as a reading account read them. */
export async function keepVideoComments(
  code: string,
  answer: { comments: { handle: string; text: string; likes: number; postedSeconds: number | null }[]; off: boolean },
  db: CustomShellDb = defaultDb,
  at: Date = now()
): Promise<void> {
  const comments: ViralCommentRow[] = answer.comments.map((comment) => ({
    author: comment.handle ? `@${comment.handle}` : "Someone",
    text: comment.text,
    likes: comment.likes,
    postedAt: comment.postedSeconds ? new Date(comment.postedSeconds * 1000).toISOString() : null,
  }))
  await db
    .insert(viralVideoComments)
    .values({ platform: "instagram", platformVideoId: code, comments, disabled: answer.off, readAt: at })
    .onConflictDoUpdate({
      target: [viralVideoComments.platform, viralVideoComments.platformVideoId],
      set: { comments, disabled: answer.off, readAt: at },
    })
}

function sampleComments(): ViralCommentRow[] {
  return [
    { author: "@sam.at.a.desk", text: "Did this between two meetings and my back already feels better.", likes: 4_120, postedAt: null },
    { author: "@priya.k", text: "Can you do one for wrists? Typing all day is killing mine.", likes: 2_310, postedAt: null },
    { author: "@office.dad", text: "Sent this to my whole team.", likes: 1_045, postedAt: null },
    { author: "@lee", text: "How many times a day should I do it?", likes: 388, postedAt: null },
  ]
}
