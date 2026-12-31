import * as React from "react"
import { CopyIcon, LayoutTemplateIcon, StarIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmTable, CrmTableRow, Dot, DOT, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NO_MATCH_LINE, NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import type { NewsletterLoaded, NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { NewTemplateDropdown } from "@/components/newsletters/dashboard/new-template-dropdown"
import { NewslettersTabs } from "@/components/newsletters/dashboard/newsletters-tabs"
import { deleteTemplateQuestion, MAIN_STAYS, TemplateRecord } from "@/components/newsletters/dashboard/template-record"
import { QuestionDropdown } from "@/components/shared/clicked-dropdown"
import { PanelReopenButton } from "@/components/shared/three-panels"
import { TableCell } from "@/components/ui/table"
import { deleteBroadcastTemplates, setDefaultBroadcastTemplate } from "@/lib/api/email/broadcasts"
import type { NewsletterCounts } from "@/lib/api/newsletters/dashboard"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { addNewsletterTemplate, loadNewsletterTemplate, type NewsletterTemplateRow } from "@/lib/api/newsletters/templates"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

type Data = Extract<NewsletterLoaded, { tab: "templates" }>

/** The Templates tab (task newsletters/01, Part 11): the site's own newsletter templates, the main one first. */
export function TemplatesSection({
  data,
  search,
  frame,
  myAddress,
  counts,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & { counts: NewsletterCounts | undefined; onStarted: (job: NewsletterJobRow) => Promise<unknown> }) {
  const setListSearch = useListSearchNavigate()
  const openRecord = useOpenRecord()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase()
  const templates = data.templates.filter((template) => !words || template.name.toLowerCase().includes(words))
  const ids = templates.map((template) => template.id)
  const openId = search.open
  useOpenFirstRow(ids, openId, q)

  const [run, busy] = useAsyncAction(getNewsletterErrorMessage)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [asking, setAsking] = React.useState<NewsletterTemplateRow | null>(null)
  const asked = useLastValue(asking)
  // Make main from the list changes what the open one's Details say.
  const [reads, setReads] = React.useState(0)

  const openNew = async (id: string) => {
    await onChanged()
    setListSearch({ q: undefined, open: id })
  }
  const remove = async (id: string) => {
    await deleteBroadcastTemplates([id])
    setAsking(null)
    await onChanged()
    if (openId === id) openRecord(undefined)
  }
  const ask = (template: NewsletterTemplateRow) => (template.isMain ? showErrorToast(MAIN_STAYS) : setAsking(template))
  const clicked = rightClick ? templates.find((template) => template.id === rightClick.id) : undefined

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: openId,
    middle: (
      <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
        <CrmListHeader
          tabs={<NewslettersTabs tab="templates" counts={counts} />}
          end={<PanelReopenButton side="right" label="Show the template" />}
          menuLabel="More for templates"
          search={{
            name: "newsletter-templates-search",
            label: "Search templates by name",
            placeholder: "Search templates",
            value: q,
            onChange: (next) => setListSearch({ q: next.trim() ? next : undefined }),
          }}
          massSelect={null}
          primary={<NewTemplateDropdown onCreated={openNew} />}
        />
        <CrmTable<"name">
          columns={[
            { key: "name", label: "Template", column: "main", className: "min-w-40", sortable: false },
            { key: "blocks", label: "Blocks", column: "meta", sortable: false },
            { key: "used", label: "Last used", column: "meta", sortable: false, className: "hidden md:hidden @md:table-cell" },
          ]}
          sort="name"
          direction="asc"
          onSort={() => undefined}
          select={null}
          empty={templates.length ? null : words ? <NoMatches words={q} noun="templates" onClear={() => setListSearch({ q: undefined })} /> : "No templates yet. New template starts one."}
        >
          {templates.map((template) => (
            <CrmTableRow
              key={template.id}
              open={template.id === openId}
              label={template.name}
              onOpen={() => openRecord(template.id)}
              onDelete={() => ask(template)}
              onRightClick={(x, y) => setRightClick({ id: template.id, x, y })}
            >
              <MainCell name={template.name} lead={<Dot className={DOT.quiet} />}>
                {template.isMain ? <Chip className="shrink-0">Main</Chip> : null}
              </MainCell>
              <TableCell column="mutedMeta" className="tabular-nums">
                {template.blocks}
              </TableCell>
              <TableCell column="mutedMeta" className="hidden md:hidden @md:table-cell">
                {template.lastUsedAt ? formatDate(template.lastUsedAt) : "Never"}
              </TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
        {rightClick && clicked ? (
          <CrmRowMenu
            key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
            at={rightClick}
            massSelect={null}
            items={[
              ...(clicked.isMain
                ? []
                : [
                    {
                      label: "Make main",
                      icon: <StarIcon className="size-4" />,
                      onSelect: () =>
                        void run(async () => {
                          await setDefaultBroadcastTemplate(clicked.id, true)
                          await onChanged()
                          setReads((count) => count + 1)
                        }),
                    },
                  ]),
              {
                label: "Make a copy",
                icon: <CopyIcon className="size-4" />,
                onSelect: () =>
                  void run(async () => {
                    const { name, blocks } = await loadNewsletterTemplate(clicked.id)
                    await openNew((await addNewsletterTemplate({ name: `${name} copy`, blocks, numbered: true })).id)
                  }),
              },
              { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => ask(clicked) },
            ]}
            onClose={() => setRightClick(null)}
          />
        ) : null}
      </div>
    ),
    right: {
      label: "Template",
      showLabel: "Show the template",
      content: openId ? (
        <TemplateRecord
          key={`${openId}-${reads}`}
          templateId={openId}
          myAddress={myAddress}
          onChanged={onChanged}
          onCopied={openNew}
          onDelete={() => remove(openId)}
          onDraftStarted={(job) => void onStarted(job)}
        />
      ) : (
        <EmptyRecord
          hideLabel="Hide the template"
          title="Template"
          icon={<LayoutTemplateIcon aria-hidden />}
          line={templates.length ? "Click a template to see it here." : words ? NO_MATCH_LINE : "Make one with New template to see it here."}
        />
      ),
    },
    windows: (
      <QuestionDropdown
        open={asking !== null}
        onOpenChange={(next) => {
          if (!next) setAsking(null)
        }}
        {...deleteTemplateQuestion([asked?.name ?? ""])}
        destructive
        loading={busy}
        onConfirm={() => {
          if (asking) void run(() => remove(asking.id))
        }}
      />
    ),
  })
}
