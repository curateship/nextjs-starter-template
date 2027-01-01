import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ClipboardCheckIcon } from "lucide-react"

import { Dot } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DraftRecord } from "@/components/newsletters/dashboard/draft-record"
import type { NewsletterLoaded, NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { TemplateRecord } from "@/components/newsletters/dashboard/template-record"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import type { NewsletterNeed } from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { useListSearchNavigate } from "@/lib/nav/list-search"

type Data = Extract<NewsletterLoaded, { tab: "needs" }>

const NOUN = { one: "newsletter", many: "newsletters" }
const KINDS: Record<NewsletterNeed["kind"], string> = { draft: "Draft", name: "Name", change: "Changed", pick: "No block", who: "Settings" }

/** The record a line opens beside the list. Add who is writing leads to Settings instead. */
const recordOf = (need: NewsletterNeed) => (need.kind === "who" ? null : need.kind === "pick" ? need.templateId : need.draftId)

/**
 * The Needs you tab (task newsletters/01, Part 9): what waits for an answer, each
 * line opening the draft at the thing it names. A line goes by itself once it is
 * put right in the draft.
 */
export function NeedsSection({
  data,
  search,
  frame,
  myAddress,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & { onStarted: (job: NewsletterJobRow) => Promise<unknown> }) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase()
  const needs = data.needs.filter((need) => !words || `${need.title} ${need.line}`.toLowerCase().includes(words))
  const openId = search.open
  const work = useRecordWork({ describeError: getNewsletterErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: NOUN,
    // Two lines can lead to one draft.
    rows: [...new Set(needs.flatMap((need) => recordOf(need) ?? []))].map((id) => ({ id, name: id })),
    openId,
    filterKey: q,
    listKey: q,
    work,
    describeError: getNewsletterErrorMessage,
  })

  // Two lines can lead to one draft, so which one is lit is the one clicked.
  const [clicked, setClicked] = React.useState<string | null>(null)
  const lit = needs.find((need) => need.id === clicked && recordOf(need) === openId) ?? needs.find((need) => recordOf(need) !== null && recordOf(need) === openId)
  // Adding the missing block takes a template's last line away, and it is still the template that is open.
  const listed = data.needs.some((need) => need.kind === "pick" && need.templateId === openId)
  const [templateId, setTemplateId] = React.useState<string>()
  if (listed && templateId !== openId) setTemplateId(openId)
  const template = listed || (openId !== undefined && templateId === openId)

  const open = (need: NewsletterNeed) => {
    if (need.kind === "who") return void navigate({ to: "/admin/newsletters", search: (now) => ({ ...now, setting: "who" }) })
    setClicked(need.id)
    void navigate({
      to: "/admin/newsletters",
      search: (before) => ({ ...before, open: recordOf(need) ?? undefined, at: need.kind === "pick" ? undefined : (need.blockId ?? undefined) }),
    })
  }
  const letGo = async () => {
    await onChanged()
    setListSearch({ open: undefined, at: undefined })
  }

  const middle = (
    <RecordsList<NewsletterNeed, "what">
      name="newsletter-needs"
      // The rows are lines, and what opens is the draft or the template one leads to.
      list={{ ...list, openId: lit?.id, open: (id) => open(needs.find((need) => need.id === id)!) }}
      rows={needs}
      tabs={<ListTabs value="needs" />}
      search={{ value: q, label: "Search what needs you" }}
      primary={<WriteDraftDropdown onStarted={(job) => void onStarted(job)} />}
      main={{
        key: "what",
        label: "Name",
        sortable: false,
        cell: (need) => ({ name: need.title || "No subject", line: need.line, lead: <Dot className="bg-amber-500" /> }),
      }}
      columns={[{ key: "kind", label: "What", sortable: false, width: 150, cell: (need) => KINDS[need.kind] }]}
      sort="what"
      direction="asc"
      onSort={() => undefined}
      bulk={null}
      empty={words ? <NoMatches words={q} noun="lines" onClear={() => setListSearch({ q: undefined })} /> : "Nothing needs you."}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: q,
    showRightFor: openId,
    middle,
    right: {
      label: template ? "Template" : "Newsletter",
      showLabel: template ? "Show the template" : "Show the newsletter",
      content: !openId ? (
        <EmptyRecord
          hideLabel="Hide the newsletter"
          title="Newsletter"
          icon={<ClipboardCheckIcon aria-hidden />}
          line={words && !needs.length ? NO_MATCH_LINE : "What waits for your answer shows here."}
        />
      ) : template ? (
        <TemplateRecord
          key={openId}
          templateId={openId}
          myAddress={myAddress}
          openForm={work.openForm}
          onChanged={onChanged}
          onCopied={(id) => navigate({ to: "/admin/newsletters", search: { tab: "templates", open: id } })}
          onDelete={letGo}
          onDraftStarted={(job) => void onStarted(job)}
        />
      ) : (
        <DraftRecord key={openId} draftId={openId} at={search.at} myAddress={myAddress} openForm={work.openForm} onListChanged={() => void onChanged()} onDeleted={letGo} />
      ),
    },
  })
}
