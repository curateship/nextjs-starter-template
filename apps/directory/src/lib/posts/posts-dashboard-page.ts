import {
  CalendarCheckIcon,
  EyeIcon,
  EyeOffIcon,
  LineChartIcon,
  PencilLineIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Posts dashboard's left page, one per site, and its Overview widgets
 * (task posts/01, Part 1), the same shape as the Events dashboard's
 * (`events-dashboard-page.ts`). The page's own "/" blocks keep no values: each
 * draws what the dashboard already knows. The editor and the server both clean
 * a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed. */
export const POSTS_SECTIONS_NODE = "notePostsSections"
/** Categories with posts in them; picking one narrows the Posts row. */
export const POSTS_CATEGORIES_NODE = "notePostsCategories"

export const POSTS_PAGE_BLOCK_TYPES = [
  POSTS_SECTIONS_NODE,
  POSTS_CATEGORIES_NODE,
] as const

export const POSTS_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

export function defaultPostsPage(): NoteNode {
  return { type: "doc", content: [...POSTS_PAGE_BLOCK_TYPES.map((type) => ({ type })), { type: "paragraph" }] }
}

export function withPostsSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, POSTS_SECTIONS_NODE)
}

const POSTS_WIDGETS = [
  { id: "published-this-month", label: "Published this month", icon: CalendarCheckIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "unfinished", label: "Unfinished posts", icon: PencilLineIcon },
  { id: "rising-falling", label: "Rising and falling", icon: TrendingUpIcon },
  { id: "nobody-opens", label: "Nobody opens", icon: EyeOffIcon },
  { id: "most-read", label: "Most read in 30 days", icon: EyeIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type PostsWidgetId = (typeof POSTS_WIDGETS)[number]["id"]
export const POSTS_WIDGET_IDS: readonly string[] = POSTS_WIDGETS.map((widget) => widget.id)
export const POSTS_WIDGET_OFFER: WidgetOffer = { choices: POSTS_WIDGETS }

export function findPostsWidget(id: string) {
  return POSTS_WIDGETS.find((widget) => widget.id === id)
}

/** What Overview starts with: three figures on top, two lists under them. */
export const DEFAULT_POSTS_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["published-this-month", "views-this-week", "unfinished"] },
  bottom: { columns: 2, spots: ["rising-falling", "nobody-opens"] },
}
