import { CoinsIcon, InboxIcon, MailCheckIcon, SignatureIcon, UsersIcon, type LucideIcon } from "lucide-react"

import { NUMBER_SHARE, type WidgetLayout, type WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"

/**
 * The Newsletters dashboard's left page, one per site, and its Overview widgets
 * (task newsletters/01, Part 4), the shape of the City tracker dashboard's.
 */

/** The Dashboards block: one row per section, fixed. */
export const NEWSLETTER_SECTIONS_NODE = "noteNewsletterSections"
const NEWSLETTER_WIDGETS = [
  { id: "waiting", label: "Needs you", icon: InboxIcon },
  { id: "subscribers", label: "Subscribers", icon: UsersIcon },
  { id: "ai-cost", label: "The AI this month", icon: CoinsIcon },
  { id: "last-sent", label: "Last sent", icon: MailCheckIcon },
  { id: "sign-ups", label: "Sign-ups by box", icon: SignatureIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type NewsletterWidgetId = (typeof NEWSLETTER_WIDGETS)[number]["id"]
export const NEWSLETTER_WIDGET_OFFER: WidgetOffer = { choices: NEWSLETTER_WIDGETS }

/** What Overview starts with: three numbers on top, two lists under them. */
export const DEFAULT_NEWSLETTER_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["waiting", "subscribers", "ai-cost"] },
  bottom: { columns: 2, spots: ["last-sent", "sign-ups"] },
  topShares: [NUMBER_SHARE],
}

/** Where the dashboard was: its row, tab, search and open record. */
export const NEWSLETTER_PLACE_KEY = "newsletters-place"
