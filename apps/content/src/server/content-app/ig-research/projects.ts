import { and, count, countDistinct, desc, eq, inArray, max, sql } from "drizzle-orm"

import { splitKeywords } from "@/lib/viral/instagram"
import {
  VIRAL_DAY_CHOICES,
  VIRAL_KEYWORDS_MAX,
  VIRAL_PROJECT_NAME_MAX,
  VIRAL_PROJECT_NOT_FOUND,
  viralSays,
  type ViralDays,
} from "@/lib/viral/viral"
import type { ResearchRow, ResearchSettings } from "@/lib/content-app/ig-research"
import { ANALYSIS_TOPIC_MAX } from "@/lib/viral/analysis"
import { now, uuid } from "@/server/auth/security"
import { db as defaultDb, type CustomShellDb } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import { viralProjectHiddenChannels, viralProjectKeywords, viralProjectResults, viralProjects } from "@/server/viral/schema"

/**
 * IG Research's own projects (`workspace/docs/ig-research.md`; Tyler, 30 Nov
 * 2026: "add a new dashboard that list projects. The flow would be: Create
 * project > enter keywords"). Each is a `viral_projects` row of kind
 * `research`, filed under one Content project or none (Tyler: "Its own,
 * filed under a project"). Every read and write names the owner, so a
 * borrowed id finds nothing.
 */

function cleanName(value: string) {
  const cleaned = value.trim().replace(/\s+/g, " ")
  if (!cleaned) throw viralSays("A research project needs a name.")
  return cleaned.slice(0, VIRAL_PROJECT_NAME_MAX)
}

/** The Content project to file under, checked to be this person's, or null. */
async function ownedContentProject(userId: string, contentProjectId: string | null, db: CustomShellDb) {
  if (!contentProjectId) return null
  const [row] = await db
    .select({ id: promoProjects.id, name: promoProjects.name })
    .from(promoProjects)
    .where(and(eq(promoProjects.id, contentProjectId), eq(promoProjects.userId, userId)))
    .limit(1)
  if (!row) throw viralSays("That project is gone. Pick another, or No project.")
  return row
}

/** One research project of this person's, or a refusal. A Content project's own row is never one. */
export async function requireResearchProject(userId: string, projectId: string, db: CustomShellDb = defaultDb) {
  const [row] = await db
    .select()
    .from(viralProjects)
    .where(and(eq(viralProjects.id, projectId), eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "research")))
    .limit(1)
  if (!row) throw viralSays(VIRAL_PROJECT_NOT_FOUND)
  return row
}

/** Every research project, last changed first, with its keywords, finds, last search, settings and hidden creators. */
export async function listResearchProjects(userId: string, db: CustomShellDb = defaultDb): Promise<ResearchRow[]> {
  const rows = await db
    .select({ project: viralProjects, contentName: promoProjects.name })
    .from(viralProjects)
    .leftJoin(promoProjects, eq(promoProjects.id, viralProjects.contentProjectId))
    .where(and(eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "research")))
    .orderBy(desc(viralProjects.updatedAt))
  if (!rows.length) return []
  const ids = rows.map((row) => row.project.id)
  const [keywords, finds, hidden] = await Promise.all([
    db
      .select({
        projectId: viralProjectKeywords.projectId,
        keywords: count(),
        lastSearch: max(viralProjectKeywords.ranAt),
        working: sql<number>`count(*) filter (where ${viralProjectKeywords.status} in ('queued', 'searching'))`.mapWith(Number),
      })
      .from(viralProjectKeywords)
      .where(inArray(viralProjectKeywords.projectId, ids))
      .groupBy(viralProjectKeywords.projectId),
    db
      .select({
        projectId: viralProjectResults.projectId,
        found: countDistinct(viralProjectResults.platformVideoId),
        fresh: sql<number>`count(distinct ${viralProjectResults.platformVideoId}) filter (where ${viralProjectResults.isNew})`.mapWith(Number),
      })
      .from(viralProjectResults)
      .where(inArray(viralProjectResults.projectId, ids))
      .groupBy(viralProjectResults.projectId),
    db
      .select({
        projectId: viralProjectHiddenChannels.projectId,
        channelId: viralProjectHiddenChannels.channelId,
        channelName: viralProjectHiddenChannels.channelName,
      })
      .from(viralProjectHiddenChannels)
      .where(and(inArray(viralProjectHiddenChannels.projectId, ids), eq(viralProjectHiddenChannels.platform, "instagram"))),
  ])
  const keywordsOf = new Map(keywords.map((row) => [row.projectId, row]))
  const findsOf = new Map(finds.map((row) => [row.projectId, row]))
  return rows.map(({ project, contentName }) => {
    const words = keywordsOf.get(project.id)
    const found = findsOf.get(project.id)
    return {
      id: project.id,
      name: project.name,
      contentProjectId: project.contentProjectId,
      contentProjectName: contentName ?? null,
      keywords: words?.keywords ?? 0,
      found: found?.found ?? 0,
      fresh: found?.fresh ?? 0,
      lastSearch: words?.lastSearch ? new Date(words.lastSearch).toISOString() : null,
      searching: (words?.working ?? 0) > 0,
      sample: project.isSample,
      paused: Array.isArray(project.pausedSocials) && project.pausedSocials.includes("instagram"),
      coverUrl: project.coverUrl,
      updatedAt: project.updatedAt.toISOString(),
      pinned: project.pinnedAt !== null,
      topic: project.topic,
      days: project.days as ViralDays,
      minViews: project.minViews,
      minScore: project.minScore,
      spendLimitCents: project.spendLimitCents,
      hidden: hidden
        .filter((channel) => channel.projectId === project.id)
        .map(({ channelId, channelName }) => ({ platform: "instagram" as const, channelId, channelName })),
    }
  })
}

