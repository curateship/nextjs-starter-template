import { and, asc, desc, eq, inArray } from "drizzle-orm"

import { isCreatorPlatform } from "@/lib/viral/creators"
import {
  type ViralKeyword,
  type ViralKeywordStatus,
  type ViralProjectScreen,
  type ViralVideo,
} from "@/lib/viral/viral"
import { hookLine } from "@/lib/viral/viral-breakdown"
import { outlierFor } from "@/lib/viral/outlier"
import { NO_GROWTH, type ViralGrowth } from "@/lib/viral/rising"
import { scoreViralVideo } from "@/lib/viral/viral-score"
import { db } from "@/server/db"
import { getPublicMediaUrl } from "@/server/media/storage"
import {
  viralChannelUsual,
  viralVaultItems,
  viralAnalyses,
  viralProjectHiddenChannels,
  viralProjectKeywords,
  viralProjectLinks,
  viralProjectResults,
  viralVideos,
  type ViralProjectResultRow,
} from "@/server/viral/schema"
import { readStoredBreakdown } from "@/server/viral/analysis"
import {
  getViralProjectItem,
  requireOwnedViralProject,
} from "@/server/viral/projects"
import { seenKeys } from "@/server/viral/seen"
import { growthByKey } from "@/server/viral/view-history"

/**
 * Everything one Viral project's screen shows, read in one go.
 *
 * Nothing here calls YouTube. The results are what each keyword's last
 * search saved, plus the videos pasted in by their links. Every score is
 * worked out on this read and never stored, so it moves as a video ages.
 * Hidden channels are taken out here, so the browser never sees them.
 */

