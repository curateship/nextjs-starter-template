import { readOpenSearch } from "@/lib/hooks/use-open-from-link"
import { readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { readPageSize } from "@/lib/content-app/page-size"
import { readAppSetting, YOUTUBE_FAILURES, type AppSetting, type YoutubeFailure } from "@/lib/content-app/app-settings"
import { ACCOUNT_STATUSES, MISSING_DETAILS, type MissingDetail } from "@/lib/social/account-status"
import { NETWORKS, type Network } from "@/lib/social/networks"
import { RETIRED_REASONS } from "@/lib/bans/options"
import { readViralDashboardSearch, VIRAL_SECTIONS } from "@/lib/viral/dashboard-search"
import { readCommentingSearch, type CommentingSearch } from "@/lib/content-app/commenting-search"
import { readToolSearch, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { readEditorSearch, type EditorKey } from "@/lib/content-app/editors"
import type { VaultStatus } from "@/lib/viral/vault"
import { ACTOR_STATUSES, type ActorStatus, NAMED_ASSET_KINDS } from "@/lib/video/assets"
import { readFlowSearch, type FlowSearch } from "@/lib/video/flow/flow-search"
import type { ExtraKind } from "@/lib/video/extras"

/**
 * What the Projects dashboard's address holds (Tyler, 12 Nov 2026: "We need
 * to consolidate projects, voices, accounts, archive and messages into one
 * cohesive 3 panel design"), so a reload, Back or a pasted link opens the
 * same section, project, filters and open row. Projects is the section with
 * no `section`, so `/admin/projects` alone still lands on it.
 */

/**
 * Content's sections (`workspace/docs/content-app.md`, "The Projects
 * dashboard"): Overview, Projects, Accounts and Messages in the Dashboards
 * block, and Research's three lists that belong to no one project, every
 * project's Vault, Hooks and Formats, under its one Viral row, as tabs in the
 * middle (Tyler, 27 Nov 2026: "remove the viral block and add a "Viral" link
 * in the dashboard. Clicking on that link will show 3 middle tabs"). Research itself
 * lives inside each project. Voices and the Archive are each project's: a
 * network's Voices tab and the project's Content tab (Tyler, 27 Nov 2026:
 * "The voice should not be its own sidebar link", "Archive should also not
 * have its own link either"). Assets is the actors and their extras, which
 * had a left menu link of their own (Tyler, 28 Nov 2026: "Merge actor to
 * project. Change "Actor" to "Assets" and put that link in the project's
 * dashboard"). Flow is the flows and their runs, which had a dashboard of
 * their own (Tyler, 28 Nov 2026: "I want to merge flow to projects"; "One Flow
 * row, two tabs").
 */
export const PROJECTS_SECTIONS = ["overview", "projects", "accounts", "messages", "assets", "flow", "vault", "hooks", "formats"] as const
export type ProjectsSection = (typeof PROJECTS_SECTIONS)[number]

/** A section the Dashboards block can hide or move: every one but Overview. */
export type ProjectsListSection = Exclude<ProjectsSection, "overview">
export const PROJECTS_LIST_SECTIONS: readonly ProjectsListSection[] = ["projects", "accounts", "messages", "assets", "flow", "vault", "hooks", "formats"]

/** The sections that are Research's, drawn by its own section screens. */
export const RESEARCH_SECTIONS = VIRAL_SECTIONS
export type ResearchSection = (typeof RESEARCH_SECTIONS)[number]

export function isResearchSection(section: ProjectsSection): section is ResearchSection {
  return (RESEARCH_SECTIONS as readonly string[]).includes(section)
}

export const PROJECTS_SECTION_LABELS: Record<ProjectsSection, string> = {
  overview: "Overview",
  projects: "Projects",
  accounts: "Accounts",
  messages: "Messages",
  assets: "Assets",
  flow: "Flow",
  vault: "Vault",
  hooks: "Hooks",
  formats: "Formats",
}

/** An account's importance, as Accounts' Filter names it. */
const IMPORTANCE = ["important", "throwaway"] as const

/** Accounts' Filter value for an account retired before reasons were kept. */
export const REASON_NOT_RECORDED = "not_recorded"
const REASONS = [...RETIRED_REASONS, REASON_NOT_RECORDED] as const

export type ProjectsSearch = Partial<Omit<CommentingSearch, "project" | "open">> &
  Partial<Omit<ToolSearch, "project" | "open" | "q">> & {
  /** A row of the Editors block showing in the middle (`editors.ts`, `editors-block.md`). */
  editor?: EditorKey
  /** The setting the left ⋮ opens on, once: it leaves the address as it opens (`where-settings-live.md`). */
  settings?: AppSetting
  /** Why a trip to Google to connect a YouTube channel failed, said in the ⋮ at YouTube. */
  youtube_error?: YoutubeFailure
  section?: Exclude<ProjectsSection, "projects">
  /**
   * Vault, Hooks and Formats: one project, from a saved view that holds one; Flow's Runs: its Filter's project. The other sections show every project's rows: the Projects block
   * that narrowed them is gone (Tyler, 27 Nov 2026: "Remove projects block.
   * List row only").
   */
  project?: string
  /** The row open on the right. */
  open?: string
  /** Words to find, in the section showing. */
  q?: string
  /** The page of a long list, and how many rows a page has when not the rows per page setting. */
  page?: number
  size?: number
  /** Accounts and Messages: one network. */
  platform?: Network
  /** Accounts: the Retired tab; In use when absent. Vault: "board" in place of the list. */
  show?: "retired" | "board"
  /** Projects: Active or Paused. Accounts: one status, or "unknown" for those the app cannot tell yet. Vault: one idea status. */
  status?: ProjectStatus | AccountStatusFilter | VaultStatus
  /** Hooks: one hook type. */
  type?: string
  /** Accounts: important or throwaway. */
  importance?: (typeof IMPORTANCE)[number]
  /** Accounts: one tag of its profile or phone. */
  tag?: string
  /** Accounts' Retired tab: why it was retired. */
  reason?: (typeof REASONS)[number]
  /** Accounts: one thing the account has no copy of (Features/16, Part 10). */
  missing?: MissingDetail
  /** Assets: one kind of extra; none is Actors. */
  asset?: ExtraKind
  /** Assets' Actors: one status, from Filter. */
  actor?: ActorStatus
} & Omit<FlowSearch, "open" | "q" | "project">

/** What a project can be (Tyler, 1 Jan 2027: "Active, Paused"). Paused stops its accounts from posting. */
export const PROJECT_STATUSES = ["active", "paused"] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = { active: "Active", paused: "Paused" }

const ID = /^[A-Za-z0-9-]{1,36}$/

/** Accounts' Filter and its Retired tab, on the Projects dashboard and on a network's Accounts tab. */
export type AccountsFilter = Pick<ProjectsSearch, "importance" | "tag" | "reason" | "status" | "missing"> & { show?: "retired" }

/**
 * Accounts' Status choices: every status, then "unknown" for an account whose
 * status the app cannot tell yet, so Overview's Accounts by status adds up to
 * every account in use (polish batch 16).
 */
export const ACCOUNT_STATUS_FILTERS = [...ACCOUNT_STATUSES, "unknown"] as const
export type AccountStatusFilter = (typeof ACCOUNT_STATUS_FILTERS)[number]

/** Accounts' Filter read safely from an address. Status here is an account's status. */
export function readAccountsFilter(search: Record<string, unknown>): AccountsFilter {
  const out: AccountsFilter = {}
  if (search.show === "retired") out.show = "retired"
  const status = readOneOf(search.status, ACCOUNT_STATUS_FILTERS)
  if (status) out.status = status
  const importance = readOneOf(search.importance, IMPORTANCE)
  if (importance) out.importance = importance
  const tag = readSearchText(search.tag)
  if (tag) out.tag = tag
  const reason = readOneOf(search.reason, REASONS)
  if (reason) out.reason = reason
  const missing = readOneOf(search.missing, MISSING_DETAILS)
  if (missing) out.missing = missing
  return out
}


function readPaging(search: Record<string, unknown>): Pick<ProjectsSearch, "page" | "size"> {
  const page = readPage(search.page)
  const size = readPageSize(search.size)
  return { ...(page ? { page } : {}), ...(size ? { size } : {}) }
}

/** The address read safely: anything unknown falls back to the default. */
export function readProjectsSearch(search: Record<string, unknown>): ProjectsSearch {
  // A commenting block's list (`commenting-search.ts`), which reads its own keys.
  const commenting = readCommentingSearch(search)
  if (commenting) return commenting
  // A tool of the Research block (`tools-search.ts`), which reads its own keys.
  const tool = readToolSearch(search)
  if (tool) return tool
  // An editor of the Editors block (`editors.ts`), which reads its own keys.
  const editor = readEditorSearch(search)
  if (editor) return editor
  const out: ProjectsSearch = {}
  const settings = readAppSetting(search.settings, "projects")
  if (settings) out.settings = settings
  const failure = settings === "youtube" ? readOneOf(search.youtube_error, YOUTUBE_FAILURES) : undefined
  if (failure) out.youtube_error = failure
  // Voices and Archive, sections before 27 Nov 2026, land on Projects as anything unknown does.
  const section = readOneOf(search.section, ["overview", "accounts", "messages", "assets", "flow", "vault", "hooks", "formats"] as const)
  if (section) out.section = section
  // Flow reads its own keys, as its dashboard did (`flow-search.ts`); `project` is Runs' Filter.
  if (section === "flow") return { section, ...readFlowSearch(search) }
  // Research's sections read their own keys, as its dashboard did (`dashboard-search.ts`).
  if (section && isResearchSection(section)) {
    const research = readViralDashboardSearch(search)
    if (research.project) out.project = research.project
    if (research.open) out.open = research.open
    if (research.q) out.q = research.q
    if (research.status) out.status = research.status
    if (research.tag) out.tag = research.tag
    if (research.type) out.type = research.type
    if (research.show) out.show = research.show
    Object.assign(out, readPaging(search))
    return out
  }
  const { open } = readOpenSearch(search)
  if (open && ID.test(open)) out.open = open
  const q = readSearchText(search.q)
  if (q) out.q = q
  Object.assign(out, readPaging(search))
  const platform = readOneOf(search.platform, NETWORKS)
  if (platform) out.platform = platform
  if (section) Object.assign(out, readAccountsFilter(search))
  else {
    const status = readOneOf(search.status, PROJECT_STATUSES)
    if (status) out.status = status
  }
  if (section === "assets") {
    const asset = readOneOf(search.asset, NAMED_ASSET_KINDS)
    if (asset) out.asset = asset
    const actor = readOneOf(search.actor, ACTOR_STATUSES)
    if (actor && !asset) out.actor = actor
  }
  return out
}

export function sectionOf(search: ProjectsSearch): ProjectsSection {
  return search.section ?? "projects"
}

/** The address for a section picked in the Dashboards block or Viral's tabs: a fresh start in that section. */
export function sectionSearch(section: ProjectsSection): ProjectsSearch {
  return section === "projects" ? {} : { section }
}
