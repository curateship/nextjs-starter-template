import { and, eq, inArray } from "drizzle-orm"

import {
  captionTitle,
  CREATOR_READ_POSTS,
  instagramPostUrl,
  KEYWORD_READ_POSTS,
  keywordKind,
  keywordValue,
} from "@/lib/viral/instagram"
import { isKeywordWorking, viralSays, type ViralKeywordStatus } from "@/lib/viral/viral"
import { now, uuid } from "@/server/auth/security"
import { Refusal } from "@/server/browser/refusal"
import type { CommandTarget } from "@/server/browser/command"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { igSearch, type IgFind } from "@/server/content-app/ig-research/calls"
import { listIgReaders, NO_IG_READER_MESSAGE, spendIgPosts, type PickedIgReader } from "@/server/content-app/ig-research/readers"
import { researchTopicOf } from "@/server/content-app/ig-research/projects"
import { viralChannelUsual, viralProjectKeywords, viralProjectResults, viralProjects } from "@/server/viral/schema"
import { ringRecheckBell } from "@/server/viral/daily-checks"
import { matchTopics } from "@/server/viral/topic-match"
import { requireOwnedViralProject } from "@/server/viral/projects"
import { scoreVideos, unscoredFromRow } from "@/server/viral/project-view"
import { recordViews } from "@/server/viral/view-history"

/**
 * Reading a research project's keywords on Instagram
 * (`workspace/docs/ig-research.md`). A plain word is Instagram's keyword
 * search, "#tag" a hashtag's top posts, "@handle" a creator's newest posts.
 *
 * Pressing Search queues one read a keyword on a reading account's lane
 * (`ig_search`, `src/server/social/runner.ts`), so the page never waits on
 * Instagram and one keyword failing never loses the others. Each read
 * replaces its own keyword's finds and nobody else's.
 */

/** A reading account's browser and the account, which each read counts its posts against. */
export type IgReader = { target: CommandTarget; reader: PickedIgReader }

/**
 * Queues reads of the project's keywords, or just the ones named. Keywords
 * already waiting are left alone. Refused at once, with why, when there is
 * no reading account or none can read today.
 */
export async function queueViralSearch(
  ownerId: string,
  projectId: string,
  keywordIds?: string[],
  db: CustomShellDb = defaultDb,
  at: Date = now()
): Promise<{ queued: number }> {
  const project = await requireOwnedViralProject(ownerId, projectId)
  if (project.isSample) {
    throw viralSays("This is a sample, so there is nothing real to read. Make your own research project to read Instagram.")
  }
  if (project.kind !== "research") throw viralSays("Research reads Instagram in IG Keyword Tracker, in the Research block.")
  const keywords = await db
    .select()
    .from(viralProjectKeywords)
    .where(
      keywordIds
        ? and(eq(viralProjectKeywords.projectId, projectId), inArray(viralProjectKeywords.id, keywordIds))
        : eq(viralProjectKeywords.projectId, projectId)
    )
  if (!keywords.length) throw viralSays("Add a keyword first.")
  const waiting = keywords.filter((keyword) => !isKeywordWorking(keyword.status as ViralKeywordStatus))
  if (!waiting.length) throw viralSays("Those keywords are already being read.")
  if (!(await listIgReaders(ownerId, db, at)).length) throw viralSays(NO_IG_READER_MESSAGE)

  const queued: string[] = []
  for (const keyword of waiting) {
    try {
      await queueJob(ownerId, "ig_search", { keywordId: keyword.id }, db)
    } catch (error) {
      // Every reading account resting: the ones queued already stay queued.
      if (error instanceof Refusal) {
        if (!queued.length) throw viralSays(error.message)
        break
      }
      throw error
    }
    queued.push(keyword.id)
  }
  await db
    .update(viralProjectKeywords)
    .set({ status: "queued", error: null, queuedAt: at })
    .where(inArray(viralProjectKeywords.id, queued))
  return { queued: queued.length }
}

/** Marks a keyword's read failed with the sentence its row shows. */
export async function failKeyword(keywordId: string, error: string, db: CustomShellDb = defaultDb): Promise<void> {
  await db
    .update(viralProjectKeywords)
    .set({ status: "failed", error: error.slice(0, 1_000), ranAt: now(), leaseToken: null, leaseExpiresAt: null })
    // Only a keyword still waiting or being read: a late failure never undoes a read that finished.
    .where(and(eq(viralProjectKeywords.id, keywordId), inArray(viralProjectKeywords.status, ["queued", "searching"])))
  const [row] = await db.select({ projectId: viralProjectKeywords.projectId }).from(viralProjectKeywords).where(eq(viralProjectKeywords.id, keywordId)).limit(1)
  if (row) await afterRun(row.projectId, db)
}

