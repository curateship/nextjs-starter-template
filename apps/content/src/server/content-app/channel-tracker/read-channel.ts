import type { ChannelLookup } from "@/lib/content-app/channel-tracker/channel-input"
import { countTimestamps, type VideoEffortFacts } from "@/lib/content-app/channel-tracker/effort"
import type { TallyVideo, VideoKind } from "@/lib/content-app/channel-tracker/tally"
import { SHORT_MAX_SECONDS, viralSays } from "@/lib/viral/viral"
import { callYoutube, countAt, httpsOnly, itemsOf, parseIsoDuration, stringAt, type YoutubeResource } from "@/server/viral/youtube"

/**
 * Reading one YouTube channel for YT Channel Tracker (`workspace/docs/tools.md`,
 * Parts 2, 4 and 5). Every call is one unit of the day's 10,000:
 *
 * - **Finding the channel:** 1 unit, and 1 more when a video link was pasted.
 * - **Its uploads:** 1 unit for each 50 videos, newest first.
 * - **Its Shorts and its live streams:** YouTube keeps a list of each channel's
 *   Shorts and of its streams beside the uploads, named like the uploads list
 *   with "UUSH" and "UULV" in place of "UU". Reading them puts every video on
 *   the side YouTube itself puts it on: 1 unit for each 50 of each.
 * - **The videos' numbers:** 1 unit for each 50 videos.
 *
 * A 500-video channel with no streams costs about 1 + 10 + 2 + 10 = 23 units.
 *
 * YouTube does not document those two lists. When a channel's Shorts list is
 * missing, its long-videos list ("UULF") is asked for once: if that one is
 * there, the channel has no Shorts; if neither is, the split falls back to
 * length, 3 minutes or less being a Short, and the tally says so.
 */

/** The most videos one tally reads, newest first; a bigger channel says only the newest were counted. */
export const TALLY_VIDEO_CAP = 5_000

/** How many 50-video batches of numbers are asked for at once. */
const PARALLEL_BATCHES = 5

export type ChannelFound = {
  channelId: string
  title: string
  handle: string | null
  avatarUrl: string | null
  subscribers: number | null
  /** How many videos YouTube says the channel has. */
  videoCount: number | null
}

export type ChannelRead = {
  videos: TallyVideo[]
  /** True when the channel has more than `TALLY_VIDEO_CAP` uploads and only the newest were read. */
  capped: boolean
  /** False when Get new videos stopped at a video the tally already has, so older ones were not read. */
  whole: boolean
  split: "lists" | "length"
  units: number
}

type Fetch = typeof fetch

/** A list YouTube answered "not found" for, as against a real failure. */
function isNotFound(error: unknown) {
  const reasons = (error as { reasons?: unknown }).reasons
  return Array.isArray(reasons) && (reasons.includes("playlistNotFound") || reasons.includes("notFound"))
}

/** The units a read has spent so far, which the caller can record even when the read fails halfway. */
export type UnitsSpent = { units: number }

/** Calls YouTube, counting each call on `spent`. */
type Caller = { readonly units: number; call: (resource: YoutubeResource, params: URLSearchParams) => Promise<Record<string, unknown>> }

function caller(apiKey: string, fetchFn: Fetch, spent: UnitsSpent = { units: 0 }): Caller {
  return {
    get units() {
      return spent.units
    },
    call(resource, params) {
      spent.units += 1
      return callYoutube(fetchFn, apiKey, resource, params)
    },
  }
}

/**
 * The channel a pasted link names, with what the box needs to say before the
 * videos are read. Null when YouTube has no such channel. Answers the units
 * spent either way.
 */
