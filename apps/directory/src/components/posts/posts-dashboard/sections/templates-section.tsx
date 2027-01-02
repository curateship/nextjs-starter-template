import * as React from "react"
import { LayoutTemplateIcon } from "lucide-react"

import { EmptyRecord } from "@/components/crm/record-frame"
import { deleteBulk } from "@/components/directory/record-bulk"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { TemplateRecord } from "@/components/posts/posts-dashboard/template-record"
import type { RecordAction } from "@/components/shared/record-footer"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { deleteAction, duplicateAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { copyPostTemplate, removePostTemplate, saveNewPostTemplate } from "@/lib/api/posts/setup"
import { formatDate } from "@/lib/format/format-time"
import { readOneOf, useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { MAX_TEMPLATE_NAME } from "@/lib/posts/post-limits"
import { type PostTemplate, templateHeadings } from "@/lib/posts/post-templates"

type Data = Extract<PostsLoaded, { section: "templates" }>

const NOUN = { one: "template", many: "templates" }
const SORTS = ["title", "updated"] as const
type Sort = (typeof SORTS)[number]
const startsWith = (column: Sort) => (column === "title" ? "asc" : "desc")

/** One that can't go does not stop the rest, and stays ticked. */
async function removeTemplates(ids: readonly string[]) {
  const done: string[] = []
  const kept: string[] = []
  for (const id of ids) {
    try {
      await removePostTemplate(id)
      done.push(id)
    } catch {
      kept.push(id)
    }
  }
  return { done, kept }
}

/**
 * The Post templates row (task posts/01, Part 11): the headings a new post can
 * start from. A site holds up to 50, so the whole list is here, searched by
 * name and sorted in the browser.
 */
export function TemplatesSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const all = data.templates
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const sort = readOneOf(search.sort, SORTS) ?? "title"
  const direction = search.direction ?? startsWith(sort)
  const toggleSort = useListSort<Sort>({ sort, direction }, startsWith)
  const rows = React.useMemo(() => {
    const found = needle ? all.filter((template) => template.name.toLowerCase().includes(needle)) : [...all]
    const order = (a: PostTemplate, b: PostTemplate) =>
      sort === "title" ? a.name.localeCompare(b.name) : new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
    return found.sort((a, b) => (direction === "asc" ? order(a, b) : order(b, a)))
  }, [all, needle, sort, direction])
  const openId = search.open
  const openRow = all.find((template) => template.id === openId)
  const work = useRecordWork({ describeError: getPostErrorMessage, refresh: onChanged })
  const list = useRecordsList({
    noun: NOUN,
    rows,
    openId,
    filterKey: q,
    listKey: [q, sort, direction].join("|"),
    work,
    describeError: getPostErrorMessage,
  })
  const { ticked } = list

  const actionsOf = ({ id, name }: Pick<PostTemplate, "id" | "name">): RecordAction[] => [
    duplicateAction(
      () =>
        void work.run(async () => {
          const made = await work.many([id], () => copyPostTemplate(id))
          await work.refresh()
          setListSearch({ open: made.id })
        })
    ),
    deleteAction({
      title: `Delete ${name}?`,
      description: "Posts started from it stay as they are. This can't be undone.",
      describeError: getPostErrorMessage,
      work: () => list.deleteMany(() => removeTemplates([id])),
    }),
  ]

  const middle = (
    <RecordsList<PostTemplate, Sort>
      name="post-templates"
      list={list}
      rows={rows}
      heading={{ icon: LayoutTemplateIcon, label: "Post templates" }}
      search={{ value: q, label: "Search templates by name" }}
      primary={
        <NewTemplateDropdown
          onCreated={async (id) => {
            await work.refresh()
            setListSearch({ open: id })
          }}
        />
      }
      main={{
        key: "title",
        label: "Template",
        cell: (template) => ({
          lead: <LayoutTemplateIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />,
          name: template.name,
          line: templateHeadings(template.body).join(" · ") || "No headings yet",
        }),
      }}
      columns={[
        { key: "updated", label: "Updated", width: 120, cell: (template) => formatDate(template.updatedAt) },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={{ sort: "title", direction: startsWith("title") }}
      actions={actionsOf}
      bulk={{
        actions: [deleteBulk(list, "Posts started from them stay as they are. This can't be undone.", () => removeTemplates(ticked))],
      }}
      empty={
        needle ? (
          <NoMatches words={q} noun="templates" onClear={() => setListSearch({ q: undefined })} />
        ) : (
          "No templates yet. A template is headings a new post can start from. Make one with New template."
        )
      }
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
      content: openRow ? (
        <TemplateRecord key={openRow.id} template={openRow} work={work} actionsOf={actionsOf} onSaved={onChanged} />
      ) : (
        <EmptyRecord
          title="Template"
          icon={<LayoutTemplateIcon aria-hidden />}
          line={needle ? NO_MATCH_LINE : "Make a template with New template to see it here."}
          hideLabel="Hide the template"
        />
      ),
    },
  })
}

/** New template: a name, as a dropdown under its button. Its headings are written on the right. */
function NewTemplateDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  return (
    <NewRecord
      noun="template"
      empty={{ name: "" }}
      missing={({ name }) => ({ name: name.trim() ? undefined : "Give the template a name." })}
      describeError={getPostErrorMessage}
      create={({ name }) => saveNewPostTemplate(name.trim())}
      onCreated={(made) => onCreated(made.id)}
    >
      {(form) => (
        <NewText
          form={form}
          name="name"
          label="Name"
          hint="New post lists it under this name."
          max={MAX_TEMPLATE_NAME}
          example="Restaurant review"
          autoFocus
        />
      )}
    </NewRecord>
  )
}