/**
 * Reads one keyword in a reading account's browser and writes what it found.
 * A failure is written on the keyword, so its row can say why, and thrown so
 * the job tries again or fails. Instagram asking the account to wait puts
 * the keyword back to waiting: the job tries again later, never keeping an
 * answer given then.
 */
export async function runIgSearch(
  ownerId: string,
  keywordId: string,
  reading: IgReader,
  db: CustomShellDb = defaultDb,
  at: Date = now()
): Promise<{ seen: number; added: number }> {
  const [row] = await db
    .select({ keyword: viralProjectKeywords, project: viralProjects })
    .from(viralProjectKeywords)
    .innerJoin(viralProjects, eq(viralProjects.id, viralProjectKeywords.projectId))
    .where(and(eq(viralProjectKeywords.id, keywordId), eq(viralProjects.ownerId, ownerId)))
    .limit(1)
  // Taken off while it waited: nothing is owed.
  if (!row || row.project.isSample) return { seen: 0, added: 0 }
  const { keyword, project } = row
  await db.update(viralProjectKeywords).set({ status: "searching", error: null }).where(eq(viralProjectKeywords.id, keywordId))

  const kind = keywordKind(keyword.keyword)
  const wanted = kind === "creator" ? CREATOR_READ_POSTS : KEYWORD_READ_POSTS
  let answer: Awaited<ReturnType<typeof igSearch>>
  try {
    answer = await igSearch(reading.target, { kind, value: keywordValue(keyword.keyword), max: Math.max(1, Math.min(wanted, reading.reader.postsLeft)) })
  } catch (error) {
    await failKeyword(keywordId, `The read failed: ${error instanceof Error ? error.message : String(error)}`.slice(0, 1_000), db)
    throw error
  }
  if (answer.limited) {
    await db.update(viralProjectKeywords).set({ status: "queued", error: "Instagram asked the reading account to wait. It is read again later." }).where(eq(viralProjectKeywords.id, keywordId))
  }
  await spendIgPosts(reading.reader.id, answer, db, at)
  if (answer.missing) {
    await failKeyword(keywordId, `Instagram has no account ${keyword.keyword}. Check the handle.`, db)
    return { seen: 0, added: 0 }
  }

  const since = at.getTime() - project.days * 24 * 60 * 60 * 1000
  // A creator's own posts are theirs whatever their age; a search keeps to Posted within.
  const kept = answer.finds.filter((find) => kind === "creator" || find.postedSeconds === null || find.postedSeconds * 1000 >= since)
  const added = await writeFinds(project.id, keywordId, kept, keyword.queuedAt ?? at, db, at)
  await recordViews(
    kept.map((find) => ({ platform: "instagram", platformVideoId: find.code, views: find.plays })),
    at,
    db
  ).catch((error) => console.error("The plays figures were not kept", error))
  // A creator's newest reels are their usual, for the Outlier figure; no read is spent on it.
  if (kind === "creator") await keepCreatorUsual(ownerId, keywordValue(keyword.keyword), answer.finds, db, at)
  await afterRun(project.id, db)
  return { seen: answer.finds.length, added }
}

/**
 * Replaces one keyword's finds. A find is new when the project did not have
 * it before this read; a project with nothing found before the run started
 * marks nothing, so a new project isn't a wall of New.
 */
