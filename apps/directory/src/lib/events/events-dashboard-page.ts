import { CalendarCheckIcon, CalendarClockIcon, EyeIcon, InboxIcon, LineChartIcon, UsersIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Events dashboard's left page, one per site, and its Overview widgets
 * (task events/37, Part 1), the same shape as the Listings dashboard's
 * (`listings-dashboard-page.ts`). The page's own "/" blocks keep no values:
 * each draws what the dashboard already knows. The editor and the server
 * both clean a page with this list, so a block missing here is dropped.
 */

/** The Dashboards block: one row per section, fixed, as the Listings dashboard's is. */
export const EVENTS_SECTIONS_NODE = "noteEventsSections"

/** Overview's widgets. */
const EVENTS_WIDGETS = [
  // The ids are in every layout a site saved, so only a title ever changes.
  { id: "waiting-suggestions", label: "Needs you", icon: InboxIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "coming-this-week", label: "Coming up this week", icon: CalendarClockIcon },
  { id: "signups-this-week", label: "Sign-ups this week", icon: UsersIcon },
  { id: "most-viewed", label: "Most viewed in 30 days", icon: EyeIcon },
  { id: "filling-up", label: "Filling up", icon: CalendarCheckIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type EventsWidgetId = (typeof EVENTS_WIDGETS)[number]["id"]

export const EVENTS_WIDGET_OFFER: WidgetOffer = { choices: EVENTS_WIDGETS }

/** What Overview starts with: four numbers on top, two lists under them. */
export const DEFAULT_EVENTS_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["waiting-suggestions", "views-this-week", "coming-this-week", "signups-this-week"] },
  bottom: { columns: 2, spots: ["most-viewed", "filling-up"] },
  topShares: [NUMBER_SHARE],
}
