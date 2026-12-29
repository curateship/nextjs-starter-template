import * as React from "react"
import { CopyIcon, LayoutTemplateIcon, PlusIcon, Trash2Icon } from "lucide-react"

import { CrmListHeader, CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { NoMatches, useOpenFirstRow } from "@/components/directory/listings-dashboard/section-parts"
import { TemplateRecord } from "@/components/posts/posts-dashboard/template-record"
import type { PostsLoaded, PostsSectionProps } from "@/components/posts/posts-dashboard/load-section"
import { BoxProblem } from "@/components/shared/box-problem"
import { CharacterCount } from "@/components/shared/character-count"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { FieldLabel } from "@/components/ui/field-label"
import { Input } from "@/components/ui/input"
import { TableCell } from "@/components/ui/table"
import { getPostErrorMessage } from "@/lib/api/posts/posts"
import { copyPostTemplate, removePostTemplate, saveNewPostTemplate } from "@/lib/api/posts/setup"
import { formatDate } from "@/lib/format/format-time"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useNeededBoxes } from "@/lib/hooks/use-needed-boxes"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { templateHeadings, type PostTemplate } from "@/lib/posts/post-templates"
import { MAX_TEMPLATE_NAME } from "@/lib/posts/post-limits"

type Data = Extract<PostsLoaded, { section: "templates" }>

/**
 * The Post templates row (task posts/01, Part 11): the headings a new post can start
 * from. A site holds few, so the whole list is here and the search is by name.
 */
