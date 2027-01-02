import * as React from "react"
import {
  BuildingIcon,
  CalendarIcon,
  CircleDollarSignIcon,
  CircleDotIcon,
  MailIcon,
  PhoneIcon,
  StickyNoteIcon,
  TagIcon,
  UserIcon,
  XIcon,
} from "lucide-react"

import { Dot, DOT } from "@/components/crm/crm-table"
import {
  PropertyBoxRow,
  PropertyDate,
  PropertyDayRow,
  PropertyFact,
  PropertyMenuRow,
  PropertyRows,
} from "@/components/shared/property-rows"
import { PropertyTextRow } from "@/components/shared/property-text-row"
import { RecordDetails } from "@/components/shared/record-details"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  changeLeadTagOn,
  getLeadErrorMessage,
  saveLead,
  type LeadPanel as LeadFacts,
} from "@/lib/api/crm/leads"
import { CRM_STAGE_LABELS, CRM_STAGES, type CrmStage } from "@/lib/crm/crm"
import { normalizeLeadTag } from "@/lib/crm/lead-tags"
import { centsToDollars, dollarsToCents } from "@/lib/crm/money"
import { formatMoney } from "@/lib/format/money"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * A lead's facts, in one block called Details with three tabs: General (the
 * person), Deal and Follow up (Tyler, 30 Dec 2026: "All the fields to be out
 * of the 3 dot dropdown into a main block in the right panel", then on 1 Jan
 * 2027: "Consolidate them into as one blocks with 3 tabs that make sense").
 * Until that day they were three cards. An open conversation and a lead with none
 * both draw it, so a lead is changed the same way wherever it is open. Every
 * line saves itself, on its own, so two people editing one lead never write a
 * stale copy over each other. The address is the lead, so it can't be changed.
 */
export function LeadDetails({
  lead,
  siteTags,
  onLeadChanged,
  storageId,
  startShut = false,
  children,
}: {
  lead: LeadFacts
  /** Every tag the site uses, offered while typing a new one. */
  siteTags: string[]
  onLeadChanged: () => void
  /** Names what this browser remembers of the block: open or shut, and the tab. */
  storageId: string
  /** Folded until somebody opens it, over something more important, such as a conversation. */
  startShut?: boolean
  /** More groups under these, such as a conversation's files. */
  children?: React.ReactNode
}) {
  const save = async (patch: Omit<Parameters<typeof saveLead>[0], "leadId">) => {
    try {
      await saveLead({ leadId: lead.id, ...patch })
      onLeadChanged()
    } catch (error) {
      showErrorToast(getLeadErrorMessage(error))
    }
  }
  return (
    <>
      <RecordDetails
        // The id the first of the three cards had, so a browser that folded it finds it folded.
        storageId={`${storageId}-person`}
        startShut={startShut}
        tabs={[
          {
            key: "general",
            name: "General",
            lines: (
              <PropertyRows>
                <PropertyTextRow
                  icon={<UserIcon />}
                  label="Name"
                  value={lead.name ?? ""}
                  onCommit={(name) => void save({ name: name || null })}
                />
                <PropertyFact icon={<MailIcon />} label="Email" value={lead.email} />
                <PropertyTextRow
                  icon={<BuildingIcon />}
                  label="Company"
                  value={lead.company ?? ""}
                  onCommit={(company) => void save({ company: company || null })}
                />
                <PropertyTextRow
                  icon={<PhoneIcon />}
                  label="Phone"
                  value={lead.phone ?? ""}
                  inputMode="tel"
                  onCommit={(phone) => void save({ phone: phone || null })}
                />
              </PropertyRows>
            ),
          },
          {
            key: "deal",
            name: "Deal",
            lines: (
              <PropertyRows>
                <PropertyMenuRow
                  icon={<CircleDotIcon />}
                  label="Status"
                  value={
                    <span className="flex min-w-0 items-center gap-2">
                      <Dot className={DOT.stage[lead.stage]} />
                      <span className="truncate">{CRM_STAGE_LABELS[lead.stage]}</span>
                    </span>
                  }
                  options={CRM_STAGES.map((stage) => ({ value: stage, label: CRM_STAGE_LABELS[stage] }))}
                  selected={lead.stage}
                  onPick={(stage) => void save({ stage: stage as CrmStage })}
                />
                {/* What the whole job is worth, typed in dollars and stored in cents. */}
                <PropertyTextRow
                  icon={<CircleDollarSignIcon />}
                  label="Worth"
                  name="What the whole job is worth"
                  value={centsToDollars(lead.valueCents)}
                  shown={lead.valueCents ? formatMoney(lead.valueCents) : ""}
                  before="$"
                  inputMode="decimal"
                  placeholder="0"
                  onCommit={(text) => {
                    const cents = dollarsToCents(text)
                    // Unreadable goes back to what was saved rather than to zero.
                    if (cents === null) return false
                    if (cents !== lead.valueCents) void save({ valueCents: cents })
                  }}
                />
                <PropertyBoxRow
                  icon={<TagIcon />}
                  label="Tags"
                  value={lead.tags.length ? lead.tags.join(", ") : "None"}
                  tone={lead.tags.length ? "plain" : "empty"}
                >
                  <LeadTagsBox leadId={lead.id} tags={lead.tags} siteTags={siteTags} onChanged={onLeadChanged} />
                </PropertyBoxRow>
              </PropertyRows>
            ),
          },
          {
            key: "follow-up",
            name: "Follow up",
            tip: "On the day, a notice appears in the bell with the note.",
            lines: (
              <PropertyRows>
                <PropertyDayRow
                  icon={<CalendarIcon />}
                  label="Date"
                  value={lead.follow_up_at ? <PropertyDate value={lead.follow_up_at} /> : "None"}
                  tone={lead.follow_up_at ? "plain" : "empty"}
                  day={lead.follow_up_at ? new Date(lead.follow_up_at) : null}
                  clearLabel="Clear the date"
                  onPick={(day) => void save({ followUpAt: day ? day.toISOString() : null })}
                />
                <PropertyTextRow
                  icon={<StickyNoteIcon />}
                  label="Note"
                  value={lead.followUpNote ?? ""}
                  multiline
                  placeholder="Ask whether they got the quote"
                  onCommit={(followUpNote) => void save({ followUpNote: followUpNote || null })}
                />
              </PropertyRows>
            ),
          },
        ]}
      />
      {children}
    </>
  )
}

