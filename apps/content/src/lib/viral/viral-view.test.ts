import { describe, expect, it } from "vitest"

import { typical, type ViralVideo } from "./viral"
import { scoreViralVideo } from "./viral-score"
import { engagementPer100, filterVideos, formatShortDay, sortVideos, viewsPerFollower, VIRAL_SORTS, type ViralSort } from "./viral-view"

const NOW = new Date("2099-01-30T00:00:00Z")

function video(id: string, overrides: Partial<ViralVideo> = {}): ViralVideo {
  const base = {
    views: 10_000,
    likes: 500,
    comments: 20,
    postedAt: "2099-01-28T00:00:00Z",
    subscribers: 5_000,
  }
  const merged = { ...base, ...overrides }
  return {
    key: `youtube:${id}`,
    platform: "youtube",
    platformVideoId: id,
    url: `https://www.youtube.com/shorts/${id}`,
    title: `Video ${id}`,
    channelId: "UCchannel",
    channelName: "Channel",
    durationSeconds: 30,
    thumbnailUrl: null,
    keywords: ["gym tips"],
    isNew: false,
    topicMatch: null,
    source: "search",
    sample: false,
    savedVideoId: null,
    savedStatus: null,
    hook: null,
    outlier: { times: null, typicalViews: null },
    vaultItemId: null,
    analysed: false,
    seen: false,
    growth: { times: null, gained: null },
    kind: "reel",
    slides: [],
    caption: "",
    sound: null,
    ...merged,
    score: scoreViralVideo({
      views: merged.views,
      likes: merged.likes,
      comments: merged.comments,
      postedAt: merged.postedAt,
      followers: merged.subscribers,
      breakdown: null,
      now: NOW,
    }),
  }
}

const NO_FILTER = { minViews: 0, minScore: 0, source: "both" as const, keyword: null, text: "", minFit: 0 }

describe("the middle panel's filters", () => {
  it("applies the project's minimum views and score without asking anybody", () => {
    const videos = [video("small", { views: 50 }), video("big", { views: 900_000 })]
    expect(filterVideos(videos, { ...NO_FILTER, minViews: 1_000 }).map((one) => one.platformVideoId)).toEqual(["big"])
    const best = Math.max(...videos.map((one) => one.score.score))
    expect(filterVideos(videos, { ...NO_FILTER, minScore: best }).map((one) => one.platformVideoId)).toEqual(["big"])
  })

  it("narrows to one keyword, one source and words in the title or channel", () => {
    const videos = [
      video("a", { keywords: ["gym tips"] }),
      video("b", { keywords: ["home workout"], channelName: "Desk Fit" }),
      video("d", { keywords: [], source: "link" }),
    ]
    expect(filterVideos(videos, { ...NO_FILTER, keyword: "home workout" }).map((one) => one.platformVideoId)).toEqual(["b"])
    expect(filterVideos(videos, { ...NO_FILTER, source: "links" }).map((one) => one.platformVideoId)).toEqual(["d"])
    expect(filterVideos(videos, { ...NO_FILTER, source: "search" })).toHaveLength(2)
    expect(filterVideos(videos, NO_FILTER)).toHaveLength(3)
    expect(filterVideos(videos, { ...NO_FILTER, text: "desk fit" }).map((one) => one.platformVideoId)).toEqual(["b"])
  })

  it("hides off-topic videos but keeps the ones the AI has not judged", () => {
    const videos = [video("on", { topicMatch: 90 }), video("off", { topicMatch: 10 }), video("unknown")]
    expect(filterVideos(videos, { ...NO_FILTER, minFit: 40 }).map((one) => one.platformVideoId)).toEqual(["on", "unknown"])
  })
})

describe("sorting", () => {
  it("sorts by score by default, highest first", () => {
    const videos = [video("low", { views: 100 }), video("high", { views: 2_000_000 })]
    expect(sortVideos(videos, "score", "desc").map((one) => one.platformVideoId)).toEqual(["high", "low"])
  })

  it("sorts by newest and by how well they fit", () => {
    const videos = [
      video("old", { postedAt: "2099-01-01T00:00:00Z", topicMatch: 90 }),
      video("new", { postedAt: "2099-01-29T00:00:00Z", topicMatch: 20 }),
    ]
    expect(sortVideos(videos, "newest", "desc")[0].platformVideoId).toBe("new")
    expect(sortVideos(videos, "topic", "desc")[0].platformVideoId).toBe("old")
    expect(sortVideos(videos, "newest", "asc")[0].platformVideoId).toBe("old")
  })
})

describe("the figures", () => {
  it("works out the typical number as the middle one", () => {
    expect(typical([5, 1, 9])).toBe(5)
    expect(typical([1, 2, 3, 4])).toBe(3)
    expect(typical([])).toBeNull()
  })
})

