import { CalendarClockIcon, EyeIcon, HouseIcon, InboxIcon, MessageSquareIcon, type LucideIcon } from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Real estate dashboard's left page, one per site, and its Overview
 * widgets (task real-estate/01, Part 1), the same shape as the Jobs
 * dashboard's (`jobs-dashboard-page.ts`). The page's own "/" blocks keep no
 * values: each draws what the dashboard already knows. The editor and the
 * server both clean a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed, as the Jobs dashboard's is. */
export const REAL_ESTATE_SECTIONS_NODE = "noteRealEstateSections"

/** Needs you: the properties and changes waiting for an answer, longest first. */
export const REAL_ESTATE_NEEDS_NODE = "noteRealEstateNeeds"

/** Kinds: the site's kinds of property; picking one narrows the Properties row. */
export const REAL_ESTATE_KINDS_NODE = "noteRealEstateKinds"

export const REAL_ESTATE_PAGE_BLOCK_TYPES = [
  REAL_ESTATE_SECTIONS_NODE,
  REAL_ESTATE_NEEDS_NODE,
  REAL_ESTATE_KINDS_NODE,
] as const

export const REAL_ESTATE_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

/** A page nobody has written on: Dashboards, then Needs you, then Kinds. */
export function defaultRealEstatePage(): NoteNode {
  return {
    type: "doc",
    content: [
      { type: REAL_ESTATE_SECTIONS_NODE },
      { type: REAL_ESTATE_NEEDS_NODE },
      { type: REAL_ESTATE_KINDS_NODE },
      { type: "paragraph" },
    ],
  }
}

export function withRealEstateSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, REAL_ESTATE_SECTIONS_NODE)
}

/** Overview's widgets. */
const REAL_ESTATE_WIDGETS = [
  { id: "waiting-properties", label: "Waiting properties", icon: InboxIcon },
  { id: "enquiries-this-week", label: "Enquiries this week", icon: MessageSquareIcon },
  { id: "active-properties", label: "Active properties", icon: HouseIcon },
  { id: "ending-this-week", label: "Ending this week", icon: CalendarClockIcon },
  { id: "most-viewed", label: "Most viewed", icon: EyeIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type RealEstateWidgetId = (typeof REAL_ESTATE_WIDGETS)[number]["id"]

export const REAL_ESTATE_WIDGET_IDS: readonly string[] = REAL_ESTATE_WIDGETS.map((widget) => widget.id)

export const REAL_ESTATE_WIDGET_OFFER: WidgetOffer = { choices: REAL_ESTATE_WIDGETS }

export function findRealEstateWidget(id: string) {
  return REAL_ESTATE_WIDGETS.find((widget) => widget.id === id)
}

/** What Overview starts with: three figures on top, two lists under them. */
export const DEFAULT_REAL_ESTATE_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["waiting-properties", "enquiries-this-week", "active-properties"] },
  bottom: { columns: 2, spots: ["ending-this-week", "most-viewed"] },
}
