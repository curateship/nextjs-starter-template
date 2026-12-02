import { VIDEO_KINDS } from "@/lib/content-app/channel-tracker/tally"
import { NO_PROJECT } from "@/lib/content-app/channel-tracker/tools-search"
import type { IgTallyListRow } from "@/lib/content-app/ig-tracker/ig-tally"
import type { TallyListRow } from "@/server/content-app/channel-tracker/tallies"

/**
 * One saved tally as a project's row counts it, from either tracker:
 * YT Channel Tracker's channels (`ytProjectTally`) or IG Account Tracker's
 * accounts (`igProjectTally`).
 */
export type ProjectTally = {
  id: string
  title: string
  avatarUrl: string | null
  projectId: string | null
  projectName: string | null
  isSample: boolean
  lastRunAt: string | null
  /** The videos its views are counted over: every video on YouTube, reels alone on Instagram. */
  videos: number
  views: number
  /** What it earned on every side added up; null with no CPM on any side, and always on Instagram. */
  earned: number | null
  /** Whether any side is past YouTube's bar; none is "Not monetized". */
  monetized: boolean
}

/** A YouTube channel: every view over every video, long videos, Shorts and live streams pooled. */
export function ytProjectTally(row: TallyListRow): ProjectTally {
  const priced = VIDEO_KINDS.map((kind) => row.dollars[kind]).filter((dollars): dollars is number => dollars !== null)
  return {
    id: row.id,
    title: row.title,
    avatarUrl: row.avatarUrl,
    projectId: row.projectId,
    projectName: row.projectName,
    isSample: row.isSample,
    lastRunAt: row.lastRunAt,
    videos: VIDEO_KINDS.reduce((sum, kind) => sum + row.totals[kind].videos, 0),
    views: VIDEO_KINDS.reduce((sum, kind) => sum + row.totals[kind].views, 0),
    earned: priced.length ? priced.reduce((total, dollars) => total + dollars, 0) : null,
    monetized: VIDEO_KINDS.some((kind) => row.monetized[kind]),
  }
}

/**
 * An Instagram account: every view over every reel, as its list's Avg views
 * counts, since carousels and photos have no views. Instagram has no money
 * (Tyler, 1 Dec 2026: "IG does have not CPM so we can remove that").
 */
export function igProjectTally(row: IgTallyListRow): ProjectTally {
  return {
    id: row.id,
    title: row.name,
    avatarUrl: row.avatarUrl,
    projectId: row.projectId,
    projectName: row.projectName,
    isSample: row.isSample,
    lastRunAt: row.lastRunAt,
    videos: row.totals.reel.posts,
    views: row.totals.reel.plays,
    earned: null,
    monetized: false,
  }
}

export type ProjectChannel = {
  id: string
  title: string
  avatarUrl: string | null
  isSample: boolean
  read: boolean
  /** Every view over every video; null for the sample and a tally with nothing read. */
  viewsPerVideo: number | null
  earned: number | null
  monetized: boolean
}

/**
 * One row of a tracker's Projects table (Tyler, 2 Dec 2026: "a project table
 * instead of all the channels. The projects table can show how many channels
 * are in it. Average views per video as a whole", then of IG Account
 * Tracker, "do the same feature").
 */
export type ProjectSum = {
  /** The project's id, or `NO_PROJECT` for the tallies filed under none. */
  id: string
  name: string
  channels: ProjectChannel[]
  /** Every view on every tally over every video, pooled ("as a whole"). */
  viewsPerVideo: number | null
}

/** A project's median views a video, worked by the database; a null project is the tallies filed under none. */
export type ProjectMedian = { projectId: string | null; median: number }

export const NO_PROJECT_NAME = "No project"

/** The project a tally is filed under, or No project when it is filed under none or its project is gone. */
export function tallyProject(tally: { projectId: string | null; projectName: string | null }): { id: string; name: string } {
  return tally.projectId && tally.projectName ? { id: tally.projectId, name: tally.projectName } : { id: NO_PROJECT, name: NO_PROJECT_NAME }
}

/** Views over videos, or null with no videos or no views read. */
function perVideo(videos: number, views: number): number | null {
  return videos > 0 && views > 0 ? views / videos : null
}

/**
 * The saved tallies gathered by project. A tally whose project is gone reads
 * as filed under none, as the lists did. The sample's made-up numbers count
 * as a tally but never in the figures, as the Ratings leave them out.
 * Tallies run best views a video first; No project is last.
 */
export function projectSums(rows: readonly ProjectTally[]): ProjectSum[] {
  // Each project's videos and views over its tallies, the sample left out, for its views a video.
  const byProject = new Map<string, { id: string; name: string; channels: ProjectChannel[]; videos: number; views: number }>()
  for (const row of rows) {
    const filed = tallyProject(row)
    const sum = byProject.get(filed.id) ?? { ...filed, channels: [], videos: 0, views: 0 }
    sum.channels.push({
      id: row.id,
      title: row.title,
      avatarUrl: row.avatarUrl,
      isSample: row.isSample,
      read: row.lastRunAt !== null,
      viewsPerVideo: row.isSample ? null : perVideo(row.videos, row.views),
      earned: row.earned,
      monetized: row.monetized,
    })
    if (!row.isSample) {
      sum.videos += row.videos
      sum.views += row.views
    }
    byProject.set(filed.id, sum)
  }
  const out: ProjectSum[] = [...byProject.values()].map((sum) => ({
    id: sum.id,
    name: sum.name,
    viewsPerVideo: perVideo(sum.videos, sum.views),
    channels: sum.channels.sort((a, b) => (b.viewsPerVideo ?? -1) - (a.viewsPerVideo ?? -1) || a.title.localeCompare(b.title)),
  }))
  return out.sort((a, b) => Number(a.id === NO_PROJECT) - Number(b.id === NO_PROJECT) || a.name.localeCompare(b.name))
}