export async function loadViralProjectScreen(
  ownerId: string,
  projectId: string
): Promise<ViralProjectScreen> {
  const row = await requireOwnedViralProject(ownerId, projectId)
  const [project, keywordRows, resultRows, hidden, pastedRows] =
    await Promise.all([
      getViralProjectItem(ownerId, projectId),
      db
        .select()
        .from(viralProjectKeywords)
        .where(eq(viralProjectKeywords.projectId, projectId))
        .orderBy(
          asc(viralProjectKeywords.position),
          asc(viralProjectKeywords.createdAt)
        ),
      db
        .select()
        .from(viralProjectResults)
        .where(eq(viralProjectResults.projectId, projectId)),
      db
        .select()
        .from(viralProjectHiddenChannels)
        .where(eq(viralProjectHiddenChannels.projectId, projectId)),
      db
        .select({ video: viralVideos })
        .from(viralProjectLinks)
        .innerJoin(
          viralVideos,
          eq(viralVideos.id, viralProjectLinks.savedVideoId)
        )
        .where(
          and(
            eq(viralProjectLinks.projectId, projectId),
            eq(viralVideos.ownerId, ownerId)
          )
        )
        .orderBy(desc(viralProjectLinks.createdAt)),
    ])

  const hiddenKeys = new Set(
    hidden.map((channel) => `${channel.platform}:${channel.channelId}`)
  )
  const keywordNames = new Map(keywordRows.map((one) => [one.id, one.keyword]))
  const visibleResults = resultRows.filter(
    (result) => !hiddenKeys.has(`${result.platform}:${result.channelId}`)
  )

  const searched = mergeResults(visibleResults, keywordNames, row.isSample)
  const pasted = (
    await Promise.all(pastedRows.map(({ video }) => pastedVideo(video)))
  ).filter(
    (video): video is UnscoredVideo =>
      video !== null && !hiddenKeys.has(`${video.platform}:${video.channelId}`)
  )

  // A pasted video that a keyword also found is one card, the search's, which knows its keywords.
  const seen = new Set<string>()
  const unscored = [...searched, ...pasted].filter((video) => {
    const key = `${video.platform}:${video.platformVideoId}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  const recentViews = await recentViewsByChannel(ownerId, unscored)
  // A research project's ideas are kept in the Vault of the Content project it is filed under (`ig-research.md`).
  const videos = await scoreVideos(ownerId, unscored, new Date(), row.contentProjectId ?? projectId, recentViews)

  const keywords: ViralKeyword[] = keywordRows.map((keyword) => {
    const mine = visibleResults.filter((result) => result.keywordId === keyword.id)
    return {
      id: keyword.id,
      keyword: keyword.keyword,
      status: keyword.status as ViralKeywordStatus,
      error: keyword.error,
      ran_at: keyword.ranAt?.toISOString() ?? null,
      units_spent: keyword.unitsSpent,
      new_count: mine.filter((result) => result.isNew).length,
      result_count: mine.length,
    }
  })

  return {
    project,
    keywords,
    videos,
    hidden: hidden.flatMap((channel) =>
      isCreatorPlatform(channel.platform)
        ? [
            {
              platform: channel.platform,
              channelId: channel.channelId,
              channelName: channel.channelName,
            },
          ]
        : []
    ),
  }
}

export type UnscoredVideo = Omit<
  ViralVideo,
  "key" | "score" | "savedVideoId" | "savedStatus" | "hook" | "outlier" | "vaultItemId" | "analysed" | "seen" | "growth"
>

/**
 * A pasted video, drawn from its saved row. Until the download lands the row
 * knows only its link, so the title is the link and the figures are blank.
 */
export async function pastedVideo(
  row: typeof viralVideos.$inferSelect
): Promise<UnscoredVideo | null> {
  if (!isCreatorPlatform(row.platform)) return null
  return {
    platform: row.platform,
    platformVideoId: row.platformVideoId,
    url: row.sourceUrl,
    title: row.title ?? row.sourceUrl,
    channelId: row.channelId ?? "",
    channelName: row.channelName ?? "",
    subscribers: row.subscribers,
    views: row.views,
    likes: row.likes,
    comments: row.comments,
    postedAt: row.postedAt?.toISOString() ?? null,
    durationSeconds: row.durationSeconds,
    thumbnailUrl: row.thumbnailStoragePath
      ? await getPublicMediaUrl(row.thumbnailStoragePath)
      : null,
    keywords: [],
    isNew: false,
    topicMatch: null,
    source: "link",
    sample: false,
    kind: "reel",
    slides: [],
    caption: row.title ?? "",
    sound: null,
  }
}

/**
 * One entry per video. Two keywords finding the same video is one card that
 * names both keywords, carries the newer numbers, and is new if either
 * search found it new.
 */
function mergeResults(
  rows: ViralProjectResultRow[],
  keywordNames: Map<string, string>,
  sample: boolean
): UnscoredVideo[] {
  const byVideo = new Map<string, UnscoredVideo>()
  for (const row of rows) {
    if (!isCreatorPlatform(row.platform)) continue
    const key = `${row.platform}:${row.platformVideoId}`
    const keyword = keywordNames.get(row.keywordId)
    const seen = byVideo.get(key)
    if (seen) {
      if (keyword && !seen.keywords.includes(keyword)) seen.keywords.push(keyword)
      seen.isNew = seen.isNew || row.isNew
      seen.topicMatch = seen.topicMatch ?? row.topicMatch
      if ((row.views ?? 0) > (seen.views ?? 0)) {
        seen.views = row.views
        seen.likes = row.likes
        seen.comments = row.comments
      }
      continue
    }
    byVideo.set(key, { ...unscoredFromRow(row, sample), keywords: keyword ? [keyword] : [] })
  }
  return [...byVideo.values()]
}

/** One saved find as the screen draws it, before its score: a reel or a carousel with its caption and sound. */
export function unscoredFromRow(row: ViralProjectResultRow, sample: boolean): UnscoredVideo {
  return {
    platform: row.platform as UnscoredVideo["platform"],
    platformVideoId: row.platformVideoId,
    url: row.url,
    title: row.title,
    channelId: row.channelId,
    channelName: row.channelName,
    subscribers: row.subscribers,
    views: row.views,
    likes: row.likes,
    comments: row.comments,
    postedAt: row.postedAt?.toISOString() ?? null,
    durationSeconds: row.durationSeconds,
    thumbnailUrl: row.thumbnailUrl,
    keywords: [],
    isNew: row.isNew,
    topicMatch: row.topicMatch,
    source: "search",
    sample,
    kind: row.kind,
    slides: row.slides,
    caption: row.caption,
    sound:
      row.soundId || row.soundOriginal
        ? { id: row.soundId, name: row.soundName, artist: row.soundArtist, original: row.soundOriginal }
        : null,
  }
}

/**
 * Each channel's recent uploads' views, for the Outlier figure: the YouTube
 * figures kept in `viral_channel_usual`.
 */
async function recentViewsByChannel(ownerId: string, videos: UnscoredVideo[]) {
  const byChannel = new Map<string, Record<string, number>>()
  const channelIds = [...new Set(videos.map((video) => video.channelId).filter(Boolean))]
  if (!channelIds.length) return byChannel
  const kept = await db
    .select({
      platform: viralChannelUsual.platform,
      channelId: viralChannelUsual.channelId,
      recentViews: viralChannelUsual.recentViews,
    })
    .from(viralChannelUsual)
    .where(and(eq(viralChannelUsual.ownerId, ownerId), inArray(viralChannelUsual.channelId, channelIds)))
  for (const row of kept) byChannel.set(`${row.platform}:${row.channelId}`, row.recentViews)
  return byChannel
}

/** Which of these videos are in the project's vault, by `platform:platformVideoId`. */
async function vaultItemsByKey(ownerId: string, projectId: string) {
  const rows = await db
    .select({ id: viralVaultItems.id, platform: viralVaultItems.platform, platformVideoId: viralVaultItems.platformVideoId })
    .from(viralVaultItems)
    .where(and(eq(viralVaultItems.ownerId, ownerId), eq(viralVaultItems.projectId, projectId), eq(viralVaultItems.kind, "video")))
  return new Map(rows.map((row) => [`${row.platform}:${row.platformVideoId}`, row.id]))
}

/**
 * Adds the score, the Outlier figure, the saved copy, the vault item and the
 * hook's words to each video. A video this person has already had broken
 * down scores its breakdown part; every other one scores 0 there and says
 * the breakdown is missing.
 */
export async function scoreVideos(
  ownerId: string,
  videos: UnscoredVideo[],
  at: Date = new Date(),
  projectId: string | null = null,
  /** Each channel's recent views, when the caller has already read them. */
  knownRecentViews?: Map<string, Record<string, number>>
): Promise<ViralVideo[]> {
  const [recentViews, vault, seen, growth] = await Promise.all([
    knownRecentViews ?? recentViewsByChannel(ownerId, videos),
    projectId ? vaultItemsByKey(ownerId, projectId) : Promise.resolve(new Map<string, string>()),
    seenKeys(ownerId, videos),
    growthByKey(videos, at),
  ])
  const byPlatform = new Map<string, string[]>()
  for (const video of videos) {
    const ids = byPlatform.get(video.platform) ?? []
    ids.push(video.platformVideoId)
    byPlatform.set(video.platform, ids)
  }
  const saved = (
    await Promise.all(
      [...byPlatform].map(([platform, ids]) =>
        db
          .select({
            id: viralVideos.id,
            platform: viralVideos.platform,
            platformVideoId: viralVideos.platformVideoId,
            status: viralVideos.status,
            breakdown: viralVideos.breakdown,
          })
          .from(viralVideos)
          .where(
            and(
              eq(viralVideos.ownerId, ownerId),
              eq(viralVideos.platform, platform),
              inArray(viralVideos.platformVideoId, ids)
            )
          )
      )
    )
  ).flat()
  const savedByKey = new Map(
    saved.map((row) => [`${row.platform}:${row.platformVideoId}`, row])
  )
  // Which saved copies have an analysis written, for the Analysed tab.
  const analysedIds = saved.length
    ? new Set(
        (
          await db
            .selectDistinct({ id: viralAnalyses.savedVideoId })
            .from(viralAnalyses)
            .where(and(eq(viralAnalyses.ownerId, ownerId), inArray(viralAnalyses.savedVideoId, saved.map((row) => row.id))))
        ).map((row) => row.id)
      )
    : new Set<string>()

  return videos.map((video) => {
    const key = `${video.platform}:${video.platformVideoId}`
    const copy = savedByKey.get(key)
    const breakdown =
      copy?.status === "ready" ? readStoredBreakdown(copy.breakdown) : null
    return {
      ...video,
      key,
      savedVideoId: copy?.id ?? null,
      savedStatus: copy?.status ?? null,
      hook: breakdown ? hookLine(breakdown) : null,
      outlier: outlierFor(video, recentViews.get(`${video.platform}:${video.channelId}`)),
      vaultItemId: vault.get(key) ?? null,
      analysed: copy ? analysedIds.has(copy.id) : false,
      seen: seen.has(key),
      growth: video.sample ? sampleGrowth(video) : (growth.get(key) ?? NO_GROWTH),
      score: scoreViralVideo({
        views: video.views,
        likes: video.likes,
        comments: video.comments,
        postedAt: video.postedAt,
        followers: video.subscribers,
        breakdown,
        now: at,
      }),
    }
  })
}

// The sample project's made-up videos have no daily figures, so they get
// made-up ones, enough for Rising to show something. Nothing is stored and
// nothing is asked.

function sampleNumber(platformVideoId: string) {
  return Number(/\d+/.exec(platformVideoId)?.[0] ?? 0)
}

function sampleGrowth(video: UnscoredVideo): ViralGrowth {
  const n = sampleNumber(video.platformVideoId)
  if (n % 4 !== 2 || video.views === null) return { times: 1.1, gained: Math.round((video.views ?? 0) / 11) }
  const times = n === 2 ? 3.2 : 2.4
  return { times, gained: Math.round(video.views - video.views / times) }
}
