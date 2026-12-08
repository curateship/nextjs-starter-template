import { describe, expect, it } from "vitest"

import { readChannelInput } from "@/lib/content-app/channel-tracker/channel-input"
import {
  bestDay,
  channelRatings,
  kindTotals,
  lengthBands,
  moneyByVideo,
  monetizedSides,
  moneyTotals,
  monthsOf,
  postingPace,
  readCpm,
  shortsOutOf100,
  sortVideos,
  titleWordsThatWin,
  usualLength,
  videoOutlierTimes,
  videosInWindow,
  viewsPerVideo,
  whatChanged,
  monetizedGuess,
  monthRange,
  rangeWords,
  readDay,
  type TallyVideo,
} from "@/lib/content-app/channel-tracker/tally"
import { readToolSearch } from "@/lib/content-app/channel-tracker/tools-search"

const AT = new Date("2099-06-30T12:00:00Z")

function video(id: string, over: Partial<TallyVideo> = {}): TallyVideo {
  return {
    id,
    title: `Video ${id}`,
    thumbnailUrl: null,
    kind: "long",
    durationSeconds: 600,
    roughDate: false,
    monthKnown: true,
    views: 1000,
    likes: 10,
    comments: 1,
    postedAt: "2099-06-01T15:00:00Z",
    subtitleLines: null,
    subtitleLanguages: null,
    timestamps: null,
    ...over,
  }
}

