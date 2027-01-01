import { CONTENT_KINDS, type ContentKind } from "@/lib/archive/items"
import { CONTENT_STATUSES, type ContentStatus } from "@/lib/video/project-videos"

/**
 * What the Archive keeps in its address (`workspace/docs/archive.md`): the
 * project picked on the left, the open item, and the middle panel's tab,
 * search and filters. A pasted link opens the same view.
 */
export type ArchiveSearch = {
  project?: string
  open?: string
  /** The middle panel's What kind: every kind, or one of them, Shorts included. */
  kind?: ContentKind
  q?: string
  /**
   * "views" puts the most watched first (part 24). "biggest" puts the videos
   * that would free the most space once Archived first (archived-videos.md).
   */
  sort?: "views" | "biggest"
  /** "source" groups items under the Video project they came from (part 25). */
  group?: "source"
  /** "1" shows the project's Bin (part 30). */
  bin?: "1"
  /**
   * Content's Status: Draft, Exported, Posted or Archived, the one status the
   * editor's lists say too, or an upload's Uploaded, worked out from exports and posts (content-status.md;
   * Tyler, 9 Dec 2026: "one unified status in the video editor and the
   * content dashboard"). None shows every one. `stage` in the address, since
   * a network's Accounts tab has a `status` of its own.
   */
  stage?: ContentStatus
}

const ID = /^[A-Za-z0-9-]{1,36}$/

/** The router reads `?bin=1` as the number 1, and a link may say "1". Both count. */
const isOne = (value: unknown) => value === 1 || value === "1"

export function readArchiveSearch(raw: Record<string, unknown>): ArchiveSearch {
  const out: ArchiveSearch = {}
  if (typeof raw.project === "string" && ID.test(raw.project)) out.project = raw.project
  if (typeof raw.open === "string" && ID.test(raw.open)) out.open = raw.open
  if (typeof raw.kind === "string" && (CONTENT_KINDS as readonly string[]).includes(raw.kind)) out.kind = raw.kind as ContentKind
  if (typeof raw.q === "string" && raw.q.trim()) out.q = raw.q.slice(0, 120)
  if (raw.sort === "views" || raw.sort === "biggest") out.sort = raw.sort
  if (raw.group === "source") out.group = "source"
  if (isOne(raw.bin)) out.bin = "1"
  if (typeof raw.stage === "string" && (CONTENT_STATUSES as readonly string[]).includes(raw.stage)) out.stage = raw.stage as ContentStatus
  // Status is the one control for posted (Polish/13 Part 11): a link or a saved view kept from the Filter's old
  // "Not posted yet" row opens on Exported.
  else if (raw.posted === "no") out.stage = "exported"
  return out
}

/** The saved views' kind: a view belongs to one project's archive. */
export const ARCHIVE_VIEW_KIND = "archive"

/** The filters a saved view keeps: only the ones set. */
export const ARCHIVE_FILTER_KEYS = ["kind", "stage", "q", "sort", "group"] as const

export function keptArchiveFilters(filters: Record<string, unknown>): Record<string, string> {
  const read = readArchiveSearch(filters)
  return Object.fromEntries(ARCHIVE_FILTER_KEYS.flatMap((key) => (read[key] ? [[key, read[key] as string]] : [])))
}

/** How many filters the Filter button counts. The tab and the search have their own controls. */
export function archiveFilterCount(search: ArchiveSearch): number {
  return [search.sort, search.group].filter(Boolean).length
}

/**
 * The Archive's keys on a project's own page (part 21): the middle panel's
 * filters, beside `?archive=1` or on a plain address that opens Content.
 */
export function readProjectArchiveSearch(raw: Record<string, unknown>, opensContent = false): Omit<ArchiveSearch, "project" | "open"> & { archive?: "1" } {
  const archive = isOne(raw.archive)
  if (!archive && !opensContent) return {}
  const { project: _project, open: _open, ...rest } = readArchiveSearch(raw)
  return archive ? { archive: "1", ...rest } : rest
}
