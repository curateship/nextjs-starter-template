import type { TableHeaderColumn } from "@/components/shared/sortable-table-header"
import type { DatingDashboard } from "@/lib/api/dating/dashboard"
import { foundMessage, LEAD_OVER_WORDS, LEAD_STATUS_WORDS, leadApps, leadHalves, type FoundInMessages, type LeadListItem, type LeadSort } from "@/lib/dating/leads"

import { needsLineWords } from "./lead-status"
import { appNames } from "./phone-apps"
import { comingWords, dateDayWords, phoneReadWords, whenSaid } from "./words"

/** Before a last line of ours: "You", or that it has not gone. */
function whoWrote({ lastLineUnsent: unsent }: LeadListItem): string {
  if (!unsent) return "You"
  if (unsent.why === "failed") return "Not sent"
  return unsent.at ? `Sends ${comingWords(unsent.at)}` : "Not sent yet"
}

/** What the grey line under a name says when no search found it by a message: the chat's last line, with "You:" or why it has not gone before one of ours, or what happened to the card. */
export function secondLine(lead: LeadListItem): string {
  const lastLine = lead.lastLine && lead.lastLineOurs ? `${whoWrote(lead)}: ${lead.lastLine}` : lead.lastLine
  // The date's day and time are in Needs, or lead this line while Needs is hidden, so the line holds the place, unless a message to them has not gone.
  if (lead.status === "date") return (lead.lastLineUnsent ? lastLine : lead.datePlace) || lastLine || "Said yes to a date"
  if (lead.matchId) return lastLine || (lead.source === "weekly" ? "Weekly surprise match" : "No messages yet")
  if (lead.waiting === "decide") return "Met on another app"
  if (lead.waiting === "second-look") return "Passed by the AI, just under your line"
  if (lead.status === "new") return lead.source === "likes_you" ? "Liked you first" : "Not swiped yet"
  return `Read ${whenSaid(lead.changedAt)}`
}

/** The phone reads this lead's chat again: from the row's right-click, the footer or the AI. */
function readingWords(lead: LeadListItem, reads: DatingDashboard["reads"]): string {
  const reading = reads.find((read) => read.matchId !== null && leadHalves(lead).some((half) => half.matchId === read.matchId))
  return reading ? `${phoneReadWords(reading)}, ` : ""
}

type HeldColumn = "needs" | "app" | "status"

/** From how wide the list shows each column that leads the grey line until then. */
export const COLUMN_SHOWS: Record<HeldColumn, { column: TableHeaderColumn<LeadSort>["className"]; line: string }> = {
  status: { column: "hidden md:hidden @md:table-cell", line: "@md:hidden" },
  app: { column: "hidden md:hidden @xl:table-cell", line: "@xl:hidden" },
  needs: { column: "hidden md:hidden @3xl:table-cell", line: "@3xl:hidden" },
}

/**
 * The grey line under a lead's name. What a column says stands at its head
 * while that column doesn't show, for lack of room or hidden from the
 * table's ⋮ (`hidden`).
 */
export function LeadLine({ lead, reads, words, found, showApp, hidden }: { lead: LeadListItem; reads: DatingDashboard["reads"]; /** The search. */ words: string | undefined; found: FoundInMessages; showApp: boolean; hidden: readonly string[] }) {
  const head = (column: HeldColumn, said: string) => (said ? <span className={hidden.includes(column) ? undefined : COLUMN_SHOWS[column].line}>{said}</span> : null)
  const onDate = lead.status === "date" && lead.dateAt
  return (
    <>
      {readingWords(lead, reads)}
      {head("needs", needsLineWords(lead))}
      {showApp ? head("app", `${appNames(leadApps(lead))}, `) : null}
      {/* A date's day is what Needs holds. It says "Date", so the status is left out. */}
      {onDate && lead.dateAt ? head("needs", `${dateDayWords(lead.dateAt)}, `) : head("status", `${LEAD_STATUS_WORDS[lead.status]}, `)}
      {lead.overWhy ? `${LEAD_OVER_WORDS[lead.overWhy]}, ` : ""}
      {foundMessage(lead, words, found)?.line ?? secondLine(lead)}
    </>
  )
}
