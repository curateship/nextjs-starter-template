import { BriefcaseBusinessIcon, CalendarClockIcon, InboxIcon, TrendingUpIcon, UsersIcon, type LucideIcon } from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Jobs dashboard's left page, one per site, and its Overview widgets (task
 * jobs/01, Part 1), the same shape as the Events dashboard's
 * (`events-dashboard-page.ts`). The page's own "/" blocks keep no values: each
 * draws what the dashboard already knows. The editor and the server both clean
 * a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed, as the Events dashboard's is. */
export const JOBS_SECTIONS_NODE = "noteJobsSections"

/** Needs you: the jobs and changes waiting for an answer, longest first. */
export const JOBS_NEEDS_NODE = "noteJobsNeeds"

/** Kinds: the site's kinds of job; picking one narrows the Jobs row. */
export const JOBS_KINDS_NODE = "noteJobsKinds"

export const JOBS_PAGE_BLOCK_TYPES = [JOBS_SECTIONS_NODE, JOBS_NEEDS_NODE, JOBS_KINDS_NODE] as const

export const JOBS_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

/** A page nobody has written on: Dashboards, then Needs you, then Kinds. */
export function defaultJobsPage(): NoteNode {
  return {
    type: "doc",
    content: [{ type: JOBS_SECTIONS_NODE }, { type: JOBS_NEEDS_NODE }, { type: JOBS_KINDS_NODE }, { type: "paragraph" }],
  }
}

export function withJobsSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, JOBS_SECTIONS_NODE)
}

/** Overview's widgets, as the mock showed them. */
const JOBS_WIDGETS = [
  { id: "waiting-jobs", label: "Waiting jobs", icon: InboxIcon },
  { id: "applications-this-week", label: "Applications this week", icon: UsersIcon },
  { id: "open-jobs", label: "Open jobs", icon: BriefcaseBusinessIcon },
  { id: "closing-this-week", label: "Closing this week", icon: CalendarClockIcon },
  { id: "most-applied", label: "Most applied", icon: TrendingUpIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type JobsWidgetId = (typeof JOBS_WIDGETS)[number]["id"]

export const JOBS_WIDGET_IDS: readonly string[] = JOBS_WIDGETS.map((widget) => widget.id)

export const JOBS_WIDGET_OFFER: WidgetOffer = { choices: JOBS_WIDGETS }

export function findJobsWidget(id: string) {
  return JOBS_WIDGETS.find((widget) => widget.id === id)
}

/** What Overview starts with: three figures on top, two lists under them. */
export const DEFAULT_JOBS_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["waiting-jobs", "applications-this-week", "open-jobs"] },
  bottom: { columns: 2, spots: ["closing-this-week", "most-applied"] },
}
