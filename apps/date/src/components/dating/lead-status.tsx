import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { LEAD_STATUS_WORDS, type LeadListItem, type LeadStatus } from "@/lib/dating/leads"
import { waitedTooLong } from "@/lib/format/waiting"
import { cn } from "@/lib/utils"

import { LEAD_DOT, LEAD_PILL, needsWords } from "./lead-status-style"
import { dateDayWords } from "./words"

/** A status as a small pill with its dot. */
export function StatusPill({ status }: { status: LeadStatus }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap", LEAD_PILL[status])}>
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", status === "date" ? "bg-background" : LEAD_DOT[status])} />
      {LEAD_STATUS_WORDS[status]}
    </span>
  )
}

/** What a lead needs, for the head of the grey line while the Needs column doesn't show. A date's own day has its place there already. */
export function needsLineWords(lead: LeadListItem): string {
  const words = needsWords(lead)?.words
  if (!words || (lead.dateAt && words === dateDayWords(lead.dateAt))) return ""
  return words.endsWith("?") ? `${words} ` : `${words}, `
}

/** What the lead needs, orange when it is urgent or has waited three days. Nobody waits for an answer on Second Look, so that never is. */
export function NeedsBadge({ lead }: { lead: LeadListItem }) {
  const needs = needsWords(lead)
  if (!needs) return <NoneCell />
  const late = lead.waiting !== null && lead.waiting !== "second-look" && lead.waitingSince !== null && waitedTooLong(lead.waitingSince)
  return <StatusLabel tone={needs.urgent || late ? "waiting" : "quiet"}>{needs.words}</StatusLabel>
}
