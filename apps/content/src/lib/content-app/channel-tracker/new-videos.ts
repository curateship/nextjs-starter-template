import type { TallyWindow, VideoKind } from "@/lib/content-app/channel-tracker/tally"
import type { TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"

/** How many videos the New videos tab shows at first, and how many Load more adds. */
export const NEW_VIDEOS_PAGE = 60
/** The most it shows: the tab is for what is new, and each channel's own tally holds the rest. */
export const NEW_VIDEOS_MOST = 1200

/** The New videos table's headings, each one a sort. */
export const NEW_VIDEO_COLUMNS = ["title", "views", "length", "posted"] as const
export type NewVideoColumn = (typeof NEW_VIDEO_COLUMNS)[number]
export type NewVideoSort = { sort: NewVideoColumn; direction: "asc" | "desc" }

/** What the tab opens on. */
export const NEWEST_FIRST: NewVideoSort = { sort: "posted", direction: "desc" }

/** The Filter's Sort row: every heading both ways but `NEWEST_FIRST`, which is the row's first choice. */
export const NEW_VIDEO_SORT_LABELS = {
  "posted:asc": "Oldest first",
  "views:desc": "Most viewed",
  "views:asc": "Least viewed",
  "length:desc": "Longest",
  "length:asc": "Shortest",
  "title:asc": "Title, A to Z",
  "title:desc": "Title, Z to A",
} as const satisfies Partial<Record<`${NewVideoColumn}:${NewVideoSort["direction"]}`, string>>
type NewVideoSortKey = keyof typeof NEW_VIDEO_SORT_LABELS

/** A sort as its row's value; none is newest first. */
export function sortKeyOf({ sort, direction }: NewVideoSort): NewVideoSortKey | undefined {
  const key = `${sort}:${direction}`
  return key in NEW_VIDEO_SORT_LABELS ? (key as NewVideoSortKey) : undefined
}

export function sortOfKey(key: NewVideoSortKey | undefined): NewVideoSort {
  if (!key) return NEWEST_FIRST
  const [sort, direction] = key.split(":") as [NewVideoColumn, NewVideoSort["direction"]]
  return { sort, direction }
}

/** The tab's Filter; one left out shows every one. */
export type NewVideoFilters = {
  /** One channel's tally. */
  channel?: string
  kind?: VideoKind
  since?: TallyWindow
}

/** The trackers a project has a time each day in, each its own (`drizzle/0325`). */
export type DailyTracker = "youtube" | TrackerNetwork

/** A time each day on the clock of a time zone. */
export type DailyTime = { minuteOfDay: number; timeZone: string }

/** How reading a project's channels or accounts for what is new stands, for its page. */
export type ProjectReadsState = {
  /** How many are being read now, or wait their turn. */
  reading: number
  /** The ones whose last read failed, by name; each one's tally says why. */
  failed: string[]
  /** The time each day, or null for none. */
  daily: (DailyTime & { nextRunAt: string }) | null
  /** What else the line under the header says, such as how many wait for tomorrow. */
  notes?: string[]
}

/** "@a, @b, @c and 2 more", for a line naming channels or accounts. */
export function someNames(names: readonly string[]): string {
  const more = names.length - 3
  return `${names.slice(0, 3).join(", ")}${more > 0 ? ` and ${more.toLocaleString("en-US")} more` : ""}`
}

/** The time the daily read starts on when it is switched on, 8:00 AM. */
export const DAILY_READ_START = 8 * 60

/** 450 as a time box holds it, "07:30". */
export function timeBoxValue(minuteOfDay: number): string {
  return `${String(Math.floor(minuteOfDay / 60)).padStart(2, "0")}:${String(minuteOfDay % 60).padStart(2, "0")}`
}

/** 450 as the rest of the app writes a time, "7:30 AM". */
export function clockWords(minuteOfDay: number): string {
  return new Date(minuteOfDay * 60_000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
}

/** "07:30" as minutes past midnight, or null for a box emptied or half typed. */
export function minuteOfTimeBox(value: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(value)
  if (!match) return null
  const minute = Number(match[1]) * 60 + Number(match[2])
  return Number(match[1]) < 24 && Number(match[2]) < 60 ? minute : null
}

const DAY_MS = 24 * 60 * 60_000

/** When a channel was last read, and the read before that one; null for a read it has not had. */
export type ChannelReads = { lastReadAt: string | null; readBeforeAt: string | null }

/**
 * Whether a video is new as of its channel's last read, for the New chip
 * (Tyler, 25 Dec 2026: "for new videos within the last scrape (1 day ago if
 * its on)"). With New videos every day on, it went up in the day before the
 * last read, however long ago the read before that was. With it off, it went
 * up since the read before the last one, so a channel read only once has none.
 */
export function newAtLastRead(postedAt: string, { lastReadAt, readBeforeAt }: ChannelReads, daily: boolean): boolean {
  if (daily) return lastReadAt !== null && Date.parse(postedAt) > Date.parse(lastReadAt) - DAY_MS
  return readBeforeAt !== null && Date.parse(postedAt) > Date.parse(readBeforeAt)
}
