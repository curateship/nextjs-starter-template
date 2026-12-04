import { and, asc, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql } from "drizzle-orm"

import { CREATOR_READ_POSTS, KEYWORD_READ_POSTS, keywordKind, RECHECK_RESERVE } from "@/lib/viral/instagram"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { publishNotificationCreated } from "@/server/notifications/events"
import { customShellNotifications } from "@/server/schema"
import { queueJob } from "@/server/social/jobs"
import { igPostsLeftToday } from "@/server/content-app/ig-research/readers"
import { backgroundReadsEnabled } from "@/server/viral/watch-switch"
import {
  viralNotifiedVideos,
  viralProjectKeywords,
  viralProjectResults,
  viralProjects,
  type ViralProjectRow,
} from "@/server/viral/schema"
import { scoreVideos, unscoredFromRow } from "@/server/viral/project-view"

/**
 * The daily re-check (`workspace/docs/ig-research.md`). Tyler, 4 Nov 2026:
 * "Daily, with a bell". Each research project's keywords, hashtags and
 * creators are read again once a day on a reading account, and when the run
 * ends the bell rings once for that project, naming how many new finds
 * passed its minimum score.
 *
 * Off unless `VIRAL_WATCH_ENABLED=1` (`watch-switch.ts`), so a developer's
 * machine never reads on its own. A run always leaves 60 of the day's posts
 * for reads somebody presses (`RECHECK_RESERVE`), counting the reads already
 * waiting, so a pressed search still works.
 */

/** How long after a keyword's last read it is due again. */
const RECHECK_EVERY_MS = 24 * 60 * 60 * 1000

/** How many projects one tick queues. */
const PROJECTS_PER_TICK = 3

/** The most posts one keyword's read can show. */
function postsPerRead(keyword: string) {
  return keywordKind(keyword) === "creator" ? CREATOR_READ_POSTS : KEYWORD_READ_POSTS
}

export async function dailyRecheckTick(at: Date = now()): Promise<void> {
  if (!backgroundReadsEnabled()) return
  await ringFinishedRuns()

  // Research projects that read Instagram and have not paused the re-check,
  // longest waiting first, so the ones skipped never crowd out the rest.
  const due = await db
    .select({ project: viralProjects })
    .from(viralProjects)
    .innerJoin(viralProjectKeywords, eq(viralProjectKeywords.projectId, viralProjects.id))
    .where(
      and(
        eq(viralProjects.kind, "research"),
        isNull(viralProjects.archivedAt),
        eq(viralProjects.isSample, false),
        isNull(viralProjects.watchRunAt),
        sql`not (${viralProjects.pausedSocials} @> '["instagram"]'::jsonb)`,
        notInArray(viralProjectKeywords.status, ["queued", "searching"]),
        or(isNull(viralProjectKeywords.ranAt), lt(viralProjectKeywords.ranAt, new Date(at.getTime() - RECHECK_EVERY_MS)))
      )
    )
    .groupBy(viralProjects.id)
    .orderBy(asc(sql`min(coalesce(${viralProjectKeywords.ranAt}, 'epoch'::timestamptz))`))
    .limit(PROJECTS_PER_TICK * 4)

  let queuedProjects = 0
  for (const { project } of due) {
    if (queuedProjects >= PROJECTS_PER_TICK) break
    if (await queueProjectRecheck(project, at)) queuedProjects += 1
  }
}

/**
 * A run whose last keyword was taken off before it was read never reaches
 * the read's end, so its mark would stay and the project would never be
 * re-checked again. Each tick rings, and clears, any run with nothing left
 * waiting.
 */
async function ringFinishedRuns() {
  const marked = await db
    .select({ id: viralProjects.id })
    .from(viralProjects)
    .where(
      and(
        isNotNull(viralProjects.watchRunAt),
        sql`not exists (select 1 from ${viralProjectKeywords} where ${viralProjectKeywords.projectId} = ${viralProjects.id} and ${viralProjectKeywords.status} in ('queued', 'searching'))`
      )
    )
  for (const project of marked) {
    await ringRecheckBell(project.id).catch((error) => console.error("A finished re-check's bell did not ring", project.id, error))
  }
}

/**
 * Queues every idle keyword of one project on the reading accounts and marks
 * the run, so its end rings the bell. Left alone, quietly, when the reads
 * would dip into the 60 posts kept for pressed searches. Answers whether
 * anything was queued.
 */
