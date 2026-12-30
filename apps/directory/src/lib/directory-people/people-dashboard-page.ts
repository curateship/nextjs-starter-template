import { EyeIcon, InboxIcon, TrendingUpIcon, UsersIcon, WrenchIcon, type LucideIcon } from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The People dashboard's left page, one per site, and its Overview widgets
 * (task people/01, Part 1), the shape of the Jobs dashboard's. It has one
 * block of its own. Needs you is a tab and Roles opens from the header's ⋮
 * (Tyler, 29 Dec 2026).
 */

/** The Dashboards block: one row per section, fixed. */
export const PEOPLE_SECTIONS_NODE = "notePeopleSections"

export const PEOPLE_PAGE_BLOCK_TYPES = [PEOPLE_SECTIONS_NODE] as const

export const PEOPLE_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

export function defaultPeoplePage(): NoteNode {
  return { type: "doc", content: [{ type: PEOPLE_SECTIONS_NODE }, { type: "paragraph" }] }
}

export function withPeopleSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, PEOPLE_SECTIONS_NODE)
}

const PEOPLE_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "published-people", label: "Published people", icon: UsersIcon },
  { id: "views-this-week", label: "Views this week", icon: EyeIcon },
  { id: "most-viewed", label: "Most viewed", icon: TrendingUpIcon },
  { id: "needs-work", label: "Needs work", icon: WrenchIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type PeopleWidgetId = (typeof PEOPLE_WIDGETS)[number]["id"]

export const PEOPLE_WIDGET_IDS: readonly string[] = PEOPLE_WIDGETS.map((widget) => widget.id)

export const PEOPLE_WIDGET_OFFER: WidgetOffer = { choices: PEOPLE_WIDGETS }

export function findPeopleWidget(id: string) {
  return PEOPLE_WIDGETS.find((widget) => widget.id === id)
}

/** What Overview starts with: three figures on top, two lists under them. */
export const DEFAULT_PEOPLE_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "published-people", "views-this-week"] },
  bottom: { columns: 2, spots: ["most-viewed", "needs-work"] },
}
