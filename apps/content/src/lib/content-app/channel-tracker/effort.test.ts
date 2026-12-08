import { describe, expect, it } from "vitest"

import {
  channelEfforts,
  countTimestamps,
  effortFacts,
  effortMeasures,
  effortMeasureWords,
  effortPayLine,
  effortPays,
  effortScore,
  NO_EFFORT_FACTS,
  outlierEffortWords,
  outliersEffort,
  videoEffort,
  type EffortFacts,
} from "@/lib/content-app/channel-tracker/effort"
import { channelRatings, type TallyVideo } from "@/lib/content-app/channel-tracker/tally"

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
    subtitleLines: 100,
    subtitleLanguages: 1,
    timestamps: 5,
    ...over,
  }
}

const facts = (over: Partial<EffortFacts>): EffortFacts => ({ ...NO_EFFORT_FACTS, long: 1, known: 1, seconds: 600, ...over })

describe("timestamps in a description", () => {
  it("counts each line holding a time, and leaves out clock times and ratios", () => {
    const description = ["Chapters", "0:00 Intro", "12:45 The market", "1:02:03 Home", "Live at 5:30pm", "Shot at 16:9", "Doors 7:30 a.m.", "Price 1:5"].join("\n")
    expect(countTimestamps(description)).toBe(3)
    expect(countTimestamps("")).toBe(0)
    expect(countTimestamps("0:00 Start 4:12 Middle")).toBe(1)
  })
})

describe("Effort", () => {
  it("adds up only long videos whose facts are all known, and counts the rest", () => {
    const sums = effortFacts([
      video("a", { durationSeconds: 600, subtitleLines: 120, timestamps: 6, subtitleLanguages: 2 }),
      video("b", { subtitleLines: null }),
      video("c", { kind: "short", durationSeconds: 40 }),
    ])
    expect(sums).toEqual({ long: 2, known: 1, seconds: 600, lines: 120, timestamps: 6, languages: 2 })
  })

  it("measures each check a minute, so a long walk is not held to a short video's count", () => {
    expect(effortMeasures(facts({ seconds: 1200, lines: 400, timestamps: 10, languages: 3 }))).toEqual({
      subtitles: 20,
      timestamps: 0.5,
      length: 1200,
    })
    expect(effortMeasures(NO_EFFORT_FACTS)).toBeNull()
  })

  it("names what is more on the Does effort pay? card, and that it counts views a video", () => {
    const count = (value: number) => `${Math.round(value / 1000)}K`
    expect(effortPayLine("subtitles", { more: 42_000, fewer: 18_000 }, count)).toBe("More subtitles 42K views a video · Fewer 18K")
    expect(effortPayLine("timestamps", { more: 12_000, fewer: 3_000 }, count)).toBe("More timestamps 12K views a video · Fewer 3K")
    expect(effortPayLine("length", { more: 42_000, fewer: 18_000 }, count)).toBe("Longer videos 42K views a video · Shorter 18K")
  })

  it("says each check's measure in words beside its score", () => {
    const measures = effortMeasures(facts({ seconds: 1500, lines: 512, timestamps: 8, languages: 1 }))!
    expect(effortMeasureWords("subtitles", measures)).toBe("20.5 lines a minute")
    expect(effortMeasureWords("timestamps", measures)).toBe("0.3 a minute")
    expect(effortMeasureWords("length", measures)).toBe("25 minutes")
  })

  it("ranks each check on the list, so one extreme channel does not push the rest to 0, and averages the three", () => {
    // Four channels; the longest runs 8 hours, far past the others.
    const list = { subtitles: [0, 0, 5, 20], timestamps: [0, 0.2, 0.5, 1], length: [600, 1200, 2400, 28_800] }
    const score = effortScore({ subtitles: 5, timestamps: 2, length: 2400 }, list)
    // 3 of 4 do as many subtitles or fewer (7.5, shown 8), 2 is past the most (10), 3 of 4 as long or shorter (7.5): 25 over 3 is 8.
    expect(score).toEqual({ effort: 8, checks: { subtitles: 8, timestamps: 10, length: 8 } })
    // None at all is 0, even though half the list has none too.
    expect(effortScore({ subtitles: 0, timestamps: 0.2, length: 600 }, list).checks).toEqual({ subtitles: 0, timestamps: 5, length: 3 })
  })

  it("rates every channel against the whole list and leaves out the sample and a channel with nothing known", () => {
    const { efforts, list } = channelEfforts([
      { id: "busy", isSample: false, effort: facts({ seconds: 600, lines: 200, timestamps: 10, languages: 4 }) },
      { id: "less", isSample: false, effort: facts({ seconds: 300, lines: 50, timestamps: 2.5, languages: 40 }) },
      { id: "sample", isSample: true, effort: facts({ seconds: 6000, lines: 99_000, timestamps: 999, languages: 40 }) },
      { id: "unread", isSample: false, effort: { ...NO_EFFORT_FACTS, long: 30 } },
    ])
    expect(list).toEqual({ subtitles: [10, 20], timestamps: [0.5, 1], length: [300, 600] })
    expect(efforts.get("busy")).toMatchObject({ effort: 10, known: 1, long: 1 })
    // Its 40 subtitle languages count for nothing (Tyler: "languages shouldnt count then").
    expect(efforts.get("less")?.checks).toEqual({ subtitles: 5, timestamps: 5, length: 5 })
    expect(efforts.has("sample")).toBe(false)
    expect(efforts.has("unread")).toBe(false)
  })

  it("scores one video against the list, and none while its facts are not read", () => {
    const list = { subtitles: [5, 20], timestamps: [0.5, 1], length: [300, 600] }
    expect(videoEffort(video("a", { subtitleLines: 200, timestamps: 10 }), list)?.effort).toBe(10)
    expect(videoEffort(video("b", { timestamps: null }), list)).toBeNull()
    expect(videoEffort(video("c", { kind: "short" }), list)).toBeNull()
    expect(videoEffort(video("d"), null)).toBeNull()
  })
})

