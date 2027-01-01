import { CalendarClockIcon, EyeIcon, HouseIcon, InboxIcon, LineChartIcon, MessageSquareIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Real estate dashboard's left page, one per site, and its Overview
 * widgets (task real-estate/01, Part 1), the same shape as the Jobs
 * dashboard's (`jobs-dashboard-page.ts`). The page's own "/" blocks keep no
 * values: each draws what the dashboard already knows. The editor and the
 * server both clean a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed, as the Jobs dashboard's is. */
export const REAL_ESTATE_SECTIONS_NODE = "noteRealEstateSections"

/** Overview's widgets. */
const REAL_ESTATE_WIDGETS = [
  // The ids are in every layout a site saved, so only a title ever changes.
  { id: "waiting-properties", label: "Needs you", icon: InboxIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "enquiries-this-week", label: "Enquiries this week", icon: MessageSquareIcon },
  { id: "active-properties", label: "Active properties", icon: HouseIcon },
  { id: "ending-this-week", label: "Ending this week", icon: CalendarClockIcon },
  { id: "most-viewed", label: "Most viewed in 30 days", icon: EyeIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type RealEstateWidgetId = (typeof REAL_ESTATE_WIDGETS)[number]["id"]

export const REAL_ESTATE_WIDGET_OFFER: WidgetOffer = { choices: REAL_ESTATE_WIDGETS }

/** What Overview starts with: four numbers on top, two lists under them. */
export const DEFAULT_REAL_ESTATE_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["waiting-properties", "views-this-week", "enquiries-this-week", "active-properties"] },
  bottom: { columns: 2, spots: ["ending-this-week", "most-viewed"] },
  topShares: [NUMBER_SHARE],
}