describe("formatShortDay", () => {
  const now = new Date("2026-10-20T12:00:00Z")
  it("leaves the year off this year's days and keeps it on others", () => {
    expect(formatShortDay("2026-10-15T12:00:00Z", now)).toBe("Oct 15")
    expect(formatShortDay("2025-12-30T12:00:00Z", now)).toBe("Dec 30, 2025")
    expect(formatShortDay(null, now)).toBe("-")
  })
})

describe("the eleven sorts on 20 videos", () => {
  // Twenty videos whose figures run in different orders, with ties and
  // hidden counts, so each sort has something real to order.
  const twenty = Array.from({ length: 20 }, (_, index) =>
    video(`v${index}`, {
      views: index === 7 ? 50_000 : 1_000 * ((index * 7) % 20) + 1_000,
      likes: index === 3 ? null : (index * 13) % 17 * 10,
      comments: index === 3 ? null : (index * 5) % 11,
      subscribers: index === 5 ? null : 1_000 + ((index * 3) % 10) * 1_000,
      durationSeconds: 10 + ((index * 11) % 20) * 5,
      postedAt: new Date(Date.parse("2099-01-29T00:00:00Z") - index * 3_600_000 * ((index % 4) + 1)).toISOString(),
      topicMatch: index % 6 === 0 ? null : (index * 9) % 100,
      outlier: { times: index % 5 === 0 ? null : ((index * 7) % 13) + 0.5, typicalViews: 1_000 },
    })
  )

  const figure: Record<Exclude<ViralSort, "title" | "creator">, (one: ViralVideo) => number> = {
    score: (one) => one.score.score,
    views: (one) => one.views ?? -1,
    views_per_day: (one) => one.score.viewsPerDay ?? -1,
    newest: (one) => (one.postedAt ? Date.parse(one.postedAt) : -1),
    topic: (one) => one.topicMatch ?? -1,
    outlier: (one) => one.outlier.times ?? -1,
    views_per_follower: (one) => viewsPerFollower(one) ?? -1,
    engagement: (one) => engagementPer100(one) ?? -1,
    likes: (one) => one.likes ?? -1,
    comments: (one) => one.comments ?? -1,
    length: (one) => one.durationSeconds ?? -1,
    rising: (one) => one.growth.times ?? -1,
  }

  for (const sort of VIRAL_SORTS.filter((each): each is keyof typeof figure => each !== "title" && each !== "creator")) {
    it(`orders by ${sort}, biggest first, ties broken by views`, () => {
      const sorted = sortVideos(twenty, sort, "desc")
      expect(sorted).toHaveLength(20)
      for (let index = 1; index < sorted.length; index += 1) {
        const before = figure[sort](sorted[index - 1])
        const after = figure[sort](sorted[index])
        expect(before).toBeGreaterThanOrEqual(after)
        if (before === after) expect(sorted[index - 1].views ?? 0).toBeGreaterThanOrEqual(sorted[index].views ?? 0)
      }
      const ascending = sortVideos(twenty, sort, "asc").map((one) => figure[sort](one))
      expect(ascending).toEqual([...ascending].sort((a, b) => a - b))
    })
  }

  it("works out views per follower and engagement in plain numbers", () => {
    expect(viewsPerFollower({ views: 1_000_000, subscribers: 50_000 })).toBe(20)
    expect(viewsPerFollower({ views: 1_000, subscribers: null })).toBeNull()
    expect(engagementPer100({ views: 10_000, likes: 450, comments: 50 })).toBe(5)
    expect(engagementPer100({ views: 10_000, likes: null, comments: null })).toBeNull()
  })
})

describe("small creators, big hits", () => {
  const sized = [
    video("small", { subscribers: 30_000, views: 1_000_000 }),
    video("big", { subscribers: 2_000_000, views: 1_000_000 }),
    video("hidden", { subscribers: null, views: 1_000_000 }),
  ]
  const base = { minViews: 0, minScore: 0, source: "both" as const, keyword: null, text: "", minFit: 0 }

  it("keeps creators under 50,000 followers and leaves out the rest and the hidden counts", () => {
    const kept = filterVideos(sized, { ...base, followers: { min: null, max: 50_000 } })
    expect(kept.map((one) => one.platformVideoId)).toEqual(["small"])
  })

  it("keeps every video with no range set", () => {
    expect(filterVideos(sized, { ...base, followers: { min: null, max: null } })).toHaveLength(3)
  })
})

describe("the Post and Creator headings' sorts", () => {
  it("orders by title or creator, A to Z, and turns round", () => {
    const three = [
      video("a", { title: "Banana stretch", channelName: "zed" }),
      video("b", { title: "apple reset", channelName: "Amy" }),
      video("c", { title: "Cherry moves", channelName: "bob" }),
    ]
    expect(sortVideos(three, "title", "asc").map((one) => one.key)).toEqual(sortVideos(three, "title", "desc").map((one) => one.key).reverse())
    expect(sortVideos(three, "title", "asc").map((one) => one.title)).toEqual(["apple reset", "Banana stretch", "Cherry moves"])
    expect(sortVideos(three, "creator", "asc").map((one) => one.channelName)).toEqual(["Amy", "bob", "zed"])
  })
})
