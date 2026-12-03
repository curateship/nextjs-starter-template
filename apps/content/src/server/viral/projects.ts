import { and, asc, count, countDistinct, desc, eq, ilike, inArray, isNotNull, isNull, or } from "drizzle-orm"

import { cleanKeyword, type ViralProjectKind } from "@/lib/viral/instagram"
import {
  VIRAL_KEYWORDS_MAX,
  VIRAL_PROJECT_NOT_FOUND,
  viralSays,
  type ViralDays,
  type ViralProjectItem,
} from "@/lib/viral/viral"
import { savedViewScreen } from "@/lib/saved-views"
import { VIRAL_SAVED_VIEW_KIND } from "@/lib/viral/viral-saved-views"
import { projectPageBody } from "@/lib/viral/project-page"
import { readCoverImages } from "@/lib/notes/page-cover"
import { readSocials } from "@/lib/viral/socials"
import { now, uuid } from "@/server/auth/security"
import { db } from "@/server/db"
import { promoProjects } from "@/server/social/schema"
import {
  viralVaultItems,
  viralProjectHiddenChannels,
  viralProjectKeywords,
  viralProjectResults,
  viralProjects,
  type ViralProjectRow,
} from "@/server/viral/schema"
import { deleteSavedViewsFor } from "@/server/saved-views"
import { isUniqueViolation } from "@/server/video/unique-violation"
import { addSampleLibrary } from "@/server/viral/sample-library"

/**
 * Research's projects (`workspace/docs/ig-research.md`): IG Research's own,
 * kind `research`, with their keywords, and each Content project's own row,
 * kind `home`, which holds its Vault ideas and hooks.
 *
 * Every read and write names the owner, so a borrowed id finds nothing rather
 * than somebody else's project. Searching lives in `project-search.ts`; this
 * file is the list, the settings and the keywords themselves.
 */

export async function requireOwnedViralProject(
  ownerId: string,
  projectId: string
): Promise<ViralProjectRow> {
  const [row] = await db
    .select()
    .from(viralProjects)
    .where(
      and(
        eq(viralProjects.id, projectId),
        eq(viralProjects.ownerId, ownerId)
      )
    )
    .limit(1)
  if (!row) throw viralSays(VIRAL_PROJECT_NOT_FOUND)
  return row
}

export type ViralProjectListFilter = {
  search?: string
  archived: boolean
  /** A Content project's own rows, or IG Research's projects. */
  kind: ViralProjectKind
}

