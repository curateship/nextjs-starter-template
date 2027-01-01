import { readDirection, readOneOf, readSearchText } from "@/lib/nav/list-search"
import type { ViralDays, ViralHiddenChannel, ViralProjectScreen } from "@/lib/viral/viral"
import { readStartMs } from "@/lib/viral/viral-breakdown"
import { readSubscriberStep, VIRAL_FIT_CHOICES, VIRAL_SHOWS, VIRAL_SORTS, VIRAL_SOURCES, type ViralFit, type ViralSource } from "@/lib/viral/viral-view"

/**
 * IG Research, the second tool of the Research block
 * (`workspace/docs/ig-research.md`; Tyler, 30 Nov 2026: "I want to take out
 * the research feature from project into a tool"). It opens at
 * `/admin/projects?tool=ig-research` on a list of research projects; one
 * opens with `&research=<id>`. Everything the screen can hold lives in the
 * address, so a reload, Back and a pasted link land on the same place.
 *
 * The keys are its own where another part of the Projects dashboard's
 * address uses the same word for something else: `ig` is the tab (Hooks,
 * Keywords, Sounds; none is Found videos), `saved` is Filter's Show,
 * `media` is the Reels or Carousels dropdown, and `src` is search or pasted.
 */

/** A research project's tabs after Found videos, the first, which has no value. */
export const IG_TABS = ["hooks", "keywords", "sounds"] as const
export type IgTab = "videos" | (typeof IG_TABS)[number]
export const IG_TAB_LABELS: Record<IgTab, string> = { videos: "Found videos", hooks: "Hooks", keywords: "Keywords", sounds: "Sounds" }

export type IgSearch = {
  /** The research project open in the middle. */
  research?: string
  ig?: (typeof IG_TABS)[number]
  /** Reels is the first, with no value. */
  media?: "carousel"
  saved?: (typeof VIRAL_SHOWS)[number]
  /** A find, `instagram:<code>`; on the list, a research project's id; on Keywords, a keyword's id; on Sounds, a sound's id. */
  open?: string
  at?: number
  sort?: (typeof VIRAL_SORTS)[number]
  direction?: "asc" | "desc"
  q?: string
  src?: Exclude<ViralSource, "both">
  keyword?: string
  fit?: ViralFit
  fmin?: number
  fmax?: number
  /** The find whose "same idea, other creators" search fills the middle. */
  same?: string
  /** Found videos narrowed to the reels using one sound. */
  sound?: string
  /** The list's project dropdown: one Content project's research, or `none`. */
  project?: string
}

const ID = /^[A-Za-z0-9-]{1,36}$/
/** A find's key, a keyword's or project's id, or a sound's id (`original:<handle>` for a creator's own audio). */
const KEY = /^[a-z]+:[A-Za-z0-9_@.-]{1,120}$|^[A-Za-z0-9-]{1,64}$/

function readKey(value: unknown) {
  return typeof value === "string" && KEY.test(value) ? value : undefined
}

function readFit(value: unknown): ViralFit | undefined {
  const fit = Number(value)
  return (VIRAL_FIT_CHOICES as readonly number[]).includes(fit) && fit > 0 ? (fit as ViralFit) : undefined
}

/** IG Research's keys read safely from an address; anything unknown is left out. */
export function readIgSearch(search: Record<string, unknown>): IgSearch {
  const out: IgSearch = {}
  if (typeof search.research === "string" && ID.test(search.research)) out.research = search.research
  const tab = readOneOf(search.ig, IG_TABS)
  if (tab) out.ig = tab
  if (search.media === "carousel") out.media = "carousel"
  const saved = readOneOf(search.saved, VIRAL_SHOWS)
  if (saved) out.saved = saved
  const open = readKey(search.open)
  if (open) out.open = open
  const at = readStartMs(search.at)
  if (at) out.at = at
  const sort = readOneOf(search.sort, VIRAL_SORTS)
  if (sort) out.sort = sort
  const direction = readDirection(search.direction)
  if (direction) out.direction = direction
  const q = readSearchText(search.q)
  if (q) out.q = q
  const src = readOneOf(search.src, VIRAL_SOURCES.filter((one) => one !== "both") as Exclude<ViralSource, "both">[])
  if (src) out.src = src
  const keyword = readSearchText(search.keyword)
  if (keyword) out.keyword = keyword
  const fit = readFit(search.fit)
  if (fit) out.fit = fit
  const fmin = readSubscriberStep(search.fmin)
  if (fmin) out.fmin = fmin
  const fmax = readSubscriberStep(search.fmax)
  if (fmax) out.fmax = fmax
  const same = readKey(search.same)
  if (same) out.same = same
  const sound = readKey(search.sound)
  if (sound) out.sound = sound
  if (search.project === "none" || (typeof search.project === "string" && ID.test(search.project))) out.project = search.project
  return out
}

/** One row of the research projects list. */
export type ResearchRow = {
  id: string
  name: string
  contentProjectId: string | null
  contentProjectName: string | null
  keywords: number
  found: number
  /** Finds that were new at their keyword's last search. */
  fresh: number
  lastSearch: string | null
  searching: boolean
  sample: boolean
  /** The daily re-check skips it. */
  paused: boolean
  coverUrl: string | null
  updatedAt: string
  /** Pinned to the top of the list. */
  pinned: boolean
  /** "What do you make, and for whom?", for one filed under no project. */
  topic: string
  /** Only reels posted this many days ago or later. */
  days: ViralDays
  minViews: number
  minScore: number
  /** The most the AI may spend here, in cents, or no limit. */
  spendLimitCents: number | null
  /** The creators whose posts it never shows. */
  hidden: ViralHiddenChannel[]
}

/** A research project open in the middle, as its row in the list has it, for the one record both show. */
export function researchRowOf({ project, keywords, videos, hidden }: ViralProjectScreen): ResearchRow {
  const reads = keywords.flatMap((keyword) => (keyword.ran_at ? [Date.parse(keyword.ran_at)] : []))
  return {
    id: project.id,
    name: project.name,
    contentProjectId: project.content_project_id,
    contentProjectName: project.content_project_name,
    keywords: keywords.length,
    found: videos.length,
    fresh: videos.filter((video) => video.isNew).length,
    lastSearch: reads.length ? new Date(Math.max(...reads)).toISOString() : null,
    searching: keywords.some((keyword) => keyword.status === "queued" || keyword.status === "searching"),
    sample: project.sample,
    paused: project.paused_socials.includes("instagram"),
    coverUrl: project.cover_url,
    updatedAt: project.updated_at,
    pinned: project.pinned,
    topic: project.topic,
    days: project.days,
    minViews: project.min_views,
    minScore: project.min_score,
    spendLimitCents: project.spend_limit_cents,
    hidden,
  }
}

/** How much the reading accounts may still read today, added up. */
export type IgReading = { readers: number; seen: number; perDay: number; left: number }

/** What the list reads in one go. */
export type ResearchList = { projects: ResearchRow[]; reading: IgReading }

/** A research project's settings from its Details; only the fields given change. */
export type ResearchSettings = {
  name?: string
  contentProjectId?: string | null
  topic?: string
  days?: number
  minViews?: number
  minScore?: number
  spendLimitCents?: number | null
  paused?: boolean
}

/** "140 of 200 posts today", or why nothing can be read. */
export function readingWords(reading: IgReading): string {
  if (!reading.readers) return "No reading account yet"
  return `${reading.seen.toLocaleString()} of ${reading.perDay.toLocaleString()} posts today`
}
