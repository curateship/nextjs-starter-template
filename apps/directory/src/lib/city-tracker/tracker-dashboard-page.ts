import { Building2Icon, CalendarClockIcon, EyeIcon, InboxIcon, TrendingUpIcon, WrenchIcon, type LucideIcon } from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The City tracker dashboard's left page, one per site, and its Overview widgets
 * (task city-tracker/01, Part 1), the shape of the Jobs dashboard's. It has one
 * block of its own. Needs you is a tab and Kinds opens from the header's ⋮.
 */

/** The Dashboards block: one row per section, fixed. */
export const TRACKER_SECTIONS_NODE = "noteTrackerSections"

export const TRACKER_PAGE_BLOCK_TYPES = [TRACKER_SECTIONS_NODE] as const

export const TRACKER_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

export function defaultTrackerPage(): NoteNode {
  return { type: "doc", content: [{ type: TRACKER_SECTIONS_NODE }, { type: "paragraph" }] }
}

export function withTrackerSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, TRACKER_SECTIONS_NODE)
}

const TRACKER_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "published-places", label: "Published places", icon: Building2Icon },
  { id: "views-this-week", label: "Views this week", icon: EyeIcon },
  { id: "opening-next", label: "Opening in the next 30 days", icon: CalendarClockIcon },
  { id: "most-viewed", label: "Most viewed", icon: TrendingUpIcon },
  { id: "needs-work", label: "Needs work", icon: WrenchIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type TrackerWidgetId = (typeof TRACKER_WIDGETS)[number]["id"]

export const TRACKER_WIDGET_IDS: readonly string[] = TRACKER_WIDGETS.map((widget) => widget.id)

export const TRACKER_WIDGET_OFFER: WidgetOffer = { choices: TRACKER_WIDGETS }

export function findTrackerWidget(id: string) {
  return TRACKER_WIDGETS.find((widget) => widget.id === id)
}

/** What Overview starts with: three figures on top, three lists under them. */
export const DEFAULT_TRACKER_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "published-places", "views-this-week"] },
  bottom: { columns: 3, spots: ["opening-next", "most-viewed", "needs-work"] },
}