export async function findChannel(lookup: ChannelLookup, apiKey: string, fetchFn: Fetch = fetch): Promise<{ channel: ChannelFound | null; units: number }> {
  const youtube = caller(apiKey, fetchFn)
  let channelLookup: Exclude<ChannelLookup, { videoId: string }>
  if ("videoId" in lookup) {
    const video = await youtube.call("videos", new URLSearchParams({ part: "snippet", id: lookup.videoId }))
    const channelId = stringAt(itemsOf(video)[0] ?? {}, ["snippet", "channelId"])
    if (!channelId) return { channel: null, units: youtube.units }
    channelLookup = { channelId }
  } else channelLookup = lookup

  const params = new URLSearchParams({ part: "snippet,statistics" })
  if ("channelId" in channelLookup) params.set("id", channelLookup.channelId)
  else if ("username" in channelLookup) params.set("forUsername", channelLookup.username)
  else params.set("forHandle", `@${channelLookup.handle}`)
  const [item] = itemsOf(await youtube.call("channels", params))
  const channelId = item ? stringAt(item, ["id"]) : undefined
  if (!item || !channelId) return { channel: null, units: youtube.units }
  const hidden = item.statistics && (item.statistics as Record<string, unknown>).hiddenSubscriberCount === true
  return {
    channel: {
      channelId,
      title: (stringAt(item, ["snippet", "title"]) ?? "Untitled channel").slice(0, 200),
      handle: stringAt(item, ["snippet", "customUrl"])?.replace(/^@/, "").slice(0, 100) ?? null,
      avatarUrl:
        httpsOnly(stringAt(item, ["snippet", "thumbnails", "high", "url"])) ??
        httpsOnly(stringAt(item, ["snippet", "thumbnails", "default", "url"])) ??
        null,
      subscribers: hidden ? null : countAt(item, ["statistics", "subscriberCount"]),
      videoCount: countAt(item, ["statistics", "videoCount"]),
    },
    units: youtube.units,
  }
}

/**
 * The most a read of a channel this size can cost, so a read is refused
 * before it starts rather than running out halfway: its uploads, its Shorts
 * and its streams at worst all as long as its uploads, its numbers, and the
 * one look for its long-videos list.
 */
export function unitsToRead(videoCount: number | null): number {
  const pages = Math.max(1, Math.ceil(Math.min(videoCount ?? TALLY_VIDEO_CAP, TALLY_VIDEO_CAP) / 50))
  return pages * 4 + 1
}

/**
 * Every video id of one of the channel's lists, newest first, or null when
 * YouTube has no such list. With `known`, the list stops after the first page
 * of 50 holding one of those videos (`metKnown`).
 */
async function listIds(
  youtube: Caller,
  playlistId: string,
  cap: number,
  known: ReadonlySet<string> = new Set()
): Promise<{ ids: string[]; more: boolean; metKnown: boolean } | null> {
  const ids: string[] = []
  let pageToken: string | undefined
  let metKnown = false
  do {
    const params = new URLSearchParams({ part: "contentDetails", playlistId, maxResults: "50" })
    if (pageToken) params.set("pageToken", pageToken)
    let page: Record<string, unknown>
    try {
      page = await youtube.call("playlistItems", params)
    } catch (error) {
      if (!ids.length && isNotFound(error)) return null
      throw error
    }
    for (const item of itemsOf(page)) {
      const id = stringAt(item, ["contentDetails", "videoId"])
      if (!id) continue
      ids.push(id)
      if (known.has(id)) metKnown = true
    }
    pageToken = typeof page.nextPageToken === "string" ? page.nextPageToken : undefined
  } while (pageToken && ids.length < cap && !metKnown)
  return { ids: ids.slice(0, cap), more: Boolean(pageToken) || ids.length > cap, metKnown }
}

/** One of the channel's lists by its two-letter mark: "UU" uploads, "UUSH" Shorts, "UULV" streams, "UULF" long videos. */
function listOf(channelId: string, mark: "UU" | "UUSH" | "UULV" | "UULF") {
  return `${mark}${channelId.slice(2)}`
}

/**
 * Reads every video of the channel, newest first up to `TALLY_VIDEO_CAP`,
 * each on its side. With `known` (Run again → Get new videos), each list stops
 * at its first page of 50 holding a video the tally has, so a week's run reads
 * the new videos and refreshes the newest 50, not the whole channel.
 */
