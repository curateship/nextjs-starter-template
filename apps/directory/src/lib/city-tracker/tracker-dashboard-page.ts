import { Building2Icon, CalendarClockIcon, InboxIcon, LineChartIcon, TrendingUpIcon, WrenchIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The City tracker dashboard's left page, one per site, and its Overview widgets
 * (task city-tracker/01, Part 1), the shape of the Jobs dashboard's. It has one
 * block of its own. Needs you is a tab and Place types open from the header's ⋮.
 */

/** The Dashboards block: one row per section, fixed. */
export const TRACKER_SECTIONS_NODE = "noteTrackerSections"

const TRACKER_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "published-places", label: "Published places", icon: Building2Icon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "opening-next", label: "Opening in the next 30 days", icon: CalendarClockIcon },
  { id: "most-viewed", label: "Most viewed in 30 days", icon: TrendingUpIcon },
  { id: "needs-work", label: "Needs work", icon: WrenchIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type TrackerWidgetId = (typeof TRACKER_WIDGETS)[number]["id"]

export const TRACKER_WIDGET_OFFER: WidgetOffer = { choices: TRACKER_WIDGETS }

/** What Overview starts with: three numbers on top, three lists under them. */
export const DEFAULT_TRACKER_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "published-places", "views-this-week"] },
  bottom: { columns: 3, spots: ["opening-next", "most-viewed", "needs-work"] },
  topShares: [NUMBER_SHARE, NUMBER_SHARE, NUMBER_SHARE],
}