export async function listViralProjects(
  ownerId: string,
  filter: ViralProjectListFilter
): Promise<ViralProjectItem[]> {
  const conditions = [
    eq(viralProjects.ownerId, ownerId),
    eq(viralProjects.kind, filter.kind),
    filter.archived
      ? isNotNull(viralProjects.archivedAt)
      : isNull(viralProjects.archivedAt),
  ]
  const search = filter.search?.trim()
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, (match) => `\\${match}`)}%`
    conditions.push(
      or(
        ilike(viralProjects.name, pattern),
        ilike(viralProjects.description, pattern)
      )!
    )
  }

  const rows = await db
    .select()
    .from(viralProjects)
    .where(and(...conditions))
    .orderBy(desc(viralProjects.updatedAt))
  return serializeProjects(rows)
}

export async function getViralProjectItem(
  ownerId: string,
  projectId: string
): Promise<ViralProjectItem> {
  const row = await requireOwnedViralProject(ownerId, projectId)
  const [item] = await serializeProjects([row])
  return item
}

/** Each project with its keywords, its video count and whether it is searching. */
async function serializeProjects(
  rows: ViralProjectRow[]
): Promise<ViralProjectItem[]> {
  if (!rows.length) return []
  const ids = rows.map((row) => row.id)
  const filedIds = [...new Set(rows.flatMap((row) => (row.contentProjectId ? [row.contentProjectId] : [])))]
  const [keywordRows, counts, vaultCounts, filed] = await Promise.all([
    db
      .select({
        projectId: viralProjectKeywords.projectId,
        keyword: viralProjectKeywords.keyword,
        status: viralProjectKeywords.status,
      })
      .from(viralProjectKeywords)
      .where(inArray(viralProjectKeywords.projectId, ids))
      .orderBy(
        asc(viralProjectKeywords.position),
        asc(viralProjectKeywords.createdAt)
      ),
    db
      .select({
        projectId: viralProjectResults.projectId,
        videos: countDistinct(viralProjectResults.platformVideoId),
      })
      .from(viralProjectResults)
      .where(inArray(viralProjectResults.projectId, ids))
      .groupBy(viralProjectResults.projectId),
    db
      .select({ projectId: viralVaultItems.projectId, items: count() })
      .from(viralVaultItems)
      .where(inArray(viralVaultItems.projectId, ids))
      .groupBy(viralVaultItems.projectId),
    // A research project's filed project: its name, and its description's words as the topic scripts are written for.
    filedIds.length
      ? db
          .select({ id: promoProjects.id, name: promoProjects.name, topic: viralProjects.topic })
          .from(promoProjects)
          .leftJoin(viralProjects, eq(viralProjects.id, promoProjects.id))
          .where(inArray(promoProjects.id, filedIds))
      : Promise.resolve([]),
  ])
  const filedById = new Map(filed.map((row) => [row.id, row]))
  const videoCounts = new Map(counts.map((row) => [row.projectId, row.videos]))
  const vaultByProject = new Map(vaultCounts.map((row) => [row.projectId, row.items]))

  return rows.map((row) => {
    const keywords = keywordRows.filter((one) => one.projectId === row.id)
    const home = row.contentProjectId ? filedById.get(row.contentProjectId) : undefined
    return {
      id: row.id,
      kind: row.kind,
      content_project_id: row.contentProjectId,
      content_project_name: home?.name ?? null,
      name: row.name,
      description: row.description,
      notes: JSON.stringify(projectPageBody(row.notes)),
      notes_locked: row.notesLocked,
      // Filed under a project, scripts are written for its description (`ig-research.md`).
      topic: home?.topic || row.topic,
      socials: readSocials(row.socials),
      paused_socials: readSocials(row.pausedSocials),
      vault_count: vaultByProject.get(row.id) ?? 0,
      folder_id: row.folderId,
      keywords: keywords.map((one) => one.keyword),
      days: row.days as ViralDays,
      min_views: row.minViews,
      min_score: row.minScore,
      pinned: row.pinnedAt !== null,
      archived: row.archivedAt !== null,
      sample: row.isSample,
      cover_url: row.coverUrl,
      cover_chosen: row.coverChosen,
      cover_images: readCoverImages(row.coverImages),
      result_count: videoCounts.get(row.id) ?? 0,
      units_spent: row.unitsSpent,
      spend_limit_cents: row.spendLimitCents,
      updated_at: row.updatedAt.toISOString(),
      searching: keywords.some(
        (one) => one.status === "queued" || one.status === "searching"
      ),
    }
  })
}

/** A keyword added to an existing project, at the end of its list. */
export async function addViralKeyword(
  ownerId: string,
  projectId: string,
  value: string
): Promise<string> {
  const project = await requireOwnedViralProject(ownerId, projectId)
  if (project.kind !== "research") throw viralSays("Keywords belong to IG Research's projects, in the Research block.")
  if (project.isSample) throw viralSays("This is a sample, so nothing is added to it. Make your own research project.")
  const cleaned = cleanKeyword(value)
  if ("refused" in cleaned) throw viralSays(cleaned.refused)
  const keyword = cleaned.keyword
  const existing = await db
    .select({ position: viralProjectKeywords.position })
    .from(viralProjectKeywords)
    .where(eq(viralProjectKeywords.projectId, projectId))
  if (existing.length >= VIRAL_KEYWORDS_MAX) {
    throw viralSays(`A research project can have at most ${VIRAL_KEYWORDS_MAX} keywords, hashtags and creators.`)
  }

  const id = uuid()
  try {
    await db.insert(viralProjectKeywords).values({
      id,
      projectId,
      keyword,
      position: Math.max(-1, ...existing.map((row) => row.position)) + 1,
      createdAt: now(),
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw viralSays(`"${keyword}" is already one of this project's keywords.`)
    }
    throw error
  }
  await touchProject(projectId)
  return id
}

/**
 * Takes a keyword off its project. Its results go with it through the
 * foreign key, so a video only it found leaves the grid and a video another
 * keyword also found stays.
 */
export async function removeViralKeyword(
  ownerId: string,
  keywordId: string
): Promise<void> {
  const keyword = await requireOwnedKeyword(ownerId, keywordId)
  await db
    .delete(viralProjectKeywords)
    .where(eq(viralProjectKeywords.id, keyword.id))
  await touchProject(keyword.projectId)
}

