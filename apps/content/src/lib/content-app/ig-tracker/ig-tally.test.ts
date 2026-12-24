import { describe, expect, it } from "vitest"

import {
  accountEngagement,
  bestTime,
  captionBands,
  dailyChecksRoom,
  engagementOf,
  engagementPer100,
  followerGrowthText,
  engagementText,
  fillDays,
  followerChange,
  followerForecast,
  followerPaceText,
  followerWarning,
  hourText,
  igKindTotals,
  igMonthsOf,
  igRatings,
  outlierTimes,
  partnerships,
  postingGaps,
  profileChanges,
  readAccountInput,
  readAccounts,
  restByWords,
  runChanges,
  sortPosts,
  trackerDailyNeed,
  type EngagementBase,
  type IgPost,
  type IgRun,
} from "@/lib/content-app/ig-tracker/ig-tally"

/** Instagram's base: engagement over followers. */
const IG = (followers: number | null): EngagementBase => ({ network: "instagram", followers })

const DAY = 24 * 60 * 60 * 1000
const AT = new Date("2026-12-01T12:00:00Z")

function post(code: string, extra: Partial<IgPost> = {}): IgPost {
  return {
    code,
    kind: "reel",
    caption: "",
    title: code,
    thumbnailUrl: null,
    slides: [],
    plays: 1_000,
    likes: 100,
    comments: 10,
    postedAt: AT.toISOString(),
    durationSeconds: 20,
    sound: null,
    pinned: false,
    paid: false,
    sponsors: [],
    coauthors: [],
    readAt: AT.toISOString(),
    ...extra,
  }
}

function run(daysAgo: number, followers: number | null, extra: Partial<IgRun> = {}): IgRun {
  return {
    id: `run${daysAgo}`,
    ranAt: new Date(AT.getTime() - daysAgo * DAY).toISOString(),
    kind: "weekly",
    followers,
    following: 10,
    mediaCount: 10,
    totals: igKindTotals([]),
    profile: { name: "Desk Fit", bio: "", link: "", category: "" },
    postsRead: 24,
    ...extra,
  }
}

describe("engagement and the Rating (Parts 8 and 9)", () => {
  it("is likes plus comments for every 100 followers", () => {
    // 900 likes and 100 comments on an account of 20,000: 1,000 / 20,000 × 100 = 5.
    expect(engagementOf({ likes: 900, comments: 100, plays: null }, IG(20_000))).toBe(5)
    expect(engagementOf({ likes: null, comments: 100, plays: null }, IG(20_000))).toBeNull()
    expect(engagementOf({ likes: 900, comments: 100, plays: null }, IG(null))).toBeNull()
  })

  it("leaves posts with hidden likes out of the account's", () => {
    const posts = [post("a", { likes: 400, comments: 100 }), post("b", { likes: null, comments: 5_000 }), post("c", { likes: 300, comments: 200 })]
    // (500 + 500) / 2 posts / 10,000 × 100 = 5.
    expect(accountEngagement(posts, IG(10_000))).toBe(5)
    expect(accountEngagement([post("x", { likes: null })], IG(10_000))).toBeNull()
  })

  it("rates the best account 10 and half of it 5, the sample none", () => {
    const ratings = igRatings([
      { id: "best", isSample: false, engagement: 6 },
      { id: "half", isSample: false, engagement: 3 },
      { id: "low", isSample: false, engagement: 0.1 },
      { id: "sample", isSample: true, engagement: 50 },
      { id: "unread", isSample: false, engagement: null },
    ])
    expect(ratings.get("best")?.rating).toBe(10)
    expect(ratings.get("half")?.rating).toBe(5)
    expect(ratings.get("low")?.rating).toBe(1)
    expect(ratings.has("sample")).toBe(false)
    expect(ratings.has("unread")).toBe(false)
  })

  it("writes small numbers with two figures", () => {
    expect(engagementText(0.623)).toBe("0.62")
    expect(engagementText(3.44)).toBe("3.4")
    expect(engagementText(12.6)).toBe("13")
    expect(engagementText(null)).toBe("-")
  })

  it("says what engagement counts, per 100 followers", () => {
    expect(engagementPer100(78.2)).toBe("78 per 100")
    expect(engagementPer100(3.44, { followers: true })).toBe("3.4 per 100 followers")
    expect(engagementPer100(null)).toBe("-")
  })
})