/**
 * A lead's tags (CRM task 27): what kind of lead it is, beside the status,
 * which is how far along. Typing adds one with Enter or a comma, a click picks
 * one the site already uses, and its × takes one away. Each change saves on
 * its own.
 */
export function LeadTagsBox({
  leadId,
  tags,
  siteTags,
  onChanged,
}: {
  leadId: string
  tags: string[]
  siteTags: string[]
  /** Saved, with the tags as they are now, A to Z. */
  onChanged: (tags: string[]) => void
}) {
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const change = async (mode: "add" | "remove", value: string) => {
    const tag = normalizeLeadTag(value)
    if (!tag || busy) return
    setBusy(true)
    try {
      await changeLeadTagOn(leadId, mode, tag)
      if (mode === "add") setText("")
      const others = tags.filter((other) => other !== tag)
      onChanged(mode === "add" ? [...others, tag].sort() : others)
    } catch (error) {
      showErrorToast(getLeadErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const typed = normalizeLeadTag(text) ?? ""
  const offered = siteTags
    .filter((tag) => !tags.includes(tag) && (!typed || tag.startsWith(typed)))
    .slice(0, 8)
  return (
    <div className="grid gap-2">
      {tags.length ? (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags on this lead">
          {tags.map((tag) => (
            <li
              key={tag}
              className="flex items-center gap-1 rounded-md bg-muted py-0.5 pr-0.5 pl-2 text-sm"
            >
              {tag}
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Take off ${tag}`}
                disabled={busy}
                onClick={() => void change("remove", tag)}
              >
                <XIcon className="size-3" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <Input
        autoFocus
        value={text}
        placeholder="Add a tag"
        aria-label="Add a tag"
        maxLength={60}
        onChange={(event) => {
          const value = event.target.value
          // A comma adds what was typed before it, as a tag list is typed.
          if (value.includes(",")) {
            void change("add", value.split(",")[0] ?? "")
            return
          }
          setText(value)
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            void change("add", text)
          }
        }}
      />
      {offered.length ? (
        <div className="flex flex-wrap gap-1.5">
          {offered.map((tag) => (
            <Button
              key={tag}
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              onClick={() => void change("add", tag)}
            >
              {tag}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
