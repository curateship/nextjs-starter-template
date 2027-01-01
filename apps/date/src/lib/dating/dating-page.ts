import { ActivityIcon, CalendarRangeIcon, ClockIcon, InboxIcon, MessageCircleIcon, MessageCircleOffIcon, MessagesSquareIcon, ScaleIcon, ThumbsDownIcon, TrendingUpIcon, WalletIcon } from "lucide-react"

import {
  cleanWidgetLayout,
  type WidgetChoice,
  type WidgetLayout,
  type WidgetOffer,
} from "@/lib/admin-dashboard/overview-widgets"
import { ENDS_NEEDS_CHATS, MOVES_NEEDED } from "@/lib/dating/insights"
import { LEAD_TABS, type LeadTab } from "@/lib/dating/leads"
import { BAND_NEEDS_LIKES } from "@/lib/dating/options"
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

/**
 * Every block node the page may hold beyond the shell's basic ones. The
 * editor and the server both clean a page with it, so a block missing here
 * is dropped from a page kept before it went, as the Leads block
 * (`noteDatingLeads`) was on 31 Dec 2026. The words around it stay.
 */
export const DATING_PAGE_BLOCK_TYPES: readonly string[] = [DATING_SECTIONS_NODE]

/** A page nobody has written on: the Dashboards block. */
export const DEFAULT_DATING_PAGE: NoteNode = {
  type: "doc",
  content: [{ type: DATING_SECTIONS_NODE }, { type: "paragraph" }],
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

export type DatingWidgetId = "needs-you" | "today" | "spend" | "week" | "openers" | "working" | "compare" | "ends" | "passes" | "hours" | "moves"

/** Overview's widgets: what the left panel's stats were, each in the shell's widget card. */
export const DATING_WIDGETS = [
  { id: "needs-you", label: "Needs you", icon: InboxIcon },
  { id: "today", label: "Today", icon: ActivityIcon },
  { id: "spend", label: "AI spend", icon: WalletIcon },
  { id: "week", label: "Last 7 days", icon: CalendarRangeIcon },
  { id: "openers", label: "Openers", icon: MessageCircleIcon, tip: "A reply means an answer within three days. A few dozen openers are needed before this means much." },
  { id: "working", label: "What's working", icon: TrendingUpIcon, tip: `Liked cards by score, in bands of 10. A band needs ${BAND_NEEDS_LIKES} likes before its numbers show. Samples are not counted.` },
  { id: "compare", label: "Compare apps", icon: ScaleIcon, tip: "Likes and matches since the 1st, and what the AI cost. Samples are not counted." },
  // Since 24 Dec 2026. Offered, never placed by Date (Tyler: "I place them").
  { id: "ends", label: "Where chats end", icon: MessageCircleOffIcon, tip: `It needs ${ENDS_NEEDS_CHATS} ended chats. A chat with no answer counts as ended 30 days after your last message. Samples are not counted.` },
  { id: "passes", label: "Why cards get passed", icon: ThumbsDownIcon, tip: "Each pass counts under one reason. Samples are not counted." },
  { id: "hours", label: "Best hours to swipe", icon: ClockIcon, tip: "Matches from every like so far, by the hour the like was given, on the phone's clock. Samples are not counted." },
  { id: "moves", label: "After the move", icon: MessagesSquareIcon, tip: `A chat app needs ${MOVES_NEEDED} leads who moved there before its numbers show. Samples are not counted.` },
] as const satisfies readonly (WidgetChoice & { id: DatingWidgetId })[]

export const DATING_WIDGET_IDS: readonly DatingWidgetId[] = DATING_WIDGETS.map((widget) => widget.id)

/** What the grid, its Widgets tab and each widget's ⋮ offer. */
export const DATING_WIDGET_OFFER: WidgetOffer = { choices: DATING_WIDGETS }

/** A fresh start: Needs you, Today and AI spend on top, then the last 7 days, Openers and What's working. Compare apps is offered. */
export const DEFAULT_DATING_WIDGET_LAYOUT: WidgetLayout = {
  top: { columns: 3, spots: ["needs-you", "today", "spend"] },
  bottom: { columns: 3, spots: ["week", "openers", "working"] },
}

/** A stored or sent layout made safe; nothing stored reads as the fresh start. */
export function readDatingWidgetLayout(value: unknown): WidgetLayout {
  return cleanWidgetLayout(value ?? undefined, DATING_WIDGET_IDS, DEFAULT_DATING_WIDGET_LAYOUT)
}
