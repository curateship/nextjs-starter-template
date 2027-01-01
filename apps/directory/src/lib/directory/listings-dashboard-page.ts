import { BookmarkIcon, CreditCardIcon, InboxIcon, LineChartIcon, SendIcon, SparklesIcon, TagIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Listings dashboard's left page, one per site, and its Overview
 * widgets (Tyler, 18 Nov 2026: "Cosolidate listings into one 3 panel
 * dashboard. Match design pattern of the shell 1 to 1"). The page's own "/"
 * blocks keep no values: each draws what the dashboard already knows. The
 * editor and the server both clean a page with this list, so a block missing
 * here is dropped on save.
 */

/**
 * The Dashboards block: one row per section. Fixed, as the Admin, CRM and
 * Automations pages' are: never offered in the "/" list, the editor refuses
 * to take it off, the server puts it back at the top of a page saved without
 * it, and its ⋮ moves it up and down.
 */
export const LISTINGS_SECTIONS_NODE = "noteListingsSections"

/**
 * Overview's widgets: Needs you, the week's views, Featured's three numbers,
 * Most saved listings and Send history.
 */
const LISTINGS_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "views-this-week", label: "Views this week", icon: LineChartIcon },
  { id: "featured-income", label: "Featured income", icon: CreditCardIcon },
  { id: "featured-running", label: "Featured now", icon: SparklesIcon },
  { id: "plans-offered", label: "Plans offered", icon: TagIcon },
  { id: "most-saved", label: "Most saved listings", icon: BookmarkIcon },
  { id: "send-history", label: "Send history", icon: SendIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type ListingsWidgetId = (typeof LISTINGS_WIDGETS)[number]["id"]

export const LISTINGS_WIDGET_OFFER: WidgetOffer = { choices: LISTINGS_WIDGETS }

/** What Overview starts with: four numbers on top, two lists under them. */
export const DEFAULT_LISTINGS_WIDGETS: WidgetLayout = {
  top: { columns: 4, spots: ["needs-you", "views-this-week", "featured-income", "featured-running"] },
  bottom: { columns: 2, spots: ["most-saved", "send-history"] },
  topShares: [NUMBER_SHARE],
}

/** How many days before its end a featured spot stands out (Tyler's polish pick, 18 Nov 2026). */
export const ENDING_SOON_DAYS = 7

const DAY_MS = 24 * 60 * 60 * 1000

/** Whether a spot still running ends within `ENDING_SOON_DAYS`. */
export function endsSoon(endsAt: Date | string, now: number = Date.now()): boolean {
  const left = new Date(endsAt).getTime() - now
  return left > 0 && left <= ENDING_SOON_DAYS * DAY_MS
}
