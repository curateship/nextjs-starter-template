import type * as React from "react"

import { DASHBOARD_ROWS_PER_PAGE_OPTIONS } from "@/lib/custom-shell"
import { readDirection, readOneOf, readPage, readSearchText } from "@/lib/nav/list-search"
import { MILESTONE_STANDINGS, type MilestoneStanding } from "@/lib/project/milestones"
import { readId } from "@/lib/project/read-id"

/**
 * A project page's three dashboards, picked in the fixed Dashboards block on
 * its left page (Tyler, 16 Nov 2026: "remove the notes and milestone block
 * and instead create a dashboards for it. Also need to create a fixed block
 * for link dashboards", the links being Tasks, Notes and Milestones). Each
 * keeps the left page and puts its own list in the middle and its open row
 * on the right.
 */
export const PROJECT_SECTIONS = ["tasks", "notes", "milestones"] as const
export type ProjectSection = (typeof PROJECT_SECTIONS)[number]

export const PROJECT_SECTION_LABEL: Record<ProjectSection, string> = {
  tasks: "Tasks",
  notes: "Notes",
  milestones: "Milestones",
}

export function readProjectSection(value: unknown): ProjectSection | undefined {
  return PROJECT_SECTIONS.includes(value as ProjectSection) ? (value as ProjectSection) : undefined
}

/**
 * What an address says of a project page's dashboards: which one, the row open
 * on Notes or Milestones, and that list's search, filters, sort and page. On
 * Tasks the same `q` is the task search, which `readTaskFilters` reads.
 */
export type SectionSearch = {
  /** Left out, the address is on Tasks. */
  section?: ProjectSection
  open?: string
  q?: string
  sort?: string
  direction?: "asc" | "desc"
  page?: number
  size?: number
  /** Notes: who wrote it, and whether it is pinned. */
  writer?: string
  pinned?: "yes" | "no"
  /** Milestones: where it stands, or all of them. Left out, the finished ones are hidden. */
  standing?: MilestoneStanding | "all"
}

/** What a dashboard of its own list leaves behind when another is picked. */
export const LIST_KEYS = ["open", "q", "sort", "direction", "page", "size", "writer", "pinned", "standing", "note", "milestone"] as const

/**
 * Reads them. Links made before 1 Jan 2027 name what they open: a # link's
 * `?note=` opens it on Notes and `?milestone=` on Milestones.
 */
export function readSectionSearch(search: Record<string, unknown>): SectionSearch {
  const linked = (["note", "milestone"] as const).find((kind) => readId(search[kind]))
  const section = readProjectSection(search.section) ?? (linked && (linked === "note" ? "notes" : "milestones"))
  if (!section || section === "tasks") return {}
  const read: SectionSearch = {
    section,
    open: readId(search.open) ?? (linked && readId(search[linked])),
    q: readSearchText(search.q),
    sort: typeof search.sort === "string" ? search.sort.slice(0, 20) : undefined,
    direction: readDirection(search.direction),
    page: readPage(search.page),
    size: DASHBOARD_ROWS_PER_PAGE_OPTIONS.find((size) => size === Number(search.size)),
    ...(section === "notes"
      ? { writer: readId(search.writer), pinned: readOneOf(search.pinned, ["yes", "no"]) }
      : { standing: readOneOf(search.standing, [...MILESTONE_STANDINGS, "all"]) }),
  }
  return Object.fromEntries(Object.entries(read).filter(([, value]) => value !== undefined))
}

/** How a dashboard of the project page draws into its frame. */
export type SectionFrame = (panels: {
  middle: React.ReactNode
  right: React.ReactNode
  /** The row that was clicked: a phone brings the right panel forward for it. */
  showRightFor?: string
}) => React.ReactNode

/** The dashboard a project's page showed last in this browser, per project. */
export const projectSectionKey = (projectId: string) => `project-page-section-${projectId}`

/** The Dashboards block's own settings, kept on the block in the page. */
export type SectionSettings = { hidden?: string[]; order?: string[] }

/** The dashboards in the order dragged in the block's ⋮; any not in it follow in the usual order. */
export function orderedSections(order: readonly string[] | undefined): ProjectSection[] {
  const saved = (order ?? []).filter((key): key is ProjectSection => PROJECT_SECTIONS.includes(key as ProjectSection))
  return [...new Set([...saved, ...PROJECT_SECTIONS])]
}
