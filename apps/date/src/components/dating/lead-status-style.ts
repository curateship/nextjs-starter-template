import type { LeadGroup, LeadListItem, LeadStatus } from "@/lib/dating/leads"
import { formatClockTime } from "@/lib/format/format-time"

import { dateDayWords } from "./words"

/**
 * How Tyler's mock of 20 Oct 2026 colours a lead's status
 * (`workspace/docs/assets/pasted-image-1792550342758871000.png`): green while
 * chatting, blue once matched, black for a date and for waiting on you, grey
 * for new, and faded for passed, liked and over. Dated, which came after the
 * mock, is violet.
 */
export const LEAD_DOT: Record<LeadGroup, string> = {
  waiting: "bg-foreground",
  new: "bg-muted-foreground",
  liked: "bg-muted-foreground/40",
  passed: "bg-muted-foreground/40",
  matched: "bg-blue-500",
  chatting: "bg-emerald-500",
  date: "bg-foreground",
  dated: "bg-violet-500",
  over: "bg-muted-foreground/40",
}

export const LEAD_PILL: Record<LeadStatus, string> = {
  new: "bg-muted text-foreground",
  liked: "text-muted-foreground",
  passed: "text-muted-foreground",
  matched: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  chatting: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  date: "bg-foreground text-background",
  dated: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  over: "text-muted-foreground",
}

/** What the lead needs from the member, as the mock's "Needs" column has it, when one put off is back, a date's day, or null. */
export function needsWords(lead: LeadListItem): { words: string; urgent: boolean } | null {
  if (lead.waiting === "draft") return { words: "Review draft", urgent: false }
  if (lead.waiting === "flag") return { words: "Reply yourself", urgent: true }
  if (lead.waiting === "question") return { words: "Answer the AI", urgent: true }
  if (lead.waiting === "stranger") return { words: `Is it ${lead.name}?`, urgent: true }
  if (lead.waiting === "after") return { words: "How did it go?", urgent: true }
  if (lead.waiting === "held") return { words: "Send it anyway?", urgent: true }
  if (lead.waiting === "move") return { words: "Wants to move", urgent: true }
  if (lead.waiting === "other-day") return { words: "Wants another day", urgent: true }
  if (lead.waiting === "asked-out") return { words: "They asked you out", urgent: true }
  if (lead.waiting === "unreachable") return { words: "Can't reach them", urgent: true }
  if (lead.waiting === "ask-move") return { words: "Move them over?", urgent: false }
  if (lead.waiting === "time") return { words: "Set the time", urgent: true }
  // Met on another app and matched or chatted there: Like or Pass is the member's (part 15 of "facebook/01").
  if (lead.waiting === "decide") return { words: "Your call", urgent: true }
  // Passed by the AI by a few points, on Facebook Dating. Nothing is liked until the member clicks Like.
  if (lead.waiting === "second-look") return { words: "Second look", urgent: false }
  if (lead.laterUntil && lead.status !== "over") return { words: `Later, ${formatClockTime(lead.laterUntil)}`, urgent: false }
  if (lead.status === "date" && lead.dateAt) {
    // "Date Tue 7:00 PM", short enough for the column; the right panel has the full day.
    return { words: dateDayWords(lead.dateAt), urgent: false }
  }
  if (lead.status === "date") return { words: "Set the time", urgent: false }
  return null
}
