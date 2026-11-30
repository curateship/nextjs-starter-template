import { describe, expect, it } from "vitest"

import {
  failureOf,
  KEYLESS_BLOCKED_MESSAGE,
  KeylessReadError,
  readChannelKeyless,
  readFullVideo,
  readTab,
  samplePlaces,
  type YtDlp,
} from "@/server/content-app/channel-tracker/read-channel-keyless"
import { YT_DLP_MISSING_MESSAGE } from "@/server/viral/download"

/**
 * Reading a channel without a key (Tools/01, Parts 39 and 42), on yt-dlp's
 * output as it printed it for MKBHD on 29 Nov 2026, cut down. No network.
 */

const CHANNEL = "UCBJycsmduvYEL83R_U4JriQ"
const DAY = 24 * 60 * 60

/** One tab's `--flat-playlist -J` answer. */
function tabJson(entries: Record<string, unknown>[]) {
  return JSON.stringify({
    id: CHANNEL,
    channel: "Marques Brownlee",
    channel_id: CHANNEL,
    channel_follower_count: 21500000,
    uploader_id: "@mkbhd",
    thumbnails: [
      { id: "banner_uncropped", url: "https://yt3.googleusercontent.com/banner" },
      { id: "avatar_uncropped", url: "https://yt3.googleusercontent.com/avatar" },
    ],
    _type: "playlist",
    entries,
  })
}

const entry = (id: string, over: Record<string, unknown> = {}) => ({ _type: "url", ie_key: "Youtube", id, title: `Video ${id}`, duration: 900, view_count: 8200000, timestamp: 1795910400, ...over })

/** The way the Vault's runner fails: its own words, then yt-dlp's last ERROR line. */
const ytDlpSaid = (line: string) => new Error(`The video could not be downloaded: ${line}`)

/** A yt-dlp that answers from saved output by the address it is given. */
function fakeYtDlp(answers: Record<string, string | Error>): { run: YtDlp; asked: string[] } {
  const asked: string[] = []
  const run: YtDlp = async (args) => {
    const url = args[args.length - 1]
    asked.push(url)
    const answer = answers[url]
    if (answer === undefined) throw ytDlpSaid(`ERROR: [youtube:tab] unexpected ${url}`)
    if (answer instanceof Error) throw answer
    return answer
  }
  return { run, asked }
}