async function writeFinds(projectId: string, keywordId: string, finds: IgFind[], runStarted: Date, db: CustomShellDb, at: Date): Promise<number> {
  let added = 0
  await db.transaction(async (tx) => {
    const before = await tx
      .select({ platformVideoId: viralProjectResults.platformVideoId, topicMatch: viralProjectResults.topicMatch, foundAt: viralProjectResults.foundAt })
      .from(viralProjectResults)
      .where(eq(viralProjectResults.projectId, projectId))
    const foundBefore = before.some((row) => row.foundAt < runStarted)
    const known = new Set(before.map((row) => row.platformVideoId))
    const matched = new Map(before.flatMap((row) => (row.topicMatch === null ? [] : [[row.platformVideoId, row.topicMatch] as const])))
    const [still] = await tx
      .update(viralProjectKeywords)
      .set({ status: "done", error: null, ranAt: at, leaseToken: null, leaseExpiresAt: null })
      .where(eq(viralProjectKeywords.id, keywordId))
      .returning({ id: viralProjectKeywords.id })
    // The keyword was taken off mid-read: these finds are nobody's.
    if (!still) return
    await tx.delete(viralProjectResults).where(eq(viralProjectResults.keywordId, keywordId))
    const unique = [...new Map(finds.map((find) => [find.code, find])).values()]
    if (unique.length) {
      await tx.insert(viralProjectResults).values(
        unique.map((find) => {
          const isNew = foundBefore && !known.has(find.code)
          if (isNew) added += 1
          return {
            id: uuid(),
            keywordId,
            projectId,
            platform: "instagram",
            platformVideoId: find.code,
            url: instagramPostUrl(find.code, find.kind),
            title: captionTitle(find.caption) || (find.kind === "carousel" ? "Carousel" : "Reel"),
            channelId: find.handle ? `@${find.handle.toLowerCase()}` : "",
            channelName: find.handle ? `@${find.handle}` : find.name,
            subscribers: find.followers,
            views: find.plays,
            likes: find.likes,
            comments: find.comments,
            postedAt: find.postedSeconds ? new Date(find.postedSeconds * 1000) : null,
            durationSeconds: find.durationSeconds,
            thumbnailUrl: find.thumbnail,
            isNew,
            topicMatch: matched.get(find.code) ?? null,
            kind: find.kind,
            slides: find.slides,
            caption: find.caption,
            soundId: find.soundId,
            soundName: find.soundName,
            soundArtist: find.soundArtist,
            soundOriginal: find.soundOriginal,
            foundAt: at,
          }
        })
      )
    }
    await tx.update(viralProjects).set({ updatedAt: at }).where(eq(viralProjects.id, projectId))
  })
  return added
}

/** A creator's newest reels' plays, kept as their usual for the Outlier figure (`outlier.ts`). */
async function keepCreatorUsual(ownerId: string, handle: string, finds: IgFind[], db: CustomShellDb, at: Date): Promise<void> {
  const recentViews = Object.fromEntries(finds.flatMap((find) => (find.kind === "reel" && find.plays !== null ? [[find.code, find.plays] as const] : [])))
  const plays = Object.values(recentViews).sort((a, b) => a - b)
  const middle = plays.length ? plays[Math.floor(plays.length / 2)] : null
  const values = { typicalViews: middle, sampleSize: plays.length, recentViews, workedOutAt: at }
  await db
    .insert(viralChannelUsual)
    .values({ ownerId, platform: "instagram", channelId: `@${handle.toLowerCase()}`, ...values })
    .onConflictDoUpdate({ target: [viralChannelUsual.ownerId, viralChannelUsual.platform, viralChannelUsual.channelId], set: values })
}

/**
 * Once the project's last waiting keyword is done: the cover becomes the
 * best-scoring find, the re-check's bell rings, and the AI is asked once how
 * well the new captions fit the topic.
 */
async function afterRun(projectId: string, db: CustomShellDb) {
  const [stillWaiting] = await db
    .select({ id: viralProjectKeywords.id })
    .from(viralProjectKeywords)
    .where(and(eq(viralProjectKeywords.projectId, projectId), inArray(viralProjectKeywords.status, ["queued", "searching"])))
    .limit(1)
  if (stillWaiting) return
  const [project] = await db.select().from(viralProjects).where(eq(viralProjects.id, projectId))
  if (!project) return
  await updateCover(project.ownerId, projectId, db)
  await ringRecheckBell(projectId).catch((error) => console.error("The daily re-check's bell did not ring", error))
  const topic = await researchTopicOf(project, db)
  await matchTopics({ ...project, description: topic }).catch((error) => {
    // A nicety: a missing AI key leaves Fits blank and the read stands.
    console.error("The topic match did not run", error)
  })
}

async function updateCover(ownerId: string, projectId: string, db: CustomShellDb) {
  const rows = await db.select().from(viralProjectResults).where(eq(viralProjectResults.projectId, projectId))
  const scored = await scoreVideos(ownerId, rows.map((row) => unscoredFromRow(row, false)))
  const best = scored.filter((video) => video.thumbnailUrl).sort((left, right) => right.score.score - left.score.score)[0]
  await db
    .update(viralProjects)
    .set({ coverUrl: best?.thumbnailUrl ?? null })
    // A cover picked by hand stays.
    .where(and(eq(viralProjects.id, projectId), eq(viralProjects.coverChosen, false)))
}
