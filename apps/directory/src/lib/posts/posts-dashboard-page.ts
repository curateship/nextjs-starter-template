import {
  CalendarCheckIcon,
  EyeIcon,
  EyeOffIcon,
  InboxIcon,
  LineChartIcon,
  PencilLineIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Posts dashboard's left page, one per site, and its Overview widgets
 * (task posts/01, Part 1), the same shape as the Events dashboard's
 * (`events-dashboard-page.ts`). The page's own "/" blocks keep no values: each
 * draws what the dashboard already knows. The editor and the server both clean
 * a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed. */
export const POSTS_SECTIONS_NODE = "notePostsSections"

const POSTS_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "published-this-month", label: "Published this month", icon: CalendarCheckIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "unfinished", label: "Unfinished posts", icon: PencilLineIcon },
  { id: "rising-falling", label: "Rising and falling", icon: TrendingUpIcon },
  { id: "nobody-opens", label: "Nobody opens", icon: EyeOffIcon },
  { id: "most-read", label: "Most viewed in 30 days", icon: EyeIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type PostsWidgetId = (typeof POSTS_WIDGETS)[number]["id"]
export const POSTS_WIDGET_OFFER: WidgetOffer = { choices: POSTS_WIDGETS }

/** What Overview starts with: four numbers on top, two lists under them. */
export const DEFAULT_POSTS_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["needs-you", "views-this-week", "published-this-month", "unfinished"] },
  bottom: { columns: 2, spots: ["rising-falling", "nobody-opens"] },
  topShares: [NUMBER_SHARE],
}