describe("reading a channel without a key", () => {
  it("reads each tab as its own side, the channel from the page, and leaves out streams yet to start", () => {
    const read = readTab(tabJson([entry("aaaaaaaaaaa"), entry("bbbbbbbbbbb", { view_count: null, timestamp: null }), entry("ccccccccccc", { live_status: "is_upcoming" })]), "long")
    expect(read.channel).toEqual({
      channelId: CHANNEL,
      title: "Marques Brownlee",
      handle: "mkbhd",
      avatarUrl: "https://yt3.googleusercontent.com/avatar",
      subscribers: 21500000,
      videoCount: null,
    })
    expect(read.videos).toEqual([
      { id: "aaaaaaaaaaa", title: "Video aaaaaaaaaaa", kind: "long", durationSeconds: 900, views: 8200000, postedAt: new Date(1795910400 * 1000).toISOString(), full: null },
      { id: "bbbbbbbbbbb", title: "Video bbbbbbbbbbb", kind: "long", durationSeconds: 900, views: null, postedAt: null, full: null },
    ])
  })

  it("reads the three tabs, a missing tab being an empty side and a past stream a stream", async () => {
    const page = `https://www.youtube.com/@mkbhd`
    const youtube = fakeYtDlp({
      [`${page}/videos`]: tabJson([entry("aaaaaaaaaaa"), entry("sssssssssss")]),
      // The Shorts tab gives no date or length, as YouTube's does not: the one Short is read in full.
      [`${page}/shorts`]: tabJson([entry("hhhhhhhhhhh", { duration: null, timestamp: null })]),
      [`${page}/streams`]: ytDlpSaid("ERROR: [youtube:tab] @mkbhd: This channel does not have a streams tab"),
      "https://www.youtube.com/watch?v=hhhhhhhhhhh": JSON.stringify({ id: "hhhhhhhhhhh", channel_id: CHANNEL, timestamp: 1795910400 - DAY, duration: 41, view_count: 1234567 }),
    })
    const read = await readChannelKeyless({ handle: "mkbhd" }, youtube.run)
    expect(read.channel.channelId).toBe(CHANNEL)
    expect(read.channel.videoCount).toBe(3)
    expect(read.capped).toBe(false)
    expect(read.videos.map((video) => [video.id, video.kind, video.durationSeconds, video.postedAt])).toEqual([
      ["aaaaaaaaaaa", "long", 900, new Date(1795910400 * 1000).toISOString()],
      ["sssssssssss", "long", 900, new Date(1795910400 * 1000).toISOString()],
      ["hhhhhhhhhhh", "short", 0, new Date((1795910400 - DAY) * 1000).toISOString()],
    ])
    expect(read.videos[2].full).toMatchObject({ durationSeconds: 41, views: 1234567 })

    const streamed = fakeYtDlp({
      [`${page}/videos`]: tabJson([entry("sssssssssss")]),
      [`${page}/shorts`]: ytDlpSaid("ERROR: [youtube:tab] @mkbhd: This channel does not have a shorts tab"),
      [`${page}/streams`]: tabJson([entry("sssssssssss", { live_status: "was_live" })]),
    })
    expect((await readChannelKeyless({ handle: "mkbhd" }, streamed.run)).videos.map((video) => video.kind)).toEqual(["stream"])
  })

  it("spreads the Shorts read to date the rest along the tab, the first and last always among them", () => {
    expect(samplePlaces(0)).toEqual([])
    expect(samplePlaces(1)).toEqual([0])
    expect(samplePlaces(3)).toEqual([0, 1, 2])
    expect(samplePlaces(300)).toEqual([0, 75, 150, 224, 299])
  })

  it("dates the Shorts between those read by their place on the tab", async () => {
    const page = `https://www.youtube.com/@mkbhd`
    const shorts = Array.from({ length: 9 }, (_, n) => entry(`short${String(n).padStart(6, "0")}`, { duration: null, timestamp: null }))
    // Read: places 0, 2, 4, 6 and 8, ten days apart; the one at 4 is private, so 3 is dated between 2 and 6.
    const full = (n: number) => JSON.stringify({ id: `short${String(n).padStart(6, "0")}`, timestamp: 1795910400 - n * 10 * DAY })
    const youtube = fakeYtDlp({
      [`${page}/videos`]: ytDlpSaid("ERROR: [youtube:tab] @mkbhd: This channel does not have a videos tab"),
      [`${page}/shorts`]: tabJson(shorts),
      [`${page}/streams`]: tabJson([]),
      ...Object.fromEntries([0, 2, 6, 8].map((n) => [`https://www.youtube.com/watch?v=short${String(n).padStart(6, "0")}`, full(n)])),
      "https://www.youtube.com/watch?v=short000004": ytDlpSaid("ERROR: [youtube] short000004: Private video"),
    })
    const said: number[] = []
    const read = await readChannelKeyless({ handle: "mkbhd" }, youtube.run, (outOf100) => void said.push(outOf100))
    const dayOf = (n: number) => new Date((1795910400 - n * 10 * DAY) * 1000).toISOString()
    expect(read.videos.map((video) => video.postedAt)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(dayOf))
    // Three tabs, then five Shorts read to date the rest: eight steps, each saying more, up to 95.
    expect(said).toEqual([11, 23, 35, 47, 59, 71, 83, 95])
  })

  it("finds a video link's channel by reading the video first", async () => {
    const youtube = fakeYtDlp({
      "https://www.youtube.com/watch?v=aaaaaaaaaaa": JSON.stringify({ id: "aaaaaaaaaaa", channel_id: CHANNEL, upload_date: "20261127" }),
      [`https://www.youtube.com/channel/${CHANNEL}/videos`]: tabJson([entry("aaaaaaaaaaa")]),
      [`https://www.youtube.com/channel/${CHANNEL}/shorts`]: tabJson([]),
      [`https://www.youtube.com/channel/${CHANNEL}/streams`]: tabJson([]),
    })
    const read = await readChannelKeyless({ videoId: "aaaaaaaaaaa" }, youtube.run)
    expect(read.channel.channelId).toBe(CHANNEL)
    expect(youtube.asked[0]).toBe("https://www.youtube.com/watch?v=aaaaaaaaaaa")
  })

  it("reads one video in full, the day standing in when there is no exact second", () => {
    expect(readFullVideo(JSON.stringify({ id: "aaaaaaaaaaa", channel_id: CHANNEL, upload_date: "20261127", view_count: 3784285, like_count: 103423, comment_count: 9200, duration: 912 }))).toEqual({
      id: "aaaaaaaaaaa",
      channelId: CHANNEL,
      postedAt: "2026-11-27T00:00:00.000Z",
      views: 3784285,
      likes: 103423,
      comments: 9200,
      durationSeconds: 912,
    })
  })

  it("says plainly when YouTube refuses the server, has no such channel, or yt-dlp is missing", async () => {
    expect(failureOf(ytDlpSaid("ERROR: [youtube] aaaaaaaaaaa: Sign in to confirm you’re not a bot. Use --cookies-from-browser"))).toBe("blocked")
    expect(failureOf(ytDlpSaid("ERROR: [youtube:tab] @nobody: Unable to download API page: HTTP Error 404: Not Found"))).toBe("no-channel")
    expect(failureOf(new Error(YT_DLP_MISSING_MESSAGE))).toBe("missing")
    expect(failureOf(new Error("The video could not be downloaded."))).toBe("other")

    const blocked = fakeYtDlp({ "https://www.youtube.com/@mkbhd/videos": ytDlpSaid("ERROR: [youtube:tab] @mkbhd: Sign in to confirm you're not a bot") })
    const refusal = await readChannelKeyless({ handle: "mkbhd" }, blocked.run).catch((error: unknown) => error)
    expect(refusal).toBeInstanceOf(KeylessReadError)
    expect((refusal as KeylessReadError).message).toBe(KEYLESS_BLOCKED_MESSAGE)
  })
})
