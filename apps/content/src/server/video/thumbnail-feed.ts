import { and, desc, eq, inArray, isNotNull } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { contentChannelTallies, contentChannelTallyVideos } from "@/server/content-app/schema"
import { getOwnedThumbnail } from "@/server/video/thumbnails"

/**
 * Preview among tracked channels (thumbnails.md): the newest videos of the
 * channels the thumbnail's project tracks in YT Channel Tracker, so Preview's
 * Home feed shows the thumbnail among them. Long videos for a wide thumbnail,
 * Shorts for a tall cover. Their pictures are YouTube's own (`i.ytimg.com`),
 * as the tracker keeps them. A project with no saved tallies gets none.
 */

export type FeedVideo = {
  id: string
  title: string
  pictureUrl: string
  channel: string
  views: number
  postedAt: string
}

/** How many of the channels' videos the feed shows round the thumbnail. */
export const FEED_SIZE = 11

export async function trackedFeedForThumbnail(owner: string, thumbnailId: string, database: CustomShellDb = db): Promise<FeedVideo[]> {
  const thumbnail = await getOwnedThumbnail(owner, thumbnailId, database)
  const tallies = await database
    .select({ id: contentChannelTallies.id, title: contentChannelTallies.title })
    .from(contentChannelTallies)
    .where(
      and(
        eq(contentChannelTallies.ownerId, owner),
        eq(contentChannelTallies.projectId, thumbnail.projectId),
        isNotNull(contentChannelTallies.savedAt)
      )
    )
  if (!tallies.length) return []
  const channelOf = new Map(tallies.map((tally) => [tally.id, tally.title]))
  const rows = await database
    .select({
      tallyId: contentChannelTallyVideos.tallyId,
      videoId: contentChannelTallyVideos.videoId,
      title: contentChannelTallyVideos.title,
      thumbnailUrl: contentChannelTallyVideos.thumbnailUrl,
      views: contentChannelTallyVideos.views,
      postedAt: contentChannelTallyVideos.postedAt,
    })
    .from(contentChannelTallyVideos)
    .where(
      and(
        inArray(contentChannelTallyVideos.tallyId, [...channelOf.keys()]),
        eq(contentChannelTallyVideos.kind, thumbnail.shape === "wide" ? "long" : "short")
      )
    )
    .orderBy(desc(contentChannelTallyVideos.postedAt))
    .limit(FEED_SIZE * 4)
  // Taken in turns from each channel, newest first, so one busy channel does not fill the feed.
  const byChannel = new Map<string, typeof rows>()
  for (const row of rows) byChannel.set(row.tallyId, [...(byChannel.get(row.tallyId) ?? []), row])
  const picked: typeof rows = []
  for (let round = 0; picked.length < FEED_SIZE; round += 1) {
    const before = picked.length
    for (const list of byChannel.values()) if (list[round] && picked.length < FEED_SIZE) picked.push(list[round])
    if (picked.length === before) break
  }
  return picked.map((row) => ({
    id: row.videoId,
    title: row.title,
    // YouTube's own wide picture. A Short's has its tall frame in the middle, so a tall box cropping to the
    // middle shows the Short as its shelf does.
    pictureUrl: row.thumbnailUrl ?? `https://i.ytimg.com/vi/${encodeURIComponent(row.videoId)}/mqdefault.jpg`,
    channel: channelOf.get(row.tallyId) ?? "",
    views: row.views,
    postedAt: row.postedAt.toISOString(),
  }))
}
