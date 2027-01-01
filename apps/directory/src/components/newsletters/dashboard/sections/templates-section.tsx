import { LayoutTemplateIcon, StarIcon } from "lucide-react"

import { Chip, Dot, DOT } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import type { NewsletterLoaded, NewsletterSectionProps } from "@/components/newsletters/dashboard/load-section"
import { NewTemplateDropdown } from "@/components/newsletters/dashboard/new-template-dropdown"
import { deleteTemplateQuestion, MAIN_STAYS, TemplateRecord } from "@/components/newsletters/dashboard/template-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { ListTabs } from "@/components/shared/three-panel/list-tabs"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { deleteBroadcastTemplates, setDefaultBroadcastTemplate } from "@/lib/api/email/broadcasts"
import { getNewsletterErrorMessage } from "@/lib/api/newsletters/errors"
import type { NewsletterJobRow } from "@/lib/api/newsletters/newsletters"
import { addNewsletterTemplate, loadNewsletterTemplate, type NewsletterTemplateRow } from "@/lib/api/newsletters/templates"
import { formatDate } from "@/lib/format/format-time"
import { useListSearchNavigate } from "@/lib/nav/list-search"

type Data = Extract<NewsletterLoaded, { tab: "templates" }>

const NOUN = { one: "template", many: "templates" }

async function removeTemplate(id: string) {
  await deleteBroadcastTemplates([id])
  return { done: [id], kept: [] }
}

/** The Templates tab (task newsletters/01, Part 11): the site's own newsletter templates, the main one first. */
export function TemplatesSection({
  data,
  search,
  frame,
  myAddress,
  onStarted,
  onChanged,
}: NewsletterSectionProps<Data> & { onStarted: (job: NewsletterJobRow) => Promise<unknown> }) {
  const setListSearch = useListSearchNavigate()
  const q = search.q ?? ""
  const words = q.trim().toLowerCase()
  const rows = data.templates.filter((template) => !words || template.name.toLowerCase().includes(words))
  const openId = search.open
  const work = useRecordWork({ describeError: getNewsletterErrorMessage, refresh: onChanged })
  const list = useRecordsList({ noun: NOUN, rows, openId, filterKey: q, listKey: q, work, describeError: getNewsletterErrorMessage })

  const openNew = async (id: string) => {
    await onChanged()
    setListSearch({ q: undefined, open: id })
  }

  const actionsOf = ({ id, name, isMain }: NewsletterTemplateRow): RecordAction[] => [
    ...(isMain ? [] : [{ tick: "main", label: "Make main", icon: StarIcon, act: () => work.act(id, () => setDefaultBroadcastTemplate(id, true)) }]),
    duplicateAction(
      () =>
        void work.run(async () => {
          const copied = await work.many([id], () => loadNewsletterTemplate(id))
          await openNew((await addNewsletterTemplate({ name, blocks: copied.blocks, copy: true })).id)
        })
    ),
    {
      ...deleteAction({
        ...deleteTemplateQuestion(name),
        describeError: getNewsletterErrorMessage,
        work: () => list.deleteMany(() => removeTemplate(id)),
      }),
      refusal: isMain ? MAIN_STAYS : null,
    },
  ]

  const middle = (
    <RecordsList<NewsletterTemplateRow, "name">
      name="newsletter-templates"
      list={list}
      rows={rows}
      tabs={<ListTabs value="templates" />}
      search={{ value: q, label: "Search templates by name" }}
      primary={<NewTemplateDropdown onCreated={openNew} />}
      main={{
        key: "name",
        label: "Template",
        sortable: false,
        cell: (template) => ({
          name: template.name,
          lead: <Dot className={DOT.quiet} />,
          children: template.isMain ? <Chip className="shrink-0">Main</Chip> : null,
        }),
      }}
      columns={[
        { key: "blocks", label: "Blocks", sortable: false, cellClassName: "tabular-nums", cell: (template) => template.blocks },
        {
          key: "used",
          label: "Last used",
          sortable: false,
          className: "hidden md:hidden @md:table-cell",
          cell: (template) => (template.lastUsedAt ? formatDate(template.lastUsedAt) : "Never"),
        },
      ]}
      sort="name"
      direction="asc"
      onSort={() => undefined}
      actions={actionsOf}
      bulk={null}
      empty={words ? <NoMatches words={q} noun="templates" onClear={() => setListSearch({ q: undefined })} /> : "No templates yet. New template starts one."}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Template",
      showLabel: "Show the template",
      content: openId ? (
        <TemplateRecord
          key={`${openId}-${work.version}`}
          templateId={openId}
          myAddress={myAddress}
          openForm={work.openForm}
          onChanged={onChanged}
          onCopied={openNew}
          onDelete={() => list.deleteMany(() => removeTemplate(openId))}
          onDraftStarted={(job) => void onStarted(job)}
        />
      ) : (
        <EmptyRecord
          hideLabel="Hide the template"
          title="Template"
          icon={<LayoutTemplateIcon aria-hidden />}
          line={words ? NO_MATCH_LINE : "Make one with New template to see it here."}
        />
      ),
    },
  })
}
