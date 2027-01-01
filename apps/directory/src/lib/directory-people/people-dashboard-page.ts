import { InboxIcon, LineChartIcon, TrendingUpIcon, UsersIcon, WrenchIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The People dashboard's left page, one per site, and its Overview widgets
 * (task people/01, Part 1), the shape of the Jobs dashboard's. It has one
 * block of its own. Needs you is a tab and Roles opens from the header's ⋮
 * (Tyler, 29 Dec 2026).
 */

/** The Dashboards block: one row per section, fixed. */
export const PEOPLE_SECTIONS_NODE = "notePeopleSections"

const PEOPLE_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "published-people", label: "Published people", icon: UsersIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "most-viewed", label: "Most viewed in 30 days", icon: TrendingUpIcon },
  { id: "needs-work", label: "Needs work", icon: WrenchIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type PeopleWidgetId = (typeof PEOPLE_WIDGETS)[number]["id"]

export const PEOPLE_WIDGET_OFFER: WidgetOffer = { choices: PEOPLE_WIDGETS }

/** What Overview starts with: three numbers on top, two lists under them. */
export const DEFAULT_PEOPLE_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "published-people", "views-this-week"] },
  bottom: { columns: 2, spots: ["most-viewed", "needs-work"] },
  topShares: [NUMBER_SHARE],
}