export async function readChannelVideos(
  channelId: string,
  apiKey: string,
  fetchFn: Fetch = fetch,
  spent?: UnitsSpent,
  known: ReadonlySet<string> = new Set()
): Promise<ChannelRead> {
  if (!channelId.startsWith("UC")) throw viralSays("That is not a YouTube channel id.")
  const youtube = caller(apiKey, fetchFn, spent)
  const uploads = await listIds(youtube, listOf(channelId, "UU"), TALLY_VIDEO_CAP, known)
  if (!uploads || !uploads.ids.length) return { videos: [], capped: false, whole: true, split: "lists", units: youtube.units }

  // A new Short or stream is among the newest of its own list, so these stop where the uploads did.
  const shorts = await listIds(youtube, listOf(channelId, "UUSH"), TALLY_VIDEO_CAP, known)
  const streams = await listIds(youtube, listOf(channelId, "UULV"), TALLY_VIDEO_CAP, known)
  // No Shorts list: the long-videos list being there says the channel has no Shorts; neither says nothing.
  const split: ChannelRead["split"] = shorts ? "lists" : (await listIds(youtube, listOf(channelId, "UULF"), 1)) ? "lists" : "length"
  const shortIds = new Set(shorts?.ids ?? [])
  const streamIds = new Set(streams?.ids ?? [])
  const kindOf = (id: string, durationSeconds: number): VideoKind => {
    if (streamIds.has(id)) return "stream"
    if (split === "lists") return shortIds.has(id) ? "short" : "long"
    return durationSeconds <= SHORT_MAX_SECONDS ? "short" : "long"
  }

  const batches: string[][] = []
  for (let at = 0; at < uploads.ids.length; at += 50) batches.push(uploads.ids.slice(at, at + 50))
  const videos: TallyVideo[] = []
  for (let at = 0; at < batches.length; at += PARALLEL_BATCHES) {
    const answers = await Promise.all(
      batches
        .slice(at, at + PARALLEL_BATCHES)
        .map((ids) => youtube.call("videos", new URLSearchParams({ part: "snippet,contentDetails,statistics", id: ids.join(",") })))
    )
    for (const answer of answers) {
      for (const item of itemsOf(answer)) {
        const id = stringAt(item, ["id"])
        const postedAt = stringAt(item, ["snippet", "publishedAt"])
        if (!id || !postedAt || Number.isNaN(Date.parse(postedAt))) continue
        const durationSeconds = parseIsoDuration(stringAt(item, ["contentDetails", "duration"])) ?? 0
        videos.push({
          id,
          title: (stringAt(item, ["snippet", "title"]) ?? "Untitled").slice(0, 300),
          thumbnailUrl:
            httpsOnly(stringAt(item, ["snippet", "thumbnails", "medium", "url"])) ??
            httpsOnly(stringAt(item, ["snippet", "thumbnails", "high", "url"])) ??
            httpsOnly(stringAt(item, ["snippet", "thumbnails", "default", "url"])) ??
            null,
          kind: kindOf(id, durationSeconds),
          durationSeconds,
          views: countAt(item, ["statistics", "viewCount"]) ?? 0,
          likes: countAt(item, ["statistics", "likeCount"]),
          comments: countAt(item, ["statistics", "commentCount"]),
          ...effortOfItem(item),
          roughDate: false,
          monthKnown: true,
          postedAt: new Date(postedAt).toISOString(),
        })
      }
    }
  }
  return { videos, capped: uploads.more && !uploads.metKnown, whole: !uploads.metKnown, split, units: youtube.units }
}

/**
 * What a read with the key knows of a video's effort, at no extra units
 * (`effort.ts`): its timestamps, from the description the read already asks
 * for, and whether the channel uploaded subtitles at all. YouTube's
 * `contentDetails.caption` is "true" only for subtitles a person uploaded,
 * never its automatic ones. With none, the subtitle facts are known (0); with
 * some, their lines and languages wait for a full read without the key, since
 * only a video's owner may download its subtitle file through the key.
 */
export function effortOfItem(item: Record<string, unknown>): VideoEffortFacts {
  const description = stringAt(item, ["snippet", "description"])
  const caption = stringAt(item, ["contentDetails", "caption"])
  const none = caption === "false"
  return {
    timestamps: description === undefined ? null : countTimestamps(description),
    subtitleLines: none ? 0 : null,
    subtitleLanguages: none ? 0 : null,
  }
}
