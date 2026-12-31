import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { ClipboardCheckIcon } from "lucide-react"

import { CrmListHeader } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, Dot, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NO_MATCH_LINE, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { DraftRecord } from "@/components/newsletters/dashboard/draft-record"
import type { NewsletterLoaded, NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { NewslettersTabs } from "@/components/newsletters/dashboard/newsletters-tabs"
import { TemplateRecord } from "@/components/newsletters/dashboard/template-record"
import { WriteDraftDropdown } from "@/components/newsletters/dashboard/write-draft"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TableCell } from "@/components/ui/table"
import type { NewsletterCounts, NewsletterNeed } from "@/lib/api/newsletters/dashboard"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { useListSearchNavigate } from "@/lib/nav/list-search"

type Data = Extract<NewsletterLoaded, { tab: "needs" }>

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
  counts,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & { counts: NewsletterCounts | undefined; onStarted: (job: NewsletterJobRow) => Promise<unknown> }) {
  const setListSearch = useListSearchNavigate()
  const navigate = useNavigate()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase()
  const needs = data.needs.filter((need) => !words || `${need.title} ${need.line}`.toLowerCase().includes(words))
  const ids = [...new Set(needs.flatMap((need) => recordOf(need) ?? []))]
  const openId = search.open
  useOpenFirstRow(ids, openId, q)

  // Two lines can lead to one draft, so which one is lit is the one clicked.
  const [clicked, setClicked] = React.useState<string | null>(null)
  const lit = needs.find((need) => need.id === clicked && recordOf(need) === openId) ?? needs.find((need) => recordOf(need) !== null && recordOf(need) === openId)
  // Adding the missing block takes a template's last line away, and it is still the template that is open.
  const listed = data.needs.some((need) => need.kind === "pick" && need.templateId === openId)
  const [templateId, setTemplateId] = React.useState<string>()
  if (listed && templateId !== openId) setTemplateId(openId)
  const template = listed || (openId !== undefined && templateId === openId)

  const open = (need: NewsletterNeed) => {
    if (need.kind === "who") return void navigate({ to: "/admin/settings/$tab", params: { tab: "newsletters" } })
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

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: openId,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<NewslettersTabs tab="needs" counts={counts} />}
          end={<PanelReopenButton side="right" label="Show the newsletter" />}
          menuLabel="More for Needs you"
          search={{
            name: "newsletter-needs-search",
            label: "Search what needs you",
            placeholder: "Search",
            value: q,
            onChange: (next) => setListSearch({ q: next.trim() ? next : undefined }),
          }}
          massSelect={null}
          primary={<WriteDraftDropdown onStarted={(job) => void onStarted(job)} />}
        />
        <CrmTable<"what">
          columns={[
            { key: "what", label: "What", column: "main", className: "min-w-40", sortable: false },
            { key: "kind", label: "Kind", column: "meta", sortable: false },
          ]}
          sort="what"
          direction="asc"
          onSort={() => undefined}
          select={null}
          actions={false}
          empty={needs.length ? null : words ? <NoMatches words={q} noun="lines" onClear={() => setListSearch({ q: undefined })} /> : "Nothing needs you."}
        >
          {needs.map((need) => (
            <CrmTableRow key={need.id} open={need === lit} label={`${need.title}, ${need.line}`} onOpen={() => open(need)}>
              <MainCell name={need.title} line={need.line} lead={<Dot className="bg-amber-500" />} />
              <TableCell column="meta">
                <Chip muted>{KINDS[need.kind]}</Chip>
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      </div>
    ),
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
          onChanged={onChanged}
          onCopied={(id) => navigate({ to: "/admin/newsletters", search: { tab: "templates", open: id } })}
          onDelete={letGo}
          onDraftStarted={(job) => void onStarted(job)}
        />
      ) : (
        <DraftRecord key={openId} draftId={openId} at={search.at} myAddress={myAddress} onListChanged={() => void onChanged()} onDeleted={letGo} />
      ),
    },
    windows: null,
  })
}
