import { readIgSearch, type IgSearch } from "@/lib/content-app/ig-research"
import { POST_ORDERS, TRACKER_WORDS, type PostOrder, type TrackerNetwork } from "@/lib/content-app/ig-tracker/ig-tally"
import { readPageSize } from "@/lib/content-app/page-size"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { readDay, TALLY_WINDOWS, VIDEO_KINDS, VIDEO_ORDERS, type TallyRange, type TallyWindow, type VideoKind, type VideoOrder } from "@/lib/content-app/channel-tracker/tally"

/**
 * Where a tool of the Research block shows: the Projects dashboard, at
 * `/admin/projects?tool=yt-channel` (`workspace/docs/tools.md`). Its row
 * picked, the tally open, its tab, its time window and its sort live in the
 * address, so a reload, Back and a pasted link land on the same place.
 */

/**
 * The Research block's tools, a row each, in the block's order. IG Research is
 * the second (Tyler, 30 Nov 2026: "I want to take out the research feature
 * from project into a tool"; `workspace/docs/ig-research.md`), and IG Account
 * Tracker the third (Tyler, 1 Dec 2026: "I want to same channel tracker for
 * youtube but for IG"; `workspace/docs/ig-account-tracker.md`). TikTok
 * Account Tracker is the fourth (Features task Part 3;
 * `workspace/docs/tiktok-account-tracker.md`).
 */
export const TOOLS = ["yt-channel", "ig-research", "ig-account", "tiktok-account"] as const
export type ToolKey = (typeof TOOLS)[number]

/** Each tool's name in its row and its header (Tyler, 28 Nov 2026: "YT Channel Tracker"; 30 Nov 2026: "IG Research"). */
export const TOOL_LABELS: Record<ToolKey, string> = {
  "yt-channel": "YT Channel Tracker",
  "ig-research": "IG Keyword Tracker",
  "ig-account": "IG Account Tracker",
  "tiktok-account": "TikTok Account Tracker",
}

/** The account trackers, IG's and TikTok's: one set of screens, each on its own network. */
export type AccountTool = "ig-account" | "tiktok-account"

export const ACCOUNT_TOOL: Record<TrackerNetwork, AccountTool> = { instagram: "ig-account", tiktok: "tiktok-account" }

/** The network an account tracker follows. */
export function networkOfTool(tool: AccountTool): TrackerNetwork {
  return tool === "tiktok-account" ? "tiktok" : "instagram"
}

export function isAccountTool(tool: ToolKey): tool is AccountTool {
  return tool === "ig-account" || tool === "tiktok-account"
}

/**
 * An IG tally's tabs after Posts, the first, which has no value. Kept under
 * `igtab`, apart from a YT tally's `pane` and Flow's `tab`, so each one's
 * choices stay its own on the Projects dashboard's address.
 */
export const IG_TALLY_TABS = ["months", "runs", "sounds"] as const
export type IgTallyTab = "posts" | (typeof IG_TALLY_TABS)[number]
export const IG_TALLY_TAB_LABELS: Record<IgTallyTab, string> = { posts: "Posts", months: "Months", runs: "Runs", sounds: "Sounds" }

/** An IG tally's Reels / Carousels / Photos choice, under `form`; Reels is the first, with no value. */
export const IG_FORMS = ["carousel", "photo"] as const

/**
 * A tally's tabs. Videos is the first, with no value in the address; the
 * summary is the right panel's while no video is open (Tyler, 29 Nov 2026:
 * "the summary middle panel should be all moved to the right panel"). An old
 * `pane=summary` or `pane=videos` reads as Videos.
 */
export const TALLY_PANES = ["months", "runs"] as const
export type TallyPane = "videos" | (typeof TALLY_PANES)[number]

export const TALLY_PANE_LABELS: Record<TallyPane, string> = { videos: "Videos", months: "Months", runs: "Runs" }