describe("the Rating, views for the effort", () => {
  const sides = (videos: number, views: number) => ({ long: { videos, views }, short: { videos: 0, views: 0 }, stream: { videos: 0, views: 0 } })
  const effortOf = (effort: number) => ({ effort, checks: { subtitles: effort, timestamps: effort, length: effort }, known: 1, long: 1 })

  it("rates 50,000 views a video at Effort 3 a 10 and the same views at Effort 9 a 5", () => {
    const ratings = channelRatings(
      [
        { id: "easy", isSample: false, totals: sides(10, 500_000) },
        { id: "hard", isSample: false, totals: sides(10, 500_000) },
      ],
      { mode: "effort", efforts: new Map([["easy", effortOf(3)], ["hard", effortOf(9)]]) }
    )
    expect(ratings.get("easy")).toMatchObject({ rating: 10, effort: 3, effortGuessed: false })
    expect(ratings.get("hard")?.rating).toBe(5)
  })

  it("counts a channel whose Effort is not read at the list's middle, and says so", () => {
    const ratings = channelRatings(
      [
        { id: "a", isSample: false, totals: sides(10, 500_000) },
        { id: "b", isSample: false, totals: sides(10, 500_000) },
        { id: "c", isSample: false, totals: sides(10, 500_000) },
        { id: "new", isSample: false, totals: sides(10, 500_000) },
      ],
      { mode: "effort", efforts: new Map([["a", effortOf(3)], ["b", effortOf(5)], ["c", effortOf(9)]]) }
    )
    expect(ratings.get("new")).toMatchObject({ effort: 5, effortGuessed: true })
  })

  it("rates by views alone with Views only picked, or with no Effort read on the list yet", () => {
    const rows = [
      { id: "big", isSample: false, totals: sides(10, 1_000_000) },
      { id: "small", isSample: false, totals: sides(10, 500_000) },
    ]
    const efforts = new Map([["big", effortOf(10)], ["small", effortOf(0)]])
    expect(channelRatings(rows, { mode: "views", efforts }).get("big")?.rating).toBe(10)
    expect(channelRatings(rows, { mode: "effort" }).get("small")).toMatchObject({ rating: 5, effort: null, effortGuessed: false })
    // With Effort, the small channel's 50,000 views on Effort 0 beat 100,000 on Effort 10.
    expect(channelRatings(rows, { mode: "effort", efforts }).get("small")?.rating).toBe(10)
  })
})

describe("Does effort pay? and the outliers' effort", () => {
  it("holds the long videos above the middle on each check against the rest, once each side has five", () => {
    const high = Array.from({ length: 5 }, (_, n) => video(`h${n}`, { timestamps: 10, views: 40_000 }))
    const low = Array.from({ length: 5 }, (_, n) => video(`l${n}`, { timestamps: 0, views: 10_000 }))
    const pays = effortPays([...high, ...low])
    expect(pays.timestamps).toEqual({ more: 40_000, fewer: 10_000 })
    // Every video has the same subtitles, so nothing sits above the middle.
    expect(pays.subtitles).toBeNull()
    expect(effortPays(high.slice(0, 4).concat(low)).timestamps).toBeNull()
  })

  it("says how many outliers had each kind of effort", () => {
    const outliers = [
      video("a", { timestamps: 4, subtitleLanguages: 2, durationSeconds: 900 }),
      video("b", { timestamps: 0, subtitleLines: 0, subtitleLanguages: 0 }),
      video("c", { timestamps: null }),
    ]
    const lines = outliersEffort(outliers, 700)
    expect(lines).toEqual([
      { check: "subtitles", had: 1, of: 2 },
      { check: "timestamps", had: 1, of: 2 },
      { check: "length", had: 1, of: 2 },
    ])
    expect(outlierEffortWords(lines[1])).toBe("1 of 2 outliers had timestamps")
    expect(outliersEffort(outliers, null).map((line) => line.check)).not.toContain("length")
    expect(outliersEffort([video("x", { subtitleLines: null })], 700)).toEqual([])
  })
})
