import { readIgSearch, type IgSearch } from "@/lib/content-app/ig-research"
import { readOneOf, readSearchText } from "@/lib/nav/list-search"
import { readDay, TALLY_WINDOWS, VIDEO_ORDERS, type TallyRange, type TallyWindow, type VideoOrder } from "@/lib/content-app/channel-tracker/tally"

/**
 * Where a tool of the Tools block shows: the Projects dashboard, at
 * `/admin/projects?tool=yt-channel` (`workspace/docs/tools.md`). Its row
 * picked, the tally open, its tab, its time window and its sort live in the
 * address, so a reload, Back and a pasted link land on the same place.
 */

/**
 * The Tools block's tools, a row each, in the block's order. IG Research is
 * the second (Tyler, 30 Nov 2026: "I want to take out the research feature
 * from project into a tool"; `workspace/docs/ig-research.md`).
 */
export const TOOLS = ["yt-channel", "ig-research"] as const
export type ToolKey = (typeof TOOLS)[number]

/** Each tool's name in its row and its header (Tyler, 28 Nov 2026: "YT Channel Tracker"; 30 Nov 2026: "IG Research"). */
export const TOOL_LABELS: Record<ToolKey, string> = { "yt-channel": "YT Channel Tracker", "ig-research": "IG Research" }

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

export type ToolSearch = Omit<IgSearch, "open" | "q" | "project"> & {
  tool: ToolKey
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
  /** The tallies compared side by side, ids joined by commas (Part 24). */
  compare?: string
  /** On Runs, the older run compared with the newest. */
  run?: string
}

const ID = /^[A-Za-z0-9-]{1,36}$/

function id(value: unknown): string | undefined {
  return typeof value === "string" && ID.test(value) ? value : undefined
}

/** The most tallies compared at once. */
export const COMPARE_MAX = 4

/** The address read safely, or null when it names no tool. */
export function readToolSearch(search: Record<string, unknown>): ToolSearch | null {
  const tool = readOneOf(search.tool, TOOLS)
  if (!tool) return null
  // IG Research reads its own keys (`ig-research.ts`).
  if (tool === "ig-research") return { tool, ...readIgSearch(search) }
  const out: ToolSearch = { tool }
  for (const key of ["tally", "open", "run"] as const) {
    const value = id(search[key])
    if (value) out[key] = value
  }
  const project = search.project === NO_PROJECT ? NO_PROJECT : id(search.project)
  if (project) out.project = project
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

/** The custom days the address holds, or null. */
export function customRange(search: Pick<ToolSearch, "from" | "to">): TallyRange | null {
  return search.from && search.to ? { from: search.from, to: search.to } : null
}

/** The compared tallies' ids, in the address's order. */
export function comparedIds(search: Pick<ToolSearch, "compare">): string[] {
  return search.compare ? search.compare.split(",") : []
}