/** Pins a research project to the top of the list, or with `pinned` false unpins it. */
export async function pinResearchProject(userId: string, projectId: string, pinned: boolean, db: CustomShellDb = defaultDb) {
  await requireResearchProject(userId, projectId, db)
  await db
    .update(viralProjects)
    .set({ pinnedAt: pinned ? now() : null })
    .where(eq(viralProjects.id, projectId))
}

export type NewResearchProject = { name: string; keywords: string; contentProjectId: string | null }

/**
 * A new research project with its keywords (Tyler, 30 Nov 2026: "One window,
 * searches on Create"). Keywords are typed several at once, one a line or
 * split by commas; one that can't be a keyword refuses the whole window, so
 * nothing is half made. The caller queues the searches.
 */
export async function createResearchProject(userId: string, input: NewResearchProject, db: CustomShellDb = defaultDb): Promise<{ id: string; keywordIds: string[] }> {
  const name = cleanName(input.name)
  const { keywords, refused } = splitKeywords(input.keywords)
  if (refused.length) throw viralSays(refused[0])
  if (keywords.length > VIRAL_KEYWORDS_MAX) throw viralSays(`A research project can have at most ${VIRAL_KEYWORDS_MAX} keywords.`)
  const filed = await ownedContentProject(userId, input.contentProjectId, db)
  const at = now()
  const id = uuid()
  const keywordIds = keywords.map(() => uuid())
  await db.transaction(async (tx) => {
    await tx.insert(viralProjects).values({
      id,
      ownerId: userId,
      kind: "research",
      contentProjectId: filed?.id ?? null,
      name,
      socials: ["instagram"],
      createdAt: at,
      updatedAt: at,
    })
    if (keywords.length) {
      await tx.insert(viralProjectKeywords).values(
        keywords.map((keyword, position) => ({ id: keywordIds[position], projectId: id, keyword, position, createdAt: at }))
      )
    }
  })
  return { id, keywordIds }
}

/**
 * A research project's settings from its ⋮, each saved as it changes. Only
 * the fields given change. A changed name or project needs nothing else; a
 * paused project's daily re-check skips it.
 */
export async function saveResearchSettings(userId: string, projectId: string, settings: ResearchSettings, db: CustomShellDb = defaultDb): Promise<void> {
  await requireResearchProject(userId, projectId, db)
  const set: Partial<typeof viralProjects.$inferInsert> = {}
  if (settings.name !== undefined) set.name = cleanName(settings.name)
  if (settings.contentProjectId !== undefined) set.contentProjectId = (await ownedContentProject(userId, settings.contentProjectId, db))?.id ?? null
  if (settings.topic !== undefined) set.topic = settings.topic.trim().replace(/\s+/g, " ").slice(0, ANALYSIS_TOPIC_MAX)
  if (settings.days !== undefined) {
    if (!(VIRAL_DAY_CHOICES as readonly number[]).includes(settings.days)) throw viralSays("Pick 7, 30 or 90 days, 6 months or 1 year.")
    set.days = settings.days as ViralDays
  }
  if (settings.minViews !== undefined) set.minViews = Math.max(0, Math.round(settings.minViews))
  if (settings.minScore !== undefined) set.minScore = Math.min(100, Math.max(0, Math.round(settings.minScore)))
  if (settings.spendLimitCents !== undefined) {
    if (settings.spendLimitCents !== null && (!Number.isInteger(settings.spendLimitCents) || settings.spendLimitCents < 0)) {
      throw viralSays("The AI spend limit is a number of dollars, or empty for none.")
    }
    set.spendLimitCents = settings.spendLimitCents
  }
  if (settings.paused !== undefined) set.pausedSocials = settings.paused ? ["instagram"] : []
  await db.update(viralProjects).set({ ...set, updatedAt: now() }).where(eq(viralProjects.id, projectId))
}

/** The research project filed under a Content project, the most recently changed, or null. */
export async function researchFiledUnder(userId: string, contentProjectId: string, db: CustomShellDb = defaultDb): Promise<string | null> {
  const [row] = await db
    .select({ id: viralProjects.id })
    .from(viralProjects)
    .where(and(eq(viralProjects.ownerId, userId), eq(viralProjects.kind, "research"), eq(viralProjects.contentProjectId, contentProjectId)))
    .orderBy(desc(viralProjects.updatedAt))
    .limit(1)
  return row?.id ?? null
}

/**
 * What a research project's scripts are written for, and what Fits the topic
 * reads: the filed project's description (its own row's topic, kept on the
 * description), else the research project's own Your topic.
 */
export async function researchTopicOf(
  project: Pick<typeof viralProjects.$inferSelect, "contentProjectId" | "topic">,
  db: CustomShellDb = defaultDb
): Promise<string> {
  if (!project.contentProjectId) return project.topic
  const [home] = await db.select({ topic: viralProjects.topic }).from(viralProjects).where(eq(viralProjects.id, project.contentProjectId)).limit(1)
  return home?.topic || project.topic
}