/** The Videos tab's Long / Shorts / Streams choice; Long is the first, with no value. */
export const LIST_KINDS = ["short", "stream"] as const

/** The saved list's project dropdown: one project's tallies, or the ones in none. */
export const NO_PROJECT = "none"

/** A tracker project's two tabs: its channels or accounts, the first, with no value in the address, and their newest videos or posts together (`?feed=new`). */
export type ProjectFeed = "channels" | "new"

/** What a tracker calls what it follows, and what those put up, on a project's tabs and in its ⋮. */
export type FollowedWords = { one: string; many: string; posts: string }

export function followedWords(tool: ToolKey): FollowedWords {
  return isAccountTool(tool) ? { one: "account", many: "accounts", posts: TRACKER_WORDS[networkOfTool(tool)].posts } : { one: "channel", many: "channels", posts: "videos" }
}

export type ToolSearch = Omit<IgSearch, "open" | "q" | "project"> & {
  tool: ToolKey
  /** The page of the list showing, and how many rows it has. */
  page?: number
  size?: number
  /** The tally open in the middle. */
  tally?: string
  pane?: (typeof TALLY_PANES)[number]
  /** The Videos tab's kind; none is Long videos. */
  kind?: (typeof LIST_KINDS)[number]
  /** The time dropdown; none is All time. */
  since?: TallyWindow
  /**
   * Custom dates in the time dropdown, or the month pressed on the Months
   * tab, both days kept, as "2026-11-01". Set together, in place of `since`.
   */
  from?: string
  to?: string
  /** The Videos tab's sort; none is Most viewed. */
  order?: Exclude<VideoOrder, "views">
  /** Words to find: tallies by channel name on the list, videos by title in a tally. */
  q?: string
  /** On the right: the tally picked on the list or in Compare, or the video picked in a tally. */
  open?: string
  /** The saved list's project dropdown: one project's id, or `none`. */
  project?: string
  /** A project's New videos or New posts tab, none being Channels or Accounts. */
  feed?: "new"
  /** New videos' Filter: one channel's tally, none being every channel. Not `tally`, which opens it. */
  channel?: string
  /** New videos' Filter: one kind, none being every kind. Not `kind`, where none is Long videos. */
  vkind?: VideoKind
  /** The tallies compared side by side, ids joined by commas (Part 24). */
  compare?: string
  /** On Runs, the older run compared with the newest. */
  run?: string
  /** IG Account Tracker: the tab, none being Posts. */
  igtab?: (typeof IG_TALLY_TABS)[number]
  /** IG Account Tracker: Carousels or Photos, none being Reels. */
  form?: (typeof IG_FORMS)[number]
  /** IG Account Tracker: the Posts tab's sort, none being Most played. */
  by?: Exclude<PostOrder, "plays">
}

const ID = /^[A-Za-z0-9-]{1,36}$/
/** `open` on a tally is YouTube's own video id, which can hold an underscore ("cPi0_EEQzio"). */
const VIDEO_ID = /^[A-Za-z0-9_-]{1,36}$/

function id(value: unknown, pattern = ID): string | undefined {
  return typeof value === "string" && pattern.test(value) ? value : undefined
}

/** The most tallies compared at once. */
export const COMPARE_MAX = 4

/** The address read safely, or null when it names no tool. */
export function readToolSearch(search: Record<string, unknown>): ToolSearch | null {
  const own = readOwnKeys(search)
  if (!own) return null
  const page = readPage(search.page)
  const size = readPageSize(search.size)
  return { ...own, ...(page ? { page } : {}), ...(size ? { size } : {}) }
}