describe("the tally's sums", () => {
  it("counts each kind's videos and views, and the Shorts' share out of 100", () => {
    const totals = kindTotals([
      video("a", { views: 8_000 }),
      video("b", { kind: "short", views: 3_000 }),
      video("c", { kind: "short", views: 1_000 }),
      video("d", { kind: "stream", views: 8_000 }),
    ])
    expect(totals).toEqual({ long: { videos: 1, views: 8_000 }, short: { videos: 2, views: 4_000 }, stream: { videos: 1, views: 8_000 } })
    expect(shortsOutOf100(totals)).toBe(20)
  })

  it("keeps only the videos inside the time window", () => {
    const videos = [video("new", { postedAt: "2099-06-20T00:00:00Z" }), video("old", { postedAt: "2099-01-01T00:00:00Z" })]
    expect(videosInWindow(videos, "month", AT).map((each) => each.id)).toEqual(["new"])
    expect(videosInWindow(videos, "year", AT)).toHaveLength(2)
    expect(videosInWindow(videos, null, AT)).toHaveLength(2)
  })

  it("keeps the custom days, both ends included, read as UTC like the Months tab", () => {
    const videos = [
      video("before", { postedAt: "2099-10-31T23:59:00Z" }),
      video("first", { postedAt: "2099-11-01T00:00:00Z" }),
      video("last", { postedAt: "2099-11-30T23:59:00Z" }),
      video("after", { postedAt: "2099-12-01T00:00:00Z" }),
    ]
    expect(videosInWindow(videos, monthRange("2099-11"), AT).map((each) => each.id)).toEqual(["first", "last"])
    expect(videosInWindow(videos, { from: "2099-11-30", to: "2099-11-30" }, AT).map((each) => each.id)).toEqual(["last"])
  })

  it("turns a month into its first and last day, February and leap years included", () => {
    expect(monthRange("2099-11")).toEqual({ from: "2099-11-01", to: "2099-11-30" })
    expect(monthRange("2028-02")).toEqual({ from: "2028-02-01", to: "2028-02-29" })
    expect(monthRange("2099-02")).toEqual({ from: "2099-02-01", to: "2099-02-28" })
  })

  it("names the custom days in the dropdown's words", () => {
    expect(rangeWords({ from: "2026-11-01", to: "2026-11-30" })).toBe("Nov 2026")
    expect(rangeWords({ from: "2026-11-03", to: "2026-11-03" })).toBe("Nov 3, 2026")
    expect(rangeWords({ from: "2026-11-01", to: "2026-11-15" })).toBe("Nov 1 to 15, 2026")
    expect(rangeWords({ from: "2026-10-20", to: "2026-11-03" })).toBe("Oct 20 to Nov 3, 2026")
    expect(rangeWords({ from: "2025-12-20", to: "2026-01-05" })).toBe("Dec 20, 2025 to Jan 5, 2026")
  })

  it("reads custom days from the address only when both are real days, swapped when backwards, in place of a preset", () => {
    expect(readDay("2099-02-30")).toBeNull()
    expect(readDay("2099-2-3")).toBeNull()
    expect(readToolSearch({ tool: "yt-channel", from: "2099-11-30", to: "2099-11-01", since: "month" })).toEqual({
      tool: "yt-channel",
      from: "2099-11-01",
      to: "2099-11-30",
    })
    expect(readToolSearch({ tool: "yt-channel", from: "2099-11-01", since: "month" })).toEqual({ tool: "yt-channel", since: "month" })
  })

  it("keeps a YouTube video id with an underscore as the open video", () => {
    expect(readToolSearch({ tool: "yt-channel", open: "cPi0_EEQzio" })).toEqual({ tool: "yt-channel", open: "cPi0_EEQzio" })
    expect(readToolSearch({ tool: "yt-channel", tally: "a_b", open: "x/y" })).toEqual({ tool: "yt-channel" })
  })

  it("says a side's usual length from the middle video, so one long outlier does not drag it", () => {
    const videos = [video("a", { durationSeconds: 600 }), video("b", { durationSeconds: 840 }), video("c", { durationSeconds: 10_800 })]
    expect(usualLength(videos, "long")).toBe(840)
    expect(usualLength(videos, "short")).toBeNull()
  })

  it("sorts long videos into length bands with their average views", () => {
    const bands = lengthBands([
      video("a", { durationSeconds: 300, views: 100 }),
      video("b", { durationSeconds: 600, views: 1_000 }),
      video("c", { durationSeconds: 660, views: 3_000 }),
      video("d", { kind: "short", durationSeconds: 30, views: 9_999 }),
    ])
    expect(bands.map((band) => [band.key, band.videos, band.averageViews])).toEqual([
      ["under8", 1, 100],
      ["8to12", 2, 2_000],
      ["12to20", 0, null],
      ["20up", 0, null],
    ])
  })

  it("works out videos a week over the last 90 days", () => {
    const recent = Array.from({ length: 13 }, (_, index) => video(`s${index}`, { kind: "short", postedAt: "2099-06-15T00:00:00Z" }))
    expect(postingPace([...recent, video("old", { postedAt: "2098-01-01T00:00:00Z" })], AT)).toEqual({ long: 0, short: 1, stream: 0 })
  })

  it("names the best day only with enough videos, counting a day once it has two", () => {
    const tuesdays = Array.from({ length: 6 }, (_, index) => video(`t${index}`, { postedAt: "2099-06-02T10:00:00Z", views: 5_000 }))
    const mondays = Array.from({ length: 4 }, (_, index) => video(`m${index}`, { postedAt: "2099-06-01T10:00:00Z", views: 1_000 }))
    const lucky = video("lucky", { postedAt: "2099-06-03T10:00:00Z", views: 1_000_000 })
    expect(bestDay([...tuesdays, ...mondays, lucky], "long")).toEqual({ day: "Tuesday", averageViews: 5_000, videos: 6 })
    expect(bestDay(tuesdays, "long")).toBeNull()
  })

  it("finds the words in the best titles that the rest use less", () => {
    const best = Array.from({ length: 3 }, (_, index) => video(`b${index}`, { title: `Budget meal prep idea ${index}`, views: 100_000 }))
    const rest = Array.from({ length: 9 }, (_, index) => video(`r${index}`, { title: `Morning routine vlog ${index}`, views: 1_000 }))
    const words = titleWordsThatWin([...best, ...rest], "long").map((each) => each.word)
    expect(words).toEqual(expect.arrayContaining(["budget", "meal", "prep", "idea"]))
    expect(words).not.toContain("vlog")
    expect(titleWordsThatWin(best, "long")).toEqual([])
  })

  it("sorts by the picked order, most viewed breaking ties", () => {
    const videos = [video("a", { views: 5, postedAt: "2099-01-01T00:00:00Z" }), video("b", { views: 50, postedAt: "2099-02-01T00:00:00Z" })]
    expect(sortVideos(videos, "views").map((each) => each.id)).toEqual(["b", "a"])
    expect(sortVideos(videos, "newest").map((each) => each.id)).toEqual(["b", "a"])
  })
})

