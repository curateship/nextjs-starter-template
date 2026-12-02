import { describe, expect, it } from "vitest"

import { igProjectTally, NO_PROJECT_NAME, projectSums, ytProjectTally, type ProjectTally } from "@/lib/content-app/channel-tracker/project-sums"
import { NO_PROJECT } from "@/lib/content-app/channel-tracker/tools-search"
import { igKindTotals, type IgTallyListRow } from "@/lib/content-app/ig-tracker/ig-tally"
import type { TallyListRow } from "@/server/content-app/channel-tracker/tallies"

function tally(id: string, over: Partial<ProjectTally> = {}): ProjectTally {
  return {
    id,
    title: id,
    avatarUrl: null,
    projectId: null,
    projectName: null,
    isSample: false,
    lastRunAt: "2026-12-01T00:00:00.000Z",
    videos: 0,
    views: 0,
    earned: null,
    monetized: false,
    ...over,
  }
}

describe("projectSums", () => {
  it("pools every view over every video of a project's tallies", () => {
    const [walks] = projectSums([
      tally("a", { projectId: "p1", projectName: "Walks", videos: 20, views: 10_000 }),
      tally("b", { projectId: "p1", projectName: "Walks", videos: 5, views: 5_000 }),
    ])
    expect(walks.id).toBe("p1")
    expect(walks.channels).toHaveLength(2)
    // 15,000 views over 25 videos, not the average of each tally's average (500 and 1,000).
    expect(walks.viewsPerVideo).toBe(600)
    expect(walks.channels.map((channel) => channel.id)).toEqual(["b", "a"])
  })

  it("counts the sample as a tally under No project but leaves its made-up numbers out", () => {
    const sums = projectSums([tally("sample", { isSample: true, videos: 20, views: 1_000_000 }), tally("plain", { videos: 2, views: 200 }), tally("walks", { projectId: "p1", projectName: "Walks", videos: 1, views: 10 })])
    expect(sums.map((sum) => sum.id)).toEqual(["p1", NO_PROJECT])
    const none = sums[1]
    expect(none.name).toBe(NO_PROJECT_NAME)
    expect(none.channels).toHaveLength(2)
    expect(none.viewsPerVideo).toBe(100)
    expect(none.channels.find((channel) => channel.id === "sample")?.viewsPerVideo).toBeNull()
  })

  it("has no figure for a project whose only tally is the sample or not read yet", () => {
    const [sampleOnly] = projectSums([tally("sample", { isSample: true, videos: 20, views: 1_000 })])
    expect(sampleOnly.viewsPerVideo).toBeNull()
    const [unread] = projectSums([tally("new", { projectId: "p2", projectName: "New", lastRunAt: null })])
    expect(unread.viewsPerVideo).toBeNull()
    expect(unread.channels[0].read).toBe(false)
  })

  it("files a tally whose project is gone under No project", () => {
    const [none] = projectSums([tally("orphan", { projectId: "gone", projectName: null, videos: 1, views: 50 })])
    expect(none.id).toBe(NO_PROJECT)
  })

  it("puts projects A to Z with No project last, and leaves out projects with no tallies", () => {
    const sums = projectSums([tally("x", { projectId: "p2", projectName: "Zoo" }), tally("y"), tally("z", { projectId: "p1", projectName: "Apple" })])
    expect(sums.map((sum) => sum.name)).toEqual(["Apple", "Zoo", NO_PROJECT_NAME])
  })
})

describe("a tally as a project counts it", () => {
  it("counts a YouTube channel's every side and adds up what it earned", () => {
    const row = {
      id: "c",
      title: "Walks",
      avatarUrl: null,
      projectId: null,
      projectName: null,
      isSample: false,
      lastRunAt: null,
      totals: { long: { videos: 10, views: 1_000 }, short: { videos: 10, views: 9_000 }, stream: { videos: 5, views: 5_000 } },
      dollars: { long: 120.5, short: 0, stream: null },
      monetized: { long: true, short: false, stream: false },
    } as unknown as TallyListRow
    expect(ytProjectTally(row)).toMatchObject({ videos: 25, views: 15_000, earned: 120.5, monetized: true })
    expect(ytProjectTally({ ...row, dollars: { long: null, short: null, stream: null } }).earned).toBeNull()
  })

  it("counts an Instagram account's reels alone, with no money", () => {
    const totals = igKindTotals([])
    totals.reel = { posts: 4, plays: 8_000, likes: 0, comments: 0, counted: 0 }
    totals.carousel = { posts: 9, plays: 0, likes: 500, comments: 0, counted: 9 }
    const row = { id: "a", name: "Desk", avatarUrl: null, projectId: "p1", projectName: "Walks", isSample: false, lastRunAt: null, totals } as unknown as IgTallyListRow
    expect(igProjectTally(row)).toMatchObject({ title: "Desk", videos: 4, views: 8_000, earned: null, monetized: false })
  })
})