function readOwnKeys(search: Record<string, unknown>): ToolSearch | null {
  const tool = readOneOf(search.tool, TOOLS)
  if (!tool) return null
  // IG Research reads its own keys (`ig-research.ts`).
  if (tool === "ig-research") return { tool, ...readIgSearch(search) }
  if (isAccountTool(tool)) return readIgAccountSearch(tool, search)
  const out: ToolSearch = { tool }
  for (const key of ["tally", "open", "run"] as const) {
    const value = id(search[key], key === "open" ? VIDEO_ID : ID)
    if (value) out[key] = value
  }
  const project = search.project === NO_PROJECT ? NO_PROJECT : id(search.project)
  if (project) out.project = project
  if (project && search.feed === "new") {
    out.feed = "new"
    const channel = id(search.channel)
    if (channel) out.channel = channel
    const vkind = readOneOf(search.vkind, VIDEO_KINDS)
    if (vkind) out.vkind = vkind
  }
  const pane = readOneOf(search.pane, TALLY_PANES)
  if (pane) out.pane = pane
  const kind = readOneOf(search.kind, LIST_KINDS)
  if (kind) out.kind = kind
  const from = readDay(search.from)
  const to = readDay(search.to)
  if (from && to) {
    // Typed the wrong way round, the two days are swapped rather than showing nothing.
    out.from = from <= to ? from : to
    out.to = from <= to ? to : from
  } else {
    const since = readOneOf(search.since, TALLY_WINDOWS)
    if (since) out.since = since
  }
  const order = readOneOf(search.order, VIDEO_ORDERS)
  if (order && order !== "views") out.order = order
  const q = readSearchText(search.q)
  if (q) out.q = q
  if (typeof search.compare === "string") {
    const ids = [...new Set(search.compare.split(",").filter((each) => ID.test(each)))].slice(0, COMPARE_MAX)
    if (ids.length >= 2) out.compare = ids.join(",")
  }
  return out
}

/** What opens on the right of an IG tally: a post's code, or a sound's id on Sounds (`original:<handle>` for an account's own audio). On New posts, a tally's id and a post's code. */
const IG_OPEN = /^[A-Za-z0-9_:.@-]{1,120}$/

/** An account tracker's keys: the YT tracker's shared ones, and its own tab, kind and sort. */
function readIgAccountSearch(tool: AccountTool, search: Record<string, unknown>): ToolSearch {
  const out: ToolSearch = { tool }
  for (const key of ["tally", "run"] as const) {
    const value = id(search[key])
    if (value) out[key] = value
  }
  if (typeof search.open === "string" && IG_OPEN.test(search.open)) out.open = search.open
  const project = search.project === NO_PROJECT ? NO_PROJECT : id(search.project)
  if (project) out.project = project
  if (project && search.feed === "new") out.feed = "new"
  const tab = readOneOf(search.igtab, IG_TALLY_TABS)
  if (tab) out.igtab = tab
  // TikTok's posts are videos alone, so it has no Carousels or Photos.
  const form = tool === "ig-account" ? readOneOf(search.form, IG_FORMS) : undefined
  if (form) out.form = form
  const by = readOneOf(search.by, POST_ORDERS)
  if (by && by !== "plays") out.by = by
  const from = readDay(search.from)
  const to = readDay(search.to)
  if (from && to) {
    out.from = from <= to ? from : to
    out.to = from <= to ? to : from
  } else {
    const since = readOneOf(search.since, TALLY_WINDOWS)
    if (since) out.since = since
  }
  const q = readSearchText(search.q)
  if (q) out.q = q
  if (typeof search.compare === "string") {
    const ids = [...new Set(search.compare.split(",").filter((each) => ID.test(each)))].slice(0, COMPARE_MAX)
    if (ids.length >= 2) out.compare = ids.join(",")
  }
  return out
}

/** The custom days the address holds, or null. */
export function customRange(search: Pick<ToolSearch, "from" | "to">): TallyRange | null {
  return search.from && search.to ? { from: search.from, to: search.to } : null
}

/** The compared tallies' ids, in the address's order. */
export function comparedIds(search: Pick<ToolSearch, "compare">): string[] {
  return search.compare ? search.compare.split(",") : []
}