describe("the money", () => {
  it("leaves the first 10 million Shorts views unpaid: 30M at a $0.05 CPM is $1,000", () => {
    const videos = [
      video("first", { kind: "short", views: 12_000_000, postedAt: "2099-01-01T00:00:00Z" }),
      video("second", { kind: "short", views: 18_000_000, postedAt: "2099-02-01T00:00:00Z" }),
    ]
    const money = { longCpm: null, shortsCpm: 0.05, watchedOutOf100: 5 }
    const byVideo = moneyByVideo(videos, money)
    expect(byVideo.get("first")).toEqual({ unpaidViews: 10_000_000, monetized: true, dollars: 100 })
    expect(byVideo.get("second")).toEqual({ unpaidViews: 0, monetized: true, dollars: 900 })
    expect(moneyTotals(videos, byVideo, money)).toEqual({ long: null, short: 1_000, stream: null })
  })

  it("says which sides have a video past the bar, so a side with none reads Not monetized and never $0.00", () => {
    // 8 Shorts with 367,200 views in all never reach the 10 million bar; the long video is far past its own.
    const videos = [
      ...Array.from({ length: 8 }, (_unused, index) => video(`short-${index}`, { kind: "short", views: 45_900 })),
      video("long", { durationSeconds: 3_000, views: 2_000_000 }),
    ]
    const money = { longCpm: 4, shortsCpm: 0.05, watchedOutOf100: 5 }
    const byVideo = moneyByVideo(videos, money)
    expect(moneyTotals(videos, byVideo, money).short).toBe(0)
    expect(monetizedSides(videos, byVideo)).toEqual({ long: true, short: false, stream: false })
  })

  it("leaves long views unpaid until 8,000 hours are watched: 192,000 views of a 50-minute video at 5 out of 100", () => {
    // A 50-minute video watched 5 out of 100 is 2.5 minutes a view; 480,000 minutes is 192,000 views.
    const videos = [video("long", { durationSeconds: 3_000, views: 200_000 })]
    const byVideo = moneyByVideo(videos, { longCpm: 4, shortsCpm: null, watchedOutOf100: 5 })
    expect(byVideo.get("long")).toEqual({ unpaidViews: 192_000, monetized: true, dollars: 32 })
  })

  it("fills the hours oldest video first and pays everything after the bar", () => {
    const videos = [
      video("later", { durationSeconds: 3_000, views: 50_000, postedAt: "2099-03-01T00:00:00Z" }),
      video("earlier", { durationSeconds: 3_000, views: 192_000, postedAt: "2099-01-01T00:00:00Z" }),
    ]
    const byVideo = moneyByVideo(videos, { longCpm: 4, shortsCpm: null, watchedOutOf100: 5 })
    // Every view of the earlier one went into the bar: it reads "Not monetized", not $0.00.
    expect(byVideo.get("earlier")).toEqual({ unpaidViews: 192_000, monetized: false, dollars: 0 })
    expect(byVideo.get("later")).toEqual({ unpaidViews: 0, monetized: true, dollars: 200 })
  })

  it("calls a Short inside the 10 million views not monetized, and one with no views after the bar monetized", () => {
    const videos = [
      video("inside", { kind: "short", views: 4_000_000, postedAt: "2099-01-01T00:00:00Z" }),
      video("crossing", { kind: "short", views: 7_000_000, postedAt: "2099-02-01T00:00:00Z" }),
      video("quiet", { kind: "short", views: 0, postedAt: "2099-03-01T00:00:00Z" }),
    ]
    const byVideo = moneyByVideo(videos, { longCpm: null, shortsCpm: 0.05, watchedOutOf100: 5 })
    expect(byVideo.get("inside")?.monetized).toBe(false)
    expect(byVideo.get("crossing")?.monetized).toBe(true)
    expect(byVideo.get("quiet")?.monetized).toBe(true)
  })

  it("puts each month's videos, views and money in their month, empty months kept", () => {
    const videos = [video("jan", { postedAt: "2099-01-10T00:00:00Z" }), video("mar", { kind: "short", postedAt: "2099-03-10T00:00:00Z" })]
    const money = { longCpm: null, shortsCpm: null, watchedOutOf100: 5 }
    const months = monthsOf(videos, moneyByVideo(videos, money), money)
    expect(months.map((month) => [month.month, month.videos.long, month.videos.short])).toEqual([
      ["2099-01", 1, 0],
      ["2099-02", 0, 0],
      ["2099-03", 0, 1],
    ])
  })

  it("reads a CPM box: blank is none, a number from 0 to 1,000 is dollars, anything else is refused", () => {
    expect(readCpm("")).toBeNull()
    expect(readCpm("$4.5")).toBe(4.5)
    expect(readCpm("-1")).toBe("bad")
    expect(readCpm("lots")).toBe("bad")
  })
})

