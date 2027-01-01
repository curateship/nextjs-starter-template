import { BriefcaseBusinessIcon, CalendarClockIcon, InboxIcon, LineChartIcon, TrendingUpIcon, UsersIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Jobs dashboard's left page, one per site, and its Overview widgets (task
 * jobs/01, Part 1), the same shape as the Events dashboard's
 * (`events-dashboard-page.ts`). The page's own "/" blocks keep no values: each
 * draws what the dashboard already knows. The editor and the server both clean
 * a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed, as the Events dashboard's is. */
export const JOBS_SECTIONS_NODE = "noteJobsSections"

/** Overview's widgets. */
const JOBS_WIDGETS = [
  // The ids are in every layout a site saved, so only a title ever changes.
  { id: "waiting-jobs", label: "Needs you", icon: InboxIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "applications-this-week", label: "Applications this week", icon: UsersIcon },
  { id: "open-jobs", label: "Open jobs", icon: BriefcaseBusinessIcon },
  { id: "closing-this-week", label: "Closing this week", icon: CalendarClockIcon },
  { id: "most-applied", label: "Most applied", icon: TrendingUpIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type JobsWidgetId = (typeof JOBS_WIDGETS)[number]["id"]

export const JOBS_WIDGET_OFFER: WidgetOffer = { choices: JOBS_WIDGETS }

/** What Overview starts with: four numbers on top, two lists under them. */
export const DEFAULT_JOBS_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["waiting-jobs", "views-this-week", "applications-this-week", "open-jobs"] },
  bottom: { columns: 2, spots: ["closing-this-week", "most-applied"] },
  topShares: [NUMBER_SHARE],
}