describe("outliers (Part 14)", () => {
  it("measures reels by plays and carousels by likes, against the middle of the others of its kind", () => {
    const reels = [1_000, 1_100, 900, 1_000, 5_000].map((plays, index) => post(`r${index}`, { plays }))
    const carousels = [100, 120, 80, 100, 90, 400].map((likes, index) => post(`c${index}`, { kind: "carousel", plays: null, likes }))
    const times = outlierTimes([...reels, ...carousels])
    expect(times.get("r4")).toBe(5)
    expect(times.get("c5")).toBe(4)
    // 1,000 plays against the other four reels' middle, 1,050.
    expect(times.get("r0")).toBeCloseTo(0.95, 2)
  })

  it("says nothing for a kind with fewer than 5 posts with numbers", () => {
    expect(outlierTimes([post("a"), post("b"), post("c", { plays: 9_000 })]).size).toBe(0)
  })

  it("sorts outliers first when asked, the newest first on a tie", () => {
    const posts = [post("old", { postedAt: "2026-01-01T00:00:00Z" }), post("new", { postedAt: "2026-02-01T00:00:00Z" })]
    expect(sortPosts(posts, "outlier", new Map([["old", 4]])).map((each) => each.code)).toEqual(["old", "new"])
    expect(sortPosts(posts, "plays").map((each) => each.code)).toEqual(["new", "old"])
  })
})

describe("followers (Parts 10, 19 and 20)", () => {
  it("counts the change since the run about a week before the newest", () => {
    const change = followerChange([run(14, 1_000), run(7, 1_200), run(1, 1_300), run(0, 1_500)])
    expect(change?.change).toBe(300)
    expect(followerChange([run(0, 1_500)])).toBeNull()
  })

  it("carries the last four runs' pace to the next round number", () => {
    // 41,200 to 45,600 over 21 days is about 209.5 a day; 50,000 is 4,400 away, so 21 days on.
    const forecast = followerForecast([run(21, 41_200), run(14, 42_900), run(7, 44_100), run(0, 45_600)])
    expect(forecast.state).toBe("growing")
    if (forecast.state !== "growing") return
    expect(forecast.target).toBe(50_000)
    expect(forecast.on.slice(0, 10)).toBe("2026-12-22")
  })

  it("says so when the account is not growing, or there is too little to say", () => {
    expect(followerForecast([run(7, 2_000), run(0, 1_900)]).state).toBe("not-growing")
    expect(followerForecast([run(0, 1_900)]).state).toBe("too-few")
  })

  it("names no date more than five years off, and says a slow pace by the week", () => {
    expect(followerForecast([run(21, 480_000), run(0, 480_012)]).state).toBe("barely")
    expect(followerPaceText(57.4)).toBe("57 followers a day")
    expect(followerPaceText(12 / 21)).toBe("4 followers a week")
    expect(followerPaceText(1 / 21)).toBe("under 1 follower a week")
  })
})