export async function requireOwnedKeyword(ownerId: string, keywordId: string) {
  const [row] = await db
    .select({
      id: viralProjectKeywords.id,
      projectId: viralProjectKeywords.projectId,
      keyword: viralProjectKeywords.keyword,
    })
    .from(viralProjectKeywords)
    .innerJoin(
      viralProjects,
      eq(viralProjects.id, viralProjectKeywords.projectId)
    )
    .where(
      and(
        eq(viralProjectKeywords.id, keywordId),
        eq(viralProjects.ownerId, ownerId)
      )
    )
  if (!row) throw viralSays("That keyword is no longer on the project.")
  return row
}

export async function touchProject(projectId: string) {
  await db
    .update(viralProjects)
    .set({ updatedAt: now() })
    .where(eq(viralProjects.id, projectId))
}

/**
 * Deletes projects. Their keywords, results, hidden channels and vault items
 * go through the foreign keys, and their saved views are deleted here. A
 * vault item's file and cover are then deleted once nothing else uses them,
 * the same as deleting the item.
 */
export async function deleteViralProjects(
  ownerId: string,
  projectIds: string[]
): Promise<string[]> {
  const owned = await ownedIds(ownerId, projectIds)
  if (!owned.length) return []
  const vaultFiles = await db
    .select({ mediaId: viralVaultItems.mediaId, thumbnailStoragePath: viralVaultItems.thumbnailStoragePath })
    .from(viralVaultItems)
    .where(inArray(viralVaultItems.projectId, owned))
  await db
    .delete(viralProjects)
    .where(inArray(viralProjects.id, owned))
  // Imported here: the vault reads projects, so a top-level import would loop.
  const { discardVaultFiles } = await import("@/server/viral/vault")
  await discardVaultFiles(ownerId, vaultFiles)
  // The shell's saved views can't cascade from a project, so they go here.
  await deleteSavedViewsFor({
    screens: owned.map((id) => savedViewScreen(VIRAL_SAVED_VIEW_KIND, id)),
  })
  return owned
}

async function ownedIds(ownerId: string, projectIds: string[]) {
  if (!projectIds.length) return []
  const rows = await db
    .select({ id: viralProjects.id })
    .from(viralProjects)
    .where(
      and(
        eq(viralProjects.ownerId, ownerId),
        inArray(viralProjects.id, projectIds)
      )
    )
  return rows.map((row) => row.id)
}

// ------------------------------------------------------------ Hidden -----

export async function hideViralChannels(
  ownerId: string,
  projectId: string,
  channels: { platform: string; channelId: string; channelName: string }[]
) {
  await requireOwnedViralProject(ownerId, projectId)
  if (!channels.length) return
  const at = now()
  await db
    .insert(viralProjectHiddenChannels)
    .values(channels.map((channel) => ({ ...channel, projectId, createdAt: at })))
    .onConflictDoNothing()
}

export async function unhideViralChannel(
  ownerId: string,
  projectId: string,
  channel: { platform: string; channelId: string }
) {
  await requireOwnedViralProject(ownerId, projectId)
  await db
    .delete(viralProjectHiddenChannels)
    .where(
      and(
        eq(viralProjectHiddenChannels.projectId, projectId),
        eq(viralProjectHiddenChannels.platform, channel.platform),
        eq(viralProjectHiddenChannels.channelId, channel.channelId)
      )
    )
}

// ------------------------------------------------------------ Sample -----

/**
 * The sample Content project's own row (`workspace/docs/content-app.md`, "The
 * sample project"): its name, description, cover and the sample saved format
 * on the Viral row's Formats. Its finds are IG Research's sample research
 * project, filed under it (`content-app/ig-research/sample.ts`), and its Vault
 * idea comes with that. Nothing outside the app is asked.
 */
export async function createSampleHome(ownerId: string): Promise<string> {
  const at = now()
  const projectId = uuid()
  await db.transaction(async (tx) => {
    await tx.insert(viralProjects).values({
      id: projectId,
      ownerId,
      name: "Sample: desk workouts",
      description:
        "A made-up niche to try the screen with: short workouts and stretches for people who sit at a desk all day.",
      topic: SAMPLE_TOPIC,
      coverUrl: SAMPLE_COVER_URL,
      coverChosen: true,
      isSample: true,
      createdAt: at,
      updatedAt: at,
    })
    // A saved format, for the Viral row's Formats.
    await addSampleLibrary(tx, ownerId, at)
  })
  return projectId
}

/** The sample project's cover: a stretch at sunset, from Unsplash. */
export const SAMPLE_COVER_URL = "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=1200&q=80"

/** What the sample's research writes for, the same niche as its name and description. */
const SAMPLE_TOPIC = "short workouts and stretches for people who sit at a desk all day"