describe("what changed between runs", () => {
  it("names each side's new videos and views, and the subscribers", () => {
    const older = { long: { videos: 10, views: 1_000 }, short: { videos: 5, views: 500 }, stream: { videos: 0, views: 0 }, subscribers: 100 }
    const newer = { long: { videos: 10, views: 1_000 }, short: { videos: 17, views: 1_200_500 }, stream: { videos: 1, views: 50 }, subscribers: 150 }
    expect(whatChanged(older, newer, (value) => value.toLocaleString("en-US"))).toEqual([
      "12 more Shorts",
      "1,200,000 more views on Shorts",
      "1 more live stream",
      "50 more views on Live streams",
      "50 more subscribers",
    ])
  })
})

describe("what was pasted", () => {
  it("reads handles, channel links, channel ids and video links", () => {
    expect(readChannelInput("@mkbhd")).toEqual({ handle: "mkbhd" })
    expect(readChannelInput("mkbhd")).toEqual({ handle: "mkbhd" })
    expect(readChannelInput("https://www.youtube.com/@mkbhd/videos")).toEqual({ handle: "mkbhd" })
    expect(readChannelInput("youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ")).toEqual({ channelId: "UCBJycsmduvYEL83R_U4JriQ" })
    expect(readChannelInput("UCBJycsmduvYEL83R_U4JriQ")).toEqual({ channelId: "UCBJycsmduvYEL83R_U4JriQ" })
    expect(readChannelInput("https://www.youtube.com/user/marquesbrownlee")).toEqual({ username: "marquesbrownlee" })
    expect(readChannelInput("https://youtu.be/dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ" })
    expect(readChannelInput("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3")).toEqual({ videoId: "dQw4w9WgXcQ" })
    expect(readChannelInput("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toEqual({ videoId: "dQw4w9WgXcQ" })
  })

  it("refuses what is not YouTube", () => {
    expect(readChannelInput("")).toBeNull()
    expect(readChannelInput("https://vimeo.com/@someone")).toBeNull()
    expect(readChannelInput("a b c")).toBeNull()
    expect(readChannelInput("https://www.youtube.com/feed/trending")).toBeNull()
  })
})

describe("is the channel monetized (Part 45)", () => {
  // A 10-minute video watched 5 out of 100 is half a minute a view: 8,000 hours is 960,000 views.
  const long = (views: number) => video(`l${views}`, { kind: "long", durationSeconds: 600, views })
  const short = (views: number) => video(`s${views}`, { kind: "short", durationSeconds: 30, views })

  it("says yes with a Join button, whatever the numbers", () => {
    expect(monetizedGuess({ subscribers: 200, joinButton: true, videos: [] }, 5)).toBe("yes")
  })

  it("says likely past 1,000 subscribers and 8,000 hours, or 10,000,000 Shorts views", () => {
    expect(monetizedGuess({ subscribers: 5_000, joinButton: false, videos: [long(960_000)] }, 5)).toBe("likely")
    expect(monetizedGuess({ subscribers: 5_000, joinButton: null, videos: [short(10_000_000)] }, 5)).toBe("likely")
    // Hidden subscribers are not held against it.
    expect(monetizedGuess({ subscribers: null, joinButton: null, videos: [long(960_000)] }, 5)).toBe("likely")
  })

  it("says likely not under either bar", () => {
    expect(monetizedGuess({ subscribers: 5_000, joinButton: false, videos: [long(959_000), short(9_999_999)] }, 5)).toBe("likely-not")
    expect(monetizedGuess({ subscribers: 999, joinButton: false, videos: [long(5_000_000)] }, 5)).toBe("likely-not")
  })
})

describe("channel ratings", () => {
  const sides = (videos: number, views: number) => ({ long: { videos, views }, short: { videos: 0, views: 0 }, stream: { videos: 0, views: 0 } })

  it("gives the most views a video 10 and measures every other against it, never under 1", () => {
    const ratings = channelRatings([
      { id: "best", isSample: false, totals: sides(100, 17_863_300) }, // 178,633 a video
      { id: "half", isSample: false, totals: sides(100, 8_455_800) }, // 84,558 a video
      { id: "close", isSample: false, totals: sides(100, 14_222_700) }, // 142,227 a video
      { id: "small", isSample: false, totals: sides(100, 260_200) }, // 2,602 a video
    ])
    expect(ratings.get("best")).toEqual({ rating: 10, viewsPerVideo: 178_633, score: 178_633, effort: null, effortGuessed: false })
    // 84,558 is 47 out of 100 of 178,633: a 5. 142,227 is 80 out of 100: an 8.
    expect(ratings.get("half")?.rating).toBe(5)
    expect(ratings.get("close")?.rating).toBe(8)
    expect(ratings.get("small")?.rating).toBe(1)
  })

  it("averages every view over every video, all sides, and has none with nothing read", () => {
    expect(viewsPerVideo({ long: { videos: 3, views: 900 }, short: { videos: 1, views: 100 }, stream: { videos: 0, views: 0 } })).toBe(250)
    expect(viewsPerVideo(sides(0, 0))).toBeNull()
  })

  it("leaves out the sample and a channel with nothing read, and rates one channel alone 10", () => {
    const ratings = channelRatings([
      { id: "only", isSample: false, totals: sides(10, 5_000) },
      { id: "sample", isSample: true, totals: sides(10, 99_000_000) },
      { id: "unread", isSample: false, totals: sides(0, 0) },
    ])
    expect([...ratings.keys()]).toEqual(["only"])
    expect(ratings.get("only")?.rating).toBe(10)
  })
})

describe("YT outliers (Features task Part 1)", () => {
  it("holds each video against its own side's usual, and says nothing with fewer than five", () => {
    const longs = ["a", "b", "c", "d"].map((id) => video(id, { views: 1_000 }))
    const big = video("big", { views: 4_000 })
    const shorts = ["s1", "s2", "s3"].map((id) => video(id, { kind: "short", views: 50 }))
    const times = videoOutlierTimes([...longs, big, ...shorts])
    expect(times.get("big")).toBe(4)
    expect(times.get("a")).toBe(1)
    // Three Shorts are too few to say what a usual Short gets.
    expect(times.has("s1")).toBe(false)
  })

  it("holds each video against the videos posted nearest to it, so Outliers first is not Most viewed", () => {
    // Three years of a channel that grew: 2,000 views a video at first, 300,000 later.
    const early = Array.from({ length: 20 }, (_, at) => video(`e${at}`, { views: 2_000, postedAt: `2023-01-${String(at + 1).padStart(2, "0")}T00:00:00Z` }))
    const late = Array.from({ length: 20 }, (_, at) => video(`l${at}`, { views: 300_000, postedAt: `2025-06-${String(at + 1).padStart(2, "0")}T00:00:00Z` }))
    const earlyHit = video("early-hit", { views: 60_000, postedAt: "2023-01-10T12:00:00Z" })
    const lateBig = video("late-big", { views: 600_000, postedAt: "2025-06-10T12:00:00Z" })
    const videos = [...early, ...late, earlyHit, lateBig]
    const times = videoOutlierTimes(videos)
    expect(times.get("early-hit")).toBe(30)
    expect(times.get("late-big")).toBe(2)
    expect(sortVideos(videos, "outlier", () => null, times)[0].id).toBe("early-hit")
    expect(sortVideos(videos, "views")[0].id).toBe("late-big")
  })

  it("sorts outliers first, and a video with too few beside it last", () => {
    const videos = [video("a", { views: 1_000 }), video("b", { views: 9_000 }), video("c", { views: 2_000 })]
    const outliers = new Map([
      ["a", 1],
      ["b", 3],
    ])
    expect(sortVideos(videos, "outlier", () => null, outliers).map((each) => each.id)).toEqual(["b", "a", "c"])
  })
})