async function queueProjectRecheck(project: ViralProjectRow, at: Date): Promise<boolean> {
  const keywords = await db
    .select({ id: viralProjectKeywords.id, keyword: viralProjectKeywords.keyword })
    .from(viralProjectKeywords)
    .where(and(eq(viralProjectKeywords.projectId, project.id), notInArray(viralProjectKeywords.status, ["queued", "searching"])))
  if (!keywords.length) return false
  const cost = keywords.reduce((sum, keyword) => sum + postsPerRead(keyword.keyword), 0)
  const { left } = await igPostsLeftToday(project.ownerId, db, at)
  const waiting = await postsAlreadyWaiting(project.ownerId)
  if (left - waiting - cost < RECHECK_RESERVE) return false

  // Claimed by the mark, so two overlapping ticks queue a project once.
  const [claimed] = await db
    .update(viralProjects)
    .set({ watchRunAt: at })
    .where(and(eq(viralProjects.id, project.id), isNull(viralProjects.watchRunAt)))
    .returning({ id: viralProjects.id })
  if (!claimed) return false
  const queued: string[] = []
  for (const keyword of keywords) {
    try {
      await queueJob(project.ownerId, "ig_search", { keywordId: keyword.id }, db)
      queued.push(keyword.id)
    } catch (error) {
      // Every reading account resting: what was queued runs, the rest waits for tomorrow.
      console.error("A re-check read was not queued", keyword.id, error)
      break
    }
  }
  if (!queued.length) {
    await db.update(viralProjects).set({ watchRunAt: null }).where(eq(viralProjects.id, project.id))
    return false
  }
  await db
    .update(viralProjectKeywords)
    .set({ status: "queued", error: null, queuedAt: at })
    .where(and(inArray(viralProjectKeywords.id, queued), notInArray(viralProjectKeywords.status, ["queued", "searching"])))
  return true
}

/** What the keywords already waiting will show the reading accounts, at most. */
async function postsAlreadyWaiting(ownerId: string): Promise<number> {
  const rows = await db
    .select({ keyword: viralProjectKeywords.keyword })
    .from(viralProjectKeywords)
    .innerJoin(viralProjects, eq(viralProjects.id, viralProjectKeywords.projectId))
    .where(and(eq(viralProjects.ownerId, ownerId), inArray(viralProjectKeywords.status, ["queued", "searching"])))
  return rows.reduce((sum, row) => sum + postsPerRead(row.keyword), 0)
}

/**
 * Called when a project's last waiting keyword is done. If the daily re-check
 * started the run, rings the bell once for the new videos that pass the
 * project's minimum score and were never named before, then clears the mark.
 * A run with nothing new rings nothing. Answers how many videos it named.
 */
export async function ringRecheckBell(projectId: string): Promise<number> {
  const [project] = await db.select().from(viralProjects).where(eq(viralProjects.id, projectId))
  if (!project?.watchRunAt) return 0
  // Cleared first: a bell that fails to write is not worth ringing twice.
  const [cleared] = await db
    .update(viralProjects)
    .set({ watchRunAt: null })
    .where(and(eq(viralProjects.id, projectId), eq(viralProjects.watchRunAt, project.watchRunAt)))
    .returning({ id: viralProjects.id })
  if (!cleared) return 0

  const fresh = await db
    .select()
    .from(viralProjectResults)
    .where(and(eq(viralProjectResults.projectId, projectId), eq(viralProjectResults.isNew, true)))
  if (!fresh.length) return 0
  const scored = await scoreVideos(project.ownerId, fresh.map((row) => unscoredFromRow(row, false)))
  const passing = [...new Set(scored.filter((video) => video.score.score >= project.minScore).map((video) => video.platformVideoId))]
  if (!passing.length) return 0

  const named = await db
    .insert(viralNotifiedVideos)
    .values(passing.map((platformVideoId) => ({ projectId, platform: "instagram", platformVideoId, notifiedAt: now() })))
    .onConflictDoNothing()
    .returning({ platformVideoId: viralNotifiedVideos.platformVideoId })
  if (!named.length) return 0

  const videos = named.length === 1 ? "1 new find" : `${named.length} new finds`
  try {
    await db.insert(customShellNotifications).values({
      id: uuid(),
      recipientUserId: project.ownerId,
      type: "app_activity",
      message: `${videos} above ${project.minScore} in ${project.name}`.slice(0, 300),
      detail: "Open the research project in IG Keyword Tracker, in the Research block, to see them.",
      createdAt: now(),
    })
    await publishNotificationCreated(project.ownerId)
  } catch (error) {
    console.error("The daily re-check's notice was not recorded", projectId, error)
  }
  return named.length
}
