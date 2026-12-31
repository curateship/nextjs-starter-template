import { ClipboardCheckIcon, CoinsIcon, MailCheckIcon, SignatureIcon, UsersIcon, type LucideIcon } from "lucide-react"

import type { WidgetLayout, WidgetOffer } from "@/lib/admin-dashboard/overview-widgets"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Newsletters dashboard's left page, one per site, and its Overview widgets
 * (task newsletters/01, Part 4), the shape of the City tracker dashboard's.
 */

/** The Dashboards block: one row per section, fixed. */
export const NEWSLETTER_SECTIONS_NODE = "noteNewsletterSections"
export const NEWSLETTER_PAGE_BLOCK_TYPES = [NEWSLETTER_SECTIONS_NODE] as const

export const NEWSLETTER_PAGE_ERRORS = {
  tooLong: "The page is too long to save. Take some of it out and try again.",
  locked: "The page is locked. Unlock the notes in its ⋮ first.",
} as const

export const defaultNewsletterPage = (): NoteNode => ({ type: "doc", content: [{ type: NEWSLETTER_SECTIONS_NODE }, { type: "paragraph" }] })
export const withNewsletterSectionsBlock = (body: NoteNode): NoteNode => withFixedBlock(body, NEWSLETTER_SECTIONS_NODE)

const NEWSLETTER_WIDGETS = [
  { id: "waiting", label: "Waiting for review", icon: ClipboardCheckIcon },
  { id: "subscribers", label: "Subscribers", icon: UsersIcon },
  { id: "ai-cost", label: "The AI this month", icon: CoinsIcon },
  { id: "last-sent", label: "Last sent", icon: MailCheckIcon },
  { id: "sign-ups", label: "Sign-ups by box", icon: SignatureIcon },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]

export type NewsletterWidgetId = (typeof NEWSLETTER_WIDGETS)[number]["id"]
export const NEWSLETTER_WIDGET_IDS: readonly string[] = NEWSLETTER_WIDGETS.map((widget) => widget.id)
export const NEWSLETTER_WIDGET_OFFER: WidgetOffer = { choices: NEWSLETTER_WIDGETS }
export const findNewsletterWidget = (id: string) => NEWSLETTER_WIDGETS.find((widget) => widget.id === id)

/** What Overview starts with: three figures on top, two lists under them. */
export const DEFAULT_NEWSLETTER_WIDGETS: WidgetLayout = {
  top: { columns: 3, spots: ["waiting", "subscribers", "ai-cost"] },
  bottom: { columns: 2, spots: ["last-sent", "sign-ups"] },
}

/** Where the dashboard remembers things in this browser. The number on a layout key goes up when the default widths move. */
export const NEWSLETTER_LAYOUT_KEY = "newsletters-dashboard-horizontal-1"
export const NEWSLETTER_OVERVIEW_LAYOUT_KEY = "newsletters-overview-horizontal-1"
/** Where the dashboard was: its row, tab, search and open record. */
export const NEWSLETTER_PLACE_KEY = "newsletters-place"
/** The left page's read, kept between visits so coming back draws it at once. */
export const NEWSLETTER_PAGE_READ = "newsletters-page"