export function TemplatesSection({ data, search, frame, onChanged }: PostsSectionProps<Data>) {
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const all = data.templates
  const q = search.q ?? ""
  const needle = q.trim().toLowerCase()
  const rows = needle ? all.filter((template) => template.name.toLowerCase().includes(needle)) : all
  const ids = rows.map((template) => template.id)
  const openId = search.open
  useOpenFirstRow(ids, openId)
  const openRow = all.find((template) => template.id === openId) ?? null

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [confirm, setConfirm] = React.useState<PostTemplate[] | null>(null)
  // Held through the window's closing fade, so its words stay.
  const lastConfirm = useLastValue(confirm) ?? []
  const [run, busy] = useAsyncAction(getPostErrorMessage)
  const [pressedId, setPressedId] = React.useState<string>()
  useClearSelectionOnListChange(selection.setSelected, q)

  const duplicate = (id: string) =>
    void run(async () => {
      const made = await copyPostTemplate(id)
      await onChanged()
      setOpen(made.id)
    })

  const actionsFor = (template: PostTemplate): RowMenuItem[] => [
    { label: "Duplicate", icon: <CopyIcon className="size-4" />, onSelect: () => duplicate(template.id) },
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setConfirm([template]) },
  ]

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }
  const ticked = all.filter((template) => selection.selected.has(template.id))
  const rightClicked = rightClick ? all.find((template) => template.id === rightClick.id) : undefined

  const remove = () =>
    void run(async () => {
      if (!confirm) return
      // One that fails does not stop the rest, and stays ticked.
      const kept: string[] = []
      let reason: unknown
      for (const template of confirm) {
        try {
          await removePostTemplate(template.id)
        } catch (error) {
          kept.push(template.id)
          reason ??= error
        }
      }
      selection.setSelected(new Set(kept))
      setConfirm(null)
      await onChanged()
      if (kept.length) throw reason
    })

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={<MiddleHeading icon={LayoutTemplateIcon} label="Post templates" />}
        end={<PanelReopenButton side="right" label="Show the template" />}
        selected={
          massSelect && ticked.length ? (
            <SelectedMenu
              count={ticked.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setConfirm(ticked)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for templates"
        search={{
          name: "template-search",
          label: "Search templates by name",
          placeholder: "Search templates",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={
          <NewTemplateDropdown
            onCreated={async (id) => {
              await onChanged()
              setOpen(id)
            }}
          />
        }
      />
      <CrmTable<"name">
        columns={[
          { key: "name", label: "Template", column: "main", className: "min-w-40", sortable: false },
          { key: "updated", label: "Updated", column: "meta", className: "hidden md:hidden @lg:table-cell", sortable: false },
        ]}
        sort="name"
        direction="asc"
        onSort={() => undefined}
        select={
          massSelect
            ? {
                noun: "templates",
                disabled: ids.length === 0,
                checked: selection.selectAllState(ids),
                onToggle: () => selection.toggleVisible(ids),
              }
            : null
        }
        empty={
          rows.length > 0 ? null : needle ? (
            <NoMatches words={q} noun="templates" onClear={() => setListSearch({ q: undefined })} />
          ) : (
            "No templates yet. A template is headings a new post can start from. Make one with New template."
          )
        }
      >
        {rows.map((template) => (
          <CrmTableRow
            key={template.id}
            open={template.id === openId}
            label={template.name}
            tick={{
              shown: massSelect,
              ticked: selection.selected.has(template.id),
              onToggle: () => selection.toggle(template.id),
            }}
            onOpen={() => {
              setPressedId(template.id)
              setOpen(template.id)
            }}
            buttons={[
              { label: `Duplicate ${template.name}`, icon: <CopyIcon className="size-4" />, onPress: () => duplicate(template.id) },
            ]}
            onDelete={() => setConfirm([template])}
            onRightClick={(x, y) => setRightClick({ id: template.id, x, y })}
          >
            <MainCell
              lead={<LayoutTemplateIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              name={template.name}
              line={templateHeadings(template.body).join(" · ") || "No headings yet"}
            />
            <TableCell column="mutedMeta" className="hidden md:hidden @lg:table-cell">
              {formatDate(template.updatedAt)}
            </TableCell>
          </CrmTableRow>
        ))}
      </CrmTable>
      {rightClick && rightClicked ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={actionsFor(rightClicked)}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  return frame({
    ids,
    showMiddleFor: q,
    showRightFor: pressedId && pressedId === openId ? pressedId : undefined,
    middle,
    right: {
      label: "Template",
      showLabel: "Show the template",
      content: openRow ? (
        <TemplateRecord key={openRow.id} template={openRow} actions={actionsFor(openRow)} busy={busy} onSaved={onChanged} />
      ) : (
        <EmptyRecord
          title="Template"
          icon={<LayoutTemplateIcon aria-hidden />}
          line={all.length ? "Click a template to see it here." : "Make a template with New template to see it here."}
          hideLabel="Hide the template"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
        title={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} templates?` : "Delete this template?"}
        description={`${lastConfirm.length > 1 ? `${lastConfirm.length} templates go` : `${lastConfirm[0]?.name ?? "It"} goes`} for good. Posts started from ${lastConfirm.length > 1 ? "them" : "it"} stay as they are.`}
        confirmLabel={lastConfirm.length > 1 ? `Delete ${lastConfirm.length} templates` : "Delete template"}
        destructive
        loading={busy}
        onConfirm={remove}
      />
    ),
  })
}

/** New template: a name, as a dropdown under its button. Its headings are written on the right. */
function NewTemplateDropdown({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [run, saving] = useAsyncAction(getPostErrorMessage)
  const needed = useNeededBoxes({ "new-template-name": name.trim() ? undefined : "Give the template a name." })
  return (
    <NewRecordDropdown
      label="New template"
      open={open}
      onOpenChange={(next) => {
        needed.startAgain()
        setOpen(next)
      }}
      submitLabel="Create template"
      busy={saving}
      onSubmit={() => {
        if (needed.refused()) return
        void run(async () => {
          const made = await saveNewPostTemplate(name.trim())
          setName("")
          needed.startAgain()
          setOpen(false)
          await onCreated(made.id)
        })
      }}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New template">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New template</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel htmlFor="new-template-name" hint="New post lists it under this name.">
            Name
          </FieldLabel>
          <CharacterCount value={name} max={MAX_TEMPLATE_NAME} />
        </div>
        <Input
          id="new-template-name"
          autoFocus
          value={name}
          maxLength={MAX_TEMPLATE_NAME}
          disabled={saving}
          {...needed.mark("new-template-name")}
          onChange={(event) => setName(event.target.value)}
        />
        <BoxProblem id="new-template-name" words={needed.words("new-template-name")} />
      </div>
    </NewRecordDropdown>
  )
}
