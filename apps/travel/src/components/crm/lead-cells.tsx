import { Chip } from "@/components/crm/crm-table"
import { LeadTagsBox } from "@/components/crm/lead-details"
import { BoxCell, ChoiceCell, DayCell } from "@/components/shared/table-cells"
import { CRM_STAGE_LABELS, CRM_STAGES, type CrmStage } from "@/lib/crm/crm"
import { formatMonthDay } from "@/lib/format/format-time"

/**
 * A lead's status, tags and follow-up day, changed in a list (Tyler, 30 Dec
 * 2026, of the Inbox: "I should be able to chagne status, date and tags
 * here"). They are the same fields Details has.
 */
const STAGE_CHOICES = CRM_STAGES.map((stage) => ({ value: stage, label: CRM_STAGE_LABELS[stage] }))

export function LeadStatusCell({
  who,
  stage,
  onPick,
}: {
  /** Whose it is, to a screen reader. */
  who: string
  stage: CrmStage
  onPick: (stage: CrmStage) => Promise<unknown>
}) {
  return (
    <ChoiceCell
      label={`Status of ${who}: ${CRM_STAGE_LABELS[stage]}`}
      value={stage}
      options={STAGE_CHOICES}
      onPick={onPick}
    >
      {(shown) => <Chip muted={shown === "new"}>{CRM_STAGE_LABELS[shown]}</Chip>}
    </ChoiceCell>
  )
}

export function LeadTagsCell({
  who,
  leadId,
  tags,
  siteTags,
  onChanged,
}: {
  who: string
  leadId: string
  tags: string[]
  siteTags: string[]
  onChanged: (tags: string[]) => void
}) {
  return (
    <BoxCell
      label={`Tags of ${who}: ${tags.join(", ") || "none"}`}
      box={<LeadTagsBox leadId={leadId} tags={tags} siteTags={siteTags} onChanged={onChanged} />}
    >
      {tags.slice(0, 2).map((tag) => (
        <Chip key={tag} muted className="max-w-28">
          {tag}
        </Chip>
      ))}
      {tags.length > 2 ? <span className="text-xs text-muted-foreground">+{tags.length - 2}</span> : null}
      {tags.length ? null : <span className="text-muted-foreground">None</span>}
    </BoxCell>
  )
}

export function LeadFollowUpCell({
  who,
  day,
  onPick,
}: {
  who: string
  /** ISO, or null with none. */
  day: string | null
  onPick: (day: string | null) => Promise<unknown>
}) {
  return (
    <DayCell
      label={`Follow up with ${who}: ${day ? formatMonthDay(day) : "None"}`}
      day={day ? new Date(day) : null}
      clearLabel="Clear the date"
      onPick={(picked) => onPick(picked ? picked.toISOString() : null)}
    >
      {(shown) => (shown ? formatMonthDay(shown) : "None")}
    </DayCell>
  )
}
