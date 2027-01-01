import { PencilIcon } from "lucide-react"

import { ChoiceCell, NoneCell, TextCell } from "@/components/shared/table-cells"
import type { RecordAction } from "@/components/shared/record-footer"
import { putOffLead, renameLead } from "@/lib/api/dating/leads"
import { leadApps, leadHalves, type LeadListItem } from "@/lib/dating/leads"
import { appName } from "@/lib/dating/options"
import { cn } from "@/lib/utils"

import { outcomeAction, planAction, recordsOf, type LeadActionTools } from "./lead-actions"
import { appPicks, commitScore, LEAD_NAME_MAX, nameTip, pickOne, SCORE_TIP, statusPicks } from "./lead-picks"
import { NeedsBadge, StatusPill } from "./lead-status"

/**
 * A lead's cells, changed in the table itself (part 61 of "Polish/01", Tyler,
 * 31 Dec 2026: "All table col must be editable to change its value"). A cell
 * that can't change for this lead is plain words.
 */
type CellProps = {
  lead: LeadListItem
  tools: LeadActionTools
  /** Opens what an action asks, hung from the cell. */
  start: (action: RecordAction) => void
}

/** The member's own name for them, behind a pencil, since a click on the name opens the lead. */
export function NameCell({ lead, tools: { dating } }: Omit<CellProps, "start">) {
  return (
    <span className="shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-aria-expanded:opacity-100 max-sm:hidden [@media(hover:none)]:opacity-100">
      <TextCell
        label={`Rename ${lead.name}`}
        name="Your name for them"
        tip={nameTip(lead)}
        value={lead.name}
        placeholder={lead.nameOnApp}
        maxLength={LEAD_NAME_MAX}
        onCommit={(name) => void dating.act(`name:${lead.id}`, () => renameLead(recordsOf(lead), name))}
      >
        <PencilIcon className="size-3.5 text-muted-foreground" />
      </TextCell>
    </span>
  )
}

export function StatusCell({ lead, tools, start }: CellProps) {
  const picks = statusPicks(tools, lead, start)
  const pill = <StatusPill status={lead.status} />
  if (!picks.length) return pill
  return (
    <ChoiceCell label={`Status of ${lead.name}`} value="" options={picks} onPick={pickOne(picks)}>
      {() => pill}
    </ChoiceCell>
  )
}

/** Each app a lead is on, one under the other. */
function AppNames({ lead }: { lead: LeadListItem }) {
  return (
    <span className="grid leading-tight whitespace-nowrap">
      {leadApps(lead).map((app) => (
        <span key={app}>{appName(app)}</span>
      ))}
    </span>
  )
}

export function AppCell({ lead, tools, start }: CellProps) {
  const picks = appPicks(tools, lead, start)
  if (!picks.length) return <AppNames lead={lead} />
  return (
    <ChoiceCell label={`App of ${lead.name}`} value="" options={picks} onPick={pickOne(picks)}>
      {() => <AppNames lead={lead} />}
    </ChoiceCell>
  )
}

/** What a lead waits for is done from here, or the click opens the chat or the card where the answer is. */
export function NeedsCell({ lead, tools, start, onOpen }: CellProps & { onOpen: () => void }) {
  const badge = <NeedsBadge lead={lead} />
  const { waiting } = lead
  const halves = leadHalves(lead)
  const half = (waiting && halves.find((each) => each.waiting === waiting)) || halves.find((each) => each.status === "date")
  const plans = half?.matchId && (waiting === "time" || waiting === "other-day" || (waiting === null && !lead.laterUntil && lead.status === "date"))
  const options = [
    ...(plans ? [{ value: "plan", label: half.dateAt ? "Change the date" : "Set the time" }] : []),
    ...(waiting === "after" ? [{ value: "after", label: "Say how it went" }] : []),
    ...(waiting && !plans && waiting !== "after" ? [{ value: "open", label: lead.matchId ? "Open the chat" : "Open the card" }] : []),
    ...(lead.canPutOff ? [{ value: "later", label: "Later" }] : []),
    ...(lead.laterUntil ? [{ value: "back", label: "Bring back now" }] : []),
  ]
  if (!options.length) return badge
  return (
    <ChoiceCell
      label={`What ${lead.name} needs`}
      value=""
      options={options}
      onPick={(next) => {
        if (next === "open") return onOpen()
        if (next === "plan" && half) return start(planAction(tools, lead, half))
        if (next === "after" && half) return start(outcomeAction(lead, half))
        void tools.dating.act(`later:${lead.id}`, () => putOffLead(recordsOf(lead), next === "later"))
      }}
    >
      {() => badge}
    </ChoiceCell>
  )
}

export function ScoreCell({ lead, tools: { dating } }: Omit<CellProps, "start">) {
  const quiet = lead.status === "passed" || lead.status === "over"
  return (
    <TextCell
      label={`Score of ${lead.name}`}
      name="Score"
      tip={SCORE_TIP}
      value={lead.score === null ? "" : String(lead.score)}
      inputMode="numeric"
      maxLength={3}
      onCommit={(text) => commitScore(dating, lead, text)}
    >
      {lead.score === null ? <NoneCell /> : <span className={cn("tabular-nums", quiet ? "text-muted-foreground" : "font-semibold text-foreground")}>{lead.score}</span>}
    </TextCell>
  )
}