describe("posting gaps (Part 18) and the best time (Part 23)", () => {
  it("names the days since the newest post and the longest gap", () => {
    const gaps = postingGaps([post("a", { postedAt: "2026-11-01T00:00:00Z" }), post("b", { postedAt: "2026-11-21T00:00:00Z" }), post("c", { postedAt: "2026-11-22T00:00:00Z" })], AT)
    expect(gaps.sinceLast).toBe(9)
    expect(gaps.longest?.days).toBe(20)
  })

  it("names the best weekday and hour once there are 10 posts, two a slot", () => {
    const posts = Array.from({ length: 12 }, (_, index) =>
      // Six Tuesdays at 4 PM UTC with 5,000 plays, six Wednesdays at 9 AM with 1,000.
      post(`p${index}`, {
        postedAt: index < 6 ? new Date(Date.UTC(2026, 9, 6 + index * 7, 16)).toISOString() : new Date(Date.UTC(2026, 9, 7 + (index - 6) * 7, 9)).toISOString(),
        plays: index < 6 ? 5_000 : 1_000,
      })
    )
    expect(bestTime(posts, "reel")).toEqual({ day: "Tuesday", hour: 16, average: 5_000 })
    expect(bestTime(posts.slice(0, 9), "reel")).toBeNull()
    expect(hourText(16)).toBe("4 PM")
    expect(hourText(0)).toBe("12 AM")
  })
})

describe("caption length vs plays (Part 24)", () => {
  it("names a band only when it leads the next by a quarter", () => {
    const short = Array.from({ length: 4 }, (_, index) => post(`s${index}`, { caption: "hi", plays: 10_000 }))
    const long = Array.from({ length: 4 }, (_, index) => post(`l${index}`, { caption: "x".repeat(400), plays: 5_000 }))
    expect(captionBands([...short, ...long]).winner).toBe("short")
    const even = Array.from({ length: 4 }, (_, index) => post(`e${index}`, { caption: "x".repeat(400), plays: 9_000 }))
    expect(captionBands([...short, ...even]).winner).toBeNull()
    expect(captionBands(short).enough).toBe(false)
  })
})

describe("paid partnerships and collabs (Part 13)", () => {
  it("counts the posts and names each brand and partner once a post", () => {
    const found = partnerships([
      post("a", { paid: true, sponsors: ["deskco", "deskco"] }),
      post("b", { paid: true, sponsors: ["deskco", "chairly"] }),
      post("c", { coauthors: ["posturelab"] }),
    ])
    expect(found.paid).toBe(2)
    expect(found.collabs).toBe(1)
    expect(found.brands).toEqual([
      { name: "deskco", posts: 2 },
      { name: "chairly", posts: 1 },
    ])
  })
})

describe("what changed between runs (Parts 10 and 21)", () => {
  it("says the profile's changes in words", () => {
    expect(profileChanges({ name: "A", bio: "x", link: "a.com", category: "" }, { name: "A", bio: "y", link: "shop.example.com", category: "Coach" })).toEqual([
      "Bio changed",
      "Link changed to shop.example.com",
      "Category changed to Coach",
    ])
  })

  it("adds posts, plays and followers before the profile", () => {
    const older = run(7, 1_000, { totals: igKindTotals([post("a")]) })
    const newer = run(0, 1_250, { totals: igKindTotals([post("a"), post("b")]), profile: { name: "Desk Fit", bio: "", link: "new.link", category: "" } })
    expect(runChanges(older, newer, String)).toEqual(["1 more reel", "1000 more views on reels", "250 more followers", "Link changed to new.link"])
    expect(runChanges(older, newer, String, "tiktok").slice(0, 2)).toEqual(["1 more video", "1000 more views on videos"])
  })
})

describe("months", () => {
  it("keeps empty months and counts each kind", () => {
    const months = igMonthsOf([post("a", { postedAt: "2026-01-10T00:00:00Z" }), post("b", { kind: "photo", plays: null, postedAt: "2026-03-02T00:00:00Z" })], IG(1_000))
    expect(months.map((month) => month.month)).toEqual(["2026-01", "2026-02", "2026-03"])
    expect(months[2].posts.photo).toBe(1)
    expect(months[1].engagement).toBeNull()
    expect(months[0].engagement).toBe(11)
  })
})

