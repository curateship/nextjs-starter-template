import { ActivityIcon, CalendarRangeIcon, ClockIcon, MessageCircleIcon, MessageCircleOffIcon, MessagesSquareIcon, ScaleIcon, ThumbsDownIcon, TrendingUpIcon, WalletIcon } from "lucide-react"

import {
  cleanWidgetLayout,
  type WidgetChoice,
  type WidgetLayout,
  type WidgetOffer,
} from "@/lib/admin-dashboard/overview-widgets"
import { LEAD_TABS, type LeadTab } from "@/lib/dating/leads"
import { withFixedBlock } from "@/lib/notes/fixed-block"
import type { NoteNode } from "@/lib/notes/note-blocks"

/**
 * The Dating dashboard's left page, one per member for every app (Tyler,
 * 23 Dec 2026: "A fresh page"), and its Overview's widgets.
 *
 * The Dashboards block is fixed, as on the shell's Admin, CRM and Automations
 * pages: never offered in the "/" list, refused by the editor when taken off,
 * put back at the top by the server, and moved up and down from its ⋮.
 */
export const DATING_SECTIONS_NODE = "noteDatingSections"

/** Date's own "/" block, Leads: the statuses with their counts. Its node name is kept in the page's document. */
export const DATING_LEADS_NODE = "noteDatingLeads"

/**
 * Every block node the page may hold beyond the shell's basic ones. The
 * editor and the server both clean a page with it, so a block missing here
 * is dropped from a page kept before it went.
 */
export const DATING_PAGE_BLOCK_TYPES: readonly string[] = [DATING_SECTIONS_NODE, DATING_LEADS_NODE]

/** A page nobody has written on: Dashboards, then Leads. */
export const DEFAULT_DATING_PAGE: NoteNode = {
  type: "doc",
  content: [{ type: DATING_SECTIONS_NODE }, { type: DATING_LEADS_NODE }, { type: "paragraph" }],
}

/** The page with its one Dashboards block (`withFixedBlock`). */
export function withDatingSectionsBlock(body: NoteNode): NoteNode {
  return withFixedBlock(body, DATING_SECTIONS_NODE)
}

/** The Dashboards block's rows hidden from its ⋮, and their dragged order. Overview never hides and stays first. */
export type DatingSections = { hidden: Exclude<LeadTab, "overview">[]; order: Exclude<LeadTab, "overview">[] }

const MOVABLE = LEAD_TABS.filter((tab): tab is Exclude<LeadTab, "overview"> => tab !== "overview")

/** A stored or sent list of rows made safe: known rows only, each once. */
export function readSectionList(value: unknown): Exclude<LeadTab, "overview">[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value)].filter((item): item is Exclude<LeadTab, "overview"> => (MOVABLE as readonly unknown[]).includes(item))
}

// ------------------------------------------------------------ Widgets --

export type DatingWidgetId = "today" | "spend" | "week" | "openers" | "working" | "compare" | "ends" | "passes" | "hours" | "moves"

/** Overview's widgets: what the left panel's stats were, each in the shell's widget card. */
export const DATING_WIDGETS = [
  { id: "today", label: "Today", icon: ActivityIcon },
  { id: "spend", label: "AI spend", icon: WalletIcon },
  { id: "week", label: "Last 7 days", icon: CalendarRangeIcon },
  { id: "openers", label: "Openers", icon: MessageCircleIcon },
  { id: "working", label: "What's working", icon: TrendingUpIcon },
  { id: "compare", label: "Compare apps", icon: ScaleIcon },
  // Since 24 Dec 2026. Offered, never placed by Date (Tyler: "I place them").
  { id: "ends", label: "Where chats end", icon: MessageCircleOffIcon },
  { id: "passes", label: "Why cards get passed", icon: ThumbsDownIcon },
  { id: "hours", label: "Best hours to swipe", icon: ClockIcon },
  { id: "moves", label: "After the move", icon: MessagesSquareIcon },
] as const satisfies readonly (WidgetChoice & { id: DatingWidgetId })[]

export const DATING_WIDGET_IDS: readonly DatingWidgetId[] = DATING_WIDGETS.map((widget) => widget.id)

/** What the grid, its Widgets tab and each widget's ⋮ offer. */
export const DATING_WIDGET_OFFER: WidgetOffer = { choices: DATING_WIDGETS }

export function findDatingWidget(id: string) {
  return DATING_WIDGETS.find((widget) => widget.id === id)
}

/** A fresh start: Today, AI spend and Compare apps on top, then the last 7 days, Openers and What's working. */
export const DEFAULT_DATING_WIDGET_LAYOUT: WidgetLayout = {
  top: { columns: 3, spots: ["today", "spend", "compare"] },
  bottom: { columns: 3, spots: ["week", "openers", "working"] },
}

/** A stored or sent layout made safe; nothing stored reads as the fresh start. */
export function readDatingWidgetLayout(value: unknown): WidgetLayout {
  return cleanWidgetLayout(value ?? undefined, DATING_WIDGET_IDS, DEFAULT_DATING_WIDGET_LAYOUT)
}
