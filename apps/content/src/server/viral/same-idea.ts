import { and, eq, inArray, sql } from "drizzle-orm"
import { z } from "zod"

import { captionTitle, instagramPostUrl, KEYWORD_READ_POSTS } from "@/lib/viral/instagram"
import { viralSays, type ViralVideo } from "@/lib/viral/viral"
import { now, uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { queueJob } from "@/server/social/jobs"
import { promoJobs } from "@/server/social/schema"
import { igSearch } from "@/server/content-app/ig-research/calls"
import { listIgReaders, NO_IG_READER_MESSAGE, spendIgPosts } from "@/server/content-app/ig-research/readers"
import { readStoredBreakdown } from "@/server/viral/analysis"
import { requireViralProjectBudget, viralProjectSpendMetadata } from "@/server/viral/project-spend"
import { scoreVideos, type UnscoredVideo } from "@/server/viral/project-view"
import type { IgReader } from "@/server/viral/project-search"
import { requireOwnedViralProject } from "@/server/viral/projects"
import { viralProjectResults, viralSameIdea, viralVideos, type ViralSameIdeaResultRow } from "@/server/viral/schema"
import { askWriter } from "@/server/viral/writer"

/**
 * "Same idea, other creators" (`workspace/docs/ig-research.md`): one hit can
 * be luck, and ten creators winning with the same idea means the format
 * repeats. The AI reads the find's caption, and what is said in it once it
 * is broken down, and writes one Instagram search line, about 1 cent. The
 * line is then read on a reading account like a keyword, and counts toward
 * its day's posts. The original's own creator is left out.
 *
 * The last search for each find in each project is kept, so the list comes
 * back on a reload without spending again.
 */

const lineSchema = z.object({ line: z.string().min(2).max(120) })

export type SameIdeaView = {
  searchLine: string
  createdAt: string
  /** The read is still waiting on a reading account; the screen asks again until it lands. */
  reading: boolean
  videos: ViralVideo[]
}

type Original = { title: string; channelId: string; transcript: string }

/** The kept search for this find, or null when it was never run. */
export async function loadSameIdea(
  ownerId: string,
  projectId: string,
  video: { platform: string; platformVideoId: string },
  db: CustomShellDb = defaultDb
): Promise<SameIdeaView | null> {
  await requireOwnedViralProject(ownerId, projectId)
  const [row] = await db
    .select()
    .from(viralSameIdea)
    .where(and(eq(viralSameIdea.projectId, projectId), eq(viralSameIdea.platform, video.platform), eq(viralSameIdea.platformVideoId, video.platformVideoId)))
  return row ? toView(ownerId, projectId, row, await sameIdeaWaiting(ownerId, projectId, video.platformVideoId, db)) : null
}

async function sameIdeaWaiting(ownerId: string, projectId: string, code: string, db: CustomShellDb): Promise<boolean> {
  const [row] = await db
    .select({ id: promoJobs.id })
    .from(promoJobs)
    .where(
      and(
        eq(promoJobs.userId, ownerId),
        eq(promoJobs.kind, "ig_same_idea"),
        inArray(promoJobs.status, ["queued", "running"]),
        sql`${promoJobs.payload}->>'projectId' = ${projectId}`,
        sql`${promoJobs.payload}->>'code' = ${code}`
      )
    )
    .limit(1)
  return Boolean(row)
}

/** Search, pressed: the AI writes the line now and the read is queued on a reading account. */
export async function findSameIdea(
  ownerId: string,
  projectId: string,
  video: { platform: string; platformVideoId: string },
  db: CustomShellDb = defaultDb
): Promise<SameIdeaView> {
  const project = await requireOwnedViralProject(ownerId, projectId)
  if (project.isSample) {
    throw viralSays("A sample's posts are made up, so there is nothing to search for. Make your own research project to try it.")
  }
  if (video.platform !== "instagram") throw viralSays("Same idea searches Instagram, so it needs an Instagram find.")
  const original = await readOriginal(ownerId, projectId, video, db)
  if (!original) throw viralSays("That find is no longer in this project.")
  if (!(await listIgReaders(ownerId, db)).length) throw viralSays(NO_IG_READER_MESSAGE)
  await requireViralProjectBudget(ownerId, projectId, project.spendLimitCents, 0)

  const { line } = await askWriter({
    userId: ownerId,
    feature: "viral_same_idea",
    metadata: viralProjectSpendMetadata(projectId),
    prompt: sameIdeaPrompt(original),
    schema: lineSchema,
    label: "The same-idea search line",
  })
  const searchLine = line.trim().replace(/\s+/g, " ").slice(0, 100)
  const at = now()
  const [row] = await db
    .insert(viralSameIdea)
    .values({ id: uuid(), ownerId, projectId, platform: video.platform, platformVideoId: video.platformVideoId, searchLine, results: [], units: 0, createdAt: at })
    .onConflictDoUpdate({
      target: [viralSameIdea.projectId, viralSameIdea.platform, viralSameIdea.platformVideoId],
      set: { searchLine, results: [], units: 0, createdAt: at },
    })
    .returning()
  if (!(await sameIdeaWaiting(ownerId, projectId, video.platformVideoId, db))) {
    try {
      await queueJob(ownerId, "ig_same_idea", { projectId, code: video.platformVideoId }, db)
    } catch (error) {
      throw viralSays(error instanceof Error ? error.message : "The search could not be queued.")
    }
  }
  return toView(ownerId, projectId, row, true)
}

/** Reads the kept line on a reading account and keeps what other creators posted. */
export async function runIgSameIdea(ownerId: string, projectId: string, code: string, reading: IgReader, db: CustomShellDb = defaultDb): Promise<void> {
  const [row] = await db
    .select()
    .from(viralSameIdea)
    .where(and(eq(viralSameIdea.ownerId, ownerId), eq(viralSameIdea.projectId, projectId), eq(viralSameIdea.platform, "instagram"), eq(viralSameIdea.platformVideoId, code)))
  if (!row) return
  const original = await readOriginal(ownerId, projectId, { platform: "instagram", platformVideoId: code }, db)
  const answer = await igSearch(reading.target, { kind: "word", value: row.searchLine, max: Math.max(1, Math.min(KEYWORD_READ_POSTS, reading.reader.postsLeft)) })
  await spendIgPosts(reading.reader.id, answer, db)
  const results: ViralSameIdeaResultRow[] = answer.finds
    .filter((find) => find.code !== code && `@${find.handle.toLowerCase()}` !== (original?.channelId ?? "").toLowerCase())
    .map((find) => ({
      platformVideoId: find.code,
      url: instagramPostUrl(find.code, find.kind),
      title: captionTitle(find.caption) || (find.kind === "carousel" ? "Carousel" : "Reel"),
      channelId: find.handle ? `@${find.handle.toLowerCase()}` : "",
      channelName: find.handle ? `@${find.handle}` : find.name,
      subscribers: find.followers,
      views: find.plays,
      likes: find.likes,
      comments: find.comments,
      postedAt: find.postedSeconds ? new Date(find.postedSeconds * 1000).toISOString() : "",
      durationSeconds: find.durationSeconds,
      thumbnailUrl: find.thumbnail,
      kind: find.kind,
      slides: find.slides,
      caption: find.caption,
      soundId: find.soundId,
      soundName: find.soundName,
      soundArtist: find.soundArtist,
      soundOriginal: find.soundOriginal,
    }))
  await db.update(viralSameIdea).set({ results, units: answer.viewed }).where(eq(viralSameIdea.id, row.id))
}

async function toView(ownerId: string, projectId: string, row: typeof viralSameIdea.$inferSelect, reading: boolean): Promise<SameIdeaView> {
  const unscored: UnscoredVideo[] = row.results.map((result) => ({
    platform: "instagram",
    platformVideoId: result.platformVideoId,
    url: result.url,
    title: result.title,
    channelId: result.channelId,
    channelName: result.channelName,
    subscribers: result.subscribers,
    views: result.views,
    likes: result.likes,
    comments: result.comments,
    postedAt: result.postedAt || null,
    durationSeconds: result.durationSeconds,
    thumbnailUrl: result.thumbnailUrl,
    keywords: [],
    isNew: false,
    topicMatch: null,
    source: "search",
    sample: false,
    kind: result.kind ?? "reel",
    slides: result.slides ?? [],
    caption: result.caption ?? result.title,
    sound: result.soundId || result.soundOriginal ? { id: result.soundId, name: result.soundName, artist: result.soundArtist, original: result.soundOriginal } : null,
  }))
  return {
    searchLine: row.searchLine,
    createdAt: row.createdAt.toISOString(),
    reading,
    videos: await scoreVideos(ownerId, unscored, new Date(), projectId),
  }
}

/** The find's caption, creator and spoken words, from wherever this project holds it. */
async function readOriginal(
  ownerId: string,
  projectId: string,
  video: { platform: string; platformVideoId: string },
  db: CustomShellDb
): Promise<Original | null> {
  const [saved] = await db
    .select()
    .from(viralVideos)
    .where(and(eq(viralVideos.ownerId, ownerId), eq(viralVideos.platform, video.platform), eq(viralVideos.platformVideoId, video.platformVideoId)))
  const breakdown = saved?.status === "ready" ? readStoredBreakdown(saved.breakdown) : null
  const transcript = breakdown ? breakdown.transcript.map((line) => line.text).join(" ").slice(0, 4000) : ""
  const [result] = await db
    .select()
    .from(viralProjectResults)
    .where(and(eq(viralProjectResults.projectId, projectId), eq(viralProjectResults.platform, video.platform), eq(viralProjectResults.platformVideoId, video.platformVideoId)))
    .limit(1)
  if (result) return { title: result.caption || result.title, channelId: result.channelId, transcript }
  if (saved) return { title: saved.title ?? "", channelId: saved.channelId ?? "", transcript }
  return null
}

function sameIdeaPrompt(original: Original) {
  return [
    "A short Instagram post went viral. Write ONE Instagram search line, 2 to 6 words, that finds other creators' posts making the same idea.",
    "Name the idea itself, not this creator, not this exact caption, and no hashtags.",
    `Caption: ${original.title.slice(0, 1500)}`,
    original.transcript ? `What is said: ${original.transcript}` : "",
    'Answer as JSON: {"line": "..."}',
  ]
    .filter(Boolean)
    .join("\n")
}