describe("what reading costs (Parts 3, 4 and 16)", () => {
  it("is 71 of the tracker's 100 posts for 10 weekly accounts and 3 daily checks", () => {
    // 10 × 24 / 7 = 34.3, and 3 × 12 = 36: 71 once rounded up.
    expect(trackerDailyNeed(10, 3)).toBe(71)
  })

  it("holds 8 daily checks in 100 posts a day", () => {
    expect(dailyChecksRoom(100)).toBe(8)
    expect(dailyChecksRoom(0)).toBe(0)
  })

  it("reads a 5,000-post account in about 170 days with 29 posts a day left, 50 alone", () => {
    expect(fillDays(4_900, 0, 29)).toBe(169)
    expect(fillDays(4_900, 0, 100)).toBe(49)
    expect(fillDays(10, 0, 0)).toBeNull()
    expect(fillDays(0, 0, 0)).toBe(0)
  })

  it("says when the rest is read", () => {
    expect(restByWords(1, AT)).toBe("rest tomorrow")
    expect(restByWords(2, AT)).toBe("rest by Thursday")
    expect(restByWords(30, AT)).toBe("rest by Dec 31")
  })
})

describe("bought followers warning (Part 25)", () => {
  const peers = [3, 4, 5].map((engagement, index) => ({ id: `p${index}`, isSample: false, followers: 50_000, engagement }))

  it("flags engagement under a quarter of its size band's usual", () => {
    expect(followerWarning({ id: "me", followers: 60_000, engagement: 0.5 }, peers).state).toBe("warn")
    expect(followerWarning({ id: "me", followers: 60_000, engagement: 2 }, peers).state).toBe("fine")
  })

  it("says nothing with fewer than 3 others of its size", () => {
    expect(followerWarning({ id: "me", followers: 2_000_000, engagement: 0.1 }, peers).state).toBe("too-few")
    expect(followerWarning({ id: "me", followers: null, engagement: 1 }, peers).state).toBe("unknown")
  })
})

describe("what is pasted (Parts 5 and 15)", () => {
  it("reads a handle from an @handle, a plain handle or a profile link", () => {
    expect(readAccountInput("@DeskFit")).toEqual({ handle: "deskfit" })
    expect(readAccountInput("desk.fit_2")).toEqual({ handle: "desk.fit_2" })
    expect(readAccountInput("https://www.instagram.com/deskfit/?hl=en")).toEqual({ handle: "deskfit" })
    expect(readAccountInput("instagram.com/deskfit")).toEqual({ handle: "deskfit" })
  })

  it("refuses a post link, another site and a bad handle with a sentence", () => {
    expect(readAccountInput("https://www.instagram.com/reel/Cabc123/")).toHaveProperty("refused")
    expect(readAccountInput("https://youtube.com/@deskfit")).toHaveProperty("refused")
    expect(readAccountInput("desk fit")).toHaveProperty("refused")
  })

  it("takes several, one a line or by commas, each once, and refuses the whole box for one wrong", () => {
    expect(readAccounts("@one, two\n@ONE\n\nthree")).toEqual({ handles: ["one", "two", "three"] })
    expect(readAccounts("@one, not a handle")).toHaveProperty("refused")
  })
})

describe("follower growth's one wording (polish batch 12)", () => {
  it("says the gain and the day it counts from, or that it needs two runs", () => {
    const thisYear = new Date().getFullYear()
    expect(followerGrowthText(1_500, `${thisYear}-11-24T13:00:00.000Z`, 3)).toBe("+1,500 since Nov 24")
    expect(followerGrowthText(null, null, 0)).toBe("Needs two runs")
    expect(followerGrowthText(null, null, 1)).toBe("Needs two runs")
  })

  it("says the followers were not read, not that it needs two runs, once two runs went by without them (Polish/07 Part 36)", () => {
    expect(followerGrowthText(null, null, 2)).toBe("Followers not read yet")
    expect(followerGrowthText(null, null, 4)).toBe("Followers not read yet")
  })
})
