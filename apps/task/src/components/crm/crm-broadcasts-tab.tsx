import * as React from "react"
import { useRouter } from "@tanstack/react-router"
import { CopyIcon, LayoutTemplateIcon, MailIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react"

import {
  BroadcastRecord,
  BROADCAST_STATUS_LABELS,
  broadcastProgress,
  TemplateRecord,
} from "@/components/crm/broadcast-records"
import { useBroadcastForm } from "@/components/crm/crm-add-forms"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmListHeader, CrmRowMenu } from "@/components/crm/crm-row"
import { Chip, CrmGroupRow, CrmTable, CrmTableRow, Dot, DOT, MainCell, useFolds } from "@/components/crm/crm-table"
import { TableCell } from "@/components/ui/table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { LoadMoreButton } from "@/components/shared/load-more-button"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { ViewMenu, type ViewChoice } from "@/components/shared/view-menu"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  createBroadcastTemplate,
  deleteBroadcasts,
  deleteBroadcastTemplates,
  duplicateBroadcast,
  getBroadcastErrorMessage,
  loadBroadcastsPage,
  loadBroadcastTemplates,
  setDefaultBroadcastTemplate,
  type BroadcastListItem,
  type BroadcastsPage,
  type BroadcastTemplateItem,
} from "@/lib/api/email/broadcasts"
import type { SegmentChoice } from "@/lib/api/people/contact-segments"
import type { BroadcastBlockDefaults } from "@/lib/broadcasts/blocks"
import type { CrmBroadcastSearch, CrmBroadcastView, CrmSearch } from "@/lib/crm/crm-search"
import { formatInboxTime } from "@/lib/crm/inbox-time"
import { plural } from "@/lib/format/plural"
import { quoteOneLine } from "@/lib/format/quote-text"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { showErrorToast } from "@/lib/toast/error-toast"

/**
 * The CRM's Broadcasts tab (Part C of the CRM task, 7 Nov 2026): every
 * broadcast as rows under Drafts, Scheduled, Sent and Templates, written in
 * the right panel, never on a page of its own (Tyler: "consolidate this into
 * the CRM dashboard too and not linked it outside").
 *
 * - **Header:** the CRM's one header: "N selected" while rows are ticked,
 *   New broadcast (New template in the Templates view), and the ⋮ with
 *   Search and Mass select.
 * - **Rows:** the subject, the only thing a broadcast is called, and when it last
 *   changed or went, then how far its send got. Right-click has Mass select,
 *   Make a copy, Delete. A template row's right-click has New broadcast from
 *   it, Make default, Mass select and Delete.
 * - **More than one page:** the route reads the first 200; Load more under
 *   the table brings the next 200 of the same view and search.
 * - **Right:** the open broadcast (`BroadcastRecord`) or a template
 *   (`TemplateRecord`). The app's own emails have a section of their own,
 *   System emails, since 9 Nov 2026.
 */
export function CrmBroadcastsTab({
  page,
  myAddress,
  templates,
  segments,
  blockDefaults,
  search,
  heading,
  headingEnd,
  frame,
}: {
  page: BroadcastsPage
  /** The signed-in address, which "Send a test" starts on. */
  myAddress: string
  templates: BroadcastTemplateItem[]
  segments: SegmentChoice[]
  blockDefaults: BroadcastBlockDefaults
  search: CrmSearch
  /** The start of the middle's header: the section's icon and name. */
  heading: React.ReactNode
  /** The end of the middle's header: the button that reopens a shut right panel. */
  headingEnd: React.ReactNode
  /** Draws the section into the dashboard's one frame. */
  frame: CrmFrame
}) {
  const router = useRouter()
  // The reader left only this tab's keys in the address (`readCrmSearch`).
  const listSearch = search as CrmBroadcastSearch
  const view: CrmBroadcastView = listSearch.view ?? "all"
  const folds = useFolds()
  const setListSearch = useListSearchNavigate()
  const setOpenRecord = useOpenRecord()
  const openId = listSearch.open
  const refresh = () => router.invalidate()

  const open = (id: string | undefined) => setOpenRecord(id)

  const query = (listSearch.q ?? "").trim().toLowerCase()
  const shownTemplates = templates.filter((template) => !query || template.name.toLowerCase().includes(query))

  // Broadcasts past the route's first page, brought in by Load more. A fresh
  // page from the route (a refresh, another view or search) starts over.
  const [more, setMore] = React.useState<BroadcastListItem[]>([])
  const [pageShown, setPageShown] = React.useState(page)
  if (pageShown !== page) {
    setPageShown(page)
    setMore([])
  }
  const onFirstPage = new Set(page.broadcasts.map((item) => item.id))
  const broadcasts = [...page.broadcasts, ...more.filter((item) => !onFirstPage.has(item.id))]
  const hasMore = broadcasts.length < page.total
  const [runLoadMore, loadingMore] = useAsyncAction(getBroadcastErrorMessage)
  const loadMore = () => {
    if (loadingMore) return
    void runLoadMore(async () => {
      const next = await loadBroadcastsPage({
        search: listSearch.q,
        limit: 200,
        offset: broadcasts.length,
        group: view === "drafts" || view === "scheduled" || view === "sent" ? view : undefined,
      })
      setMore((current) => [...current, ...next.broadcasts])
    })
  }

  const ids = view === "templates" ? shownTemplates.map((template) => template.id) : broadcasts.map((item) => item.id)

  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  useClearSelectionOnListChange(selection.setSelected, `${view}|${query}`)
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [deleteTargets, setDeleteTargets] = React.useState<BroadcastListItem[] | null>(null)
  const closingDeleteTargets = useLastValue(deleteTargets)
  const [runDelete, deleting] = useAsyncAction(getBroadcastErrorMessage)
  const [templateDelete, setTemplateDelete] = React.useState<BroadcastTemplateItem[] | null>(null)
  const closingTemplateDelete = useLastValue(templateDelete)
  const [runTemplateDelete, deletingTemplates] = useAsyncAction(getBroadcastErrorMessage)

  // New broadcast, held here so a template can open it with itself picked.
  const [newOpen, setNewOpen] = React.useState(false)
  const newBroadcast = useBroadcastForm({
    templates,
    onCreated: async (broadcastId) => {
      setNewOpen(false)
      // Read the list again first, then open the new one (see `copy`).
      await refresh()
      setListSearch({ view: undefined, q: undefined, open: broadcastId })
    },
  })
  /**
   * "New broadcast from it": New broadcast opens with this template picked,
   * to type the subject (Tyler, 13 Dec 2026, picked "From-template asks a
   * name"). The list moves to All, where the New broadcast button is.
   */
  const startFrom = (template: BroadcastTemplateItem) => {
    newBroadcast.pickTemplate(template.id)
    setListSearch({ view: undefined, q: undefined, open: undefined })
    setNewOpen(true)
  }
  const makeDefault = (template: BroadcastTemplateItem, isDefault: boolean) =>
    void setDefaultBroadcastTemplate(template.id, isDefault)
      .then(refresh)
      .catch((error) => showErrorToast(getBroadcastErrorMessage(error)))

  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const copy = async (broadcastId: string) => {
    try {
      const made = await duplicateBroadcast(broadcastId)
      // The copy is a draft, so it opens under Drafts.
      // The list is read again first, then the new one opened: the other way
      // round, the read raced the address change and the row only showed
      // after another click (Tyler, 7 Nov 2026).
      await refresh()
      setListSearch({ view: undefined, q: undefined, open: made.id })
    } catch (error) {
      showErrorToast(getBroadcastErrorMessage(error))
    }
  }

  const pills: ViewChoice[] = [
    { value: "all", label: "All", count: page.counts.drafts + page.counts.scheduled + page.counts.sent },
    { value: "drafts", label: "Drafts", count: page.counts.drafts },
    { value: "scheduled", label: "Scheduled", count: page.counts.scheduled },
    { value: "sent", label: "Sent", count: page.counts.sent },
    { value: "templates", label: "Templates", count: page.counts.templates },
  ]
  const ticked = broadcasts.filter((item) => selection.selected.has(item.id))
  const tickedTemplates = shownTemplates.filter((template) => selection.selected.has(template.id))
  const tickedCount = view === "templates" ? tickedTemplates.length : ticked.length

  const middle = (
    <div className="@container flex h-full min-h-0 flex-col overflow-hidden bg-card">
      <CrmListHeader
        tabs={heading}
        end={headingEnd}
        selected={
          massSelect && tickedCount ? (
            <SelectedMenu
              count={tickedCount}
              busy={view === "templates" ? deletingTemplates : deleting}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  onClick={() => {
                    menu.close()
                    if (view === "templates") setTemplateDelete(tickedTemplates)
                    else setDeleteTargets(ticked)
                  }}
                >
                  <Trash2Icon className="size-4 text-muted-foreground" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        view={
          <ViewMenu
        label="Which broadcasts"
        value={view}
        onValueChange={(value) =>
        setListSearch({
        view: value === "all" ? undefined : value,
        // A broadcast stays open across its pills; a template is another
        // kind of record, so crossing to or from it lets go.
        ...((value === "templates") !== (view === "templates") ? { open: undefined } : {}),
        })
        }
        choices={pills}
        />
        }
        primary={
          view === "templates" ? (
            <NewTemplateDropdown
              onCreated={async (templateId) => {
                await refresh()
                setListSearch({ q: undefined, open: templateId })
              }}
            />
          ) : (
            <NewBroadcastDropdown open={newOpen} onOpenChange={setNewOpen} form={newBroadcast} />
          )
        }
        menuLabel="More for broadcasts"
        search={{
          name: "broadcast-search",
          label: view === "templates" ? "Search templates" : "Search broadcasts",
          placeholder: view === "templates" ? "Search templates" : "Search broadcasts",
          value: listSearch.q ?? "",
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
      />
      {view === "templates" ? (
        <CrmTable
          columns={[
            { key: "name", label: "Template", sortable: false, column: "main", className: "min-w-40" },
            { key: "blocks", label: "Blocks", sortable: false, column: "preview" },
            { key: "changed", label: "Changed", sortable: false, column: "meta" },
          ]}
          sort="changed"
          direction="desc"
          onSort={() => undefined}
          select={
            massSelect
              ? {
                  noun: "templates",
                  disabled: shownTemplates.length === 0,
                  checked: selection.selectAllState(shownTemplates.map((template) => template.id)),
                  onToggle: () => selection.toggleVisible(shownTemplates.map((template) => template.id)),
                }
              : null
          }
          empty={
            shownTemplates.length ? null : query ? (
              <span className="grid justify-items-center gap-2">
                No template matches "{query}".
                <Button type="button" variant="outline" size="sm" onClick={() => setListSearch({ q: undefined })}>
                  Clear filters
                </Button>
              </span>
            ) : (
              "No template yet. New template starts one."
            )
          }
        >
          {shownTemplates.map((template) => (
            <CrmTableRow
              key={template.id}
              open={template.id === openId}
              label={template.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(template.id), onToggle: () => selection.toggle(template.id) }}
              onOpen={() => open(template.id)}
              onDelete={() => setTemplateDelete([template])}
              onRightClick={(x, y) => setRightClick({ id: template.id, x, y })}
            >
              {/* The default one says so by its name, at every width (Tyler,
                  13 Dec 2026, picked "Default label by the name"). */}
              <MainCell name={template.name} lead={<Dot className={DOT.quiet} />}>
                {template.isDefault ? <Chip className="shrink-0">Default</Chip> : null}
              </MainCell>
              <TableCell column="preview">
                <Chip muted>
                  {template.blocks.length} {plural(template.blocks.length, "block")}
                </Chip>
              </TableCell>
              <TableCell column="mutedMeta">{formatInboxTime(template.updated_at)}</TableCell>
            </CrmTableRow>
          ))}
        </CrmTable>
      ) : (
        <CrmTable
          columns={[
            { key: "name", label: "Broadcast", sortable: false, column: "main", className: "min-w-40" },
            { key: "status", label: "Status", sortable: false, column: "preview" },
            { key: "sent", label: "Progress", sortable: false, column: "preview", className: "hidden md:hidden @4xl:table-cell" },
            { key: "changed", label: view === "drafts" ? "Changed" : view === "scheduled" ? "Goes" : view === "sent" ? "Went" : "When", sortable: false, column: "meta" },
          ]}
          sort="changed"
          direction="desc"
          onSort={() => undefined}
          select={
            massSelect
              ? {
                  noun: "broadcasts",
                  disabled: broadcasts.length === 0,
                  checked: selection.selectAllState(broadcasts.map((item) => item.id)),
                  onToggle: () => selection.toggleVisible(broadcasts.map((item) => item.id)),
                }
              : null
          }
          after={hasMore ? <LoadMoreButton loading={loadingMore} onClick={loadMore} /> : null}
          empty={
            broadcasts.length ? null : query ? (
              <span className="grid justify-items-center gap-2">
                No broadcast matches "{query}".
                <Button type="button" variant="outline" size="sm" onClick={() => setListSearch({ q: undefined })}>
                  Clear filters
                </Button>
              </span>
            ) : view === "drafts" || view === "all" ? (
              "No draft. New broadcast starts one."
            ) : view === "scheduled" ? (
              "Nothing is waiting to go out."
            ) : (
              "Nothing has been sent yet."
            )
          }
        >
          {sectionsOf(broadcasts, view).map((section) => (
            <React.Fragment key={section.key}>
              {section.label ? (
                <CrmGroupRow
                  label={section.label}
                  count={section.items.length}
                  folded={folds.folded(section.key)}
                  onToggle={() => folds.toggle(section.key)}
                />
              ) : null}
              {folds.folded(section.key) ? null : section.items.map((item) => (
            <CrmTableRow
              key={item.id}
              open={item.id === openId}
              label={item.subject}
              tick={{ shown: massSelect, ticked: selection.selected.has(item.id), onToggle: () => selection.toggle(item.id) }}
              onOpen={() => open(item.id)}
              onDelete={() => setDeleteTargets([item])}
              onRightClick={(x, y) => setRightClick({ id: item.id, x, y })}
            >
              <MainCell name={item.subject} lead={<Dot className={DOT.broadcast[item.status]} label={BROADCAST_STATUS_LABELS[item.status]} />} />
              <TableCell column="preview">
                <Chip muted={item.status === "draft"}>{BROADCAST_STATUS_LABELS[item.status]}</Chip>
              </TableCell>
              <TableCell column="mutedMeta" className="hidden @4xl:table-cell">
                <span className="block max-w-56 truncate">{broadcastProgress(item)}</span>
              </TableCell>
              <TableCell column="mutedMeta">
                {formatInboxTime(item.sent_at ?? item.scheduled_at ?? item.updated_at)}
              </TableCell>
            </CrmTableRow>
              ))}
            </React.Fragment>
          ))}
        </CrmTable>
      )}
      {rightClick && view === "templates" ? (
        (() => {
          const template = shownTemplates.find((entry) => entry.id === rightClick.id)
          if (!template) return null
          return (
            <CrmRowMenu
              key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
              at={rightClick}
              massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(massSelect ? undefined : rightClick.id) }}
              items={[
                { label: "New broadcast from it", icon: <MailIcon className="size-4" />, onSelect: () => startFrom(template) },
                {
                  label: template.isDefault ? "Stop being the default" : "Make default",
                  icon: <StarIcon className="size-4" />,
                  onSelect: () => makeDefault(template, !template.isDefault),
                },
                {
                  label: "Delete",
                  icon: <Trash2Icon className="size-4" />,
                  destructive: true,
                  onSelect: () => setTemplateDelete([template]),
                },
              ]}
              onClose={() => setRightClick(null)}
            />
          )
        })()
      ) : rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(massSelect ? undefined : rightClick.id) }}
          items={[
            { label: "Make a copy", icon: <CopyIcon className="size-4" />, onSelect: () => void copy(rightClick.id) },
            {
              label: "Delete",
              icon: <Trash2Icon className="size-4" />,
              destructive: true,
              onSelect: () => {
                const item = broadcasts.find((entry) => entry.id === rightClick.id)
                if (item) setDeleteTargets([item])
              },
            },
          ]}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </div>
  )

  const openTemplate = view === "templates" ? shownTemplates.find((template) => template.id === openId) ?? null : null

  const right = view === "templates" ? (
    openTemplate ? (
      <TemplateRecord
        key={openTemplate.id}
        template={openTemplate}
        blockDefaults={blockDefaults}
        myAddress={myAddress}
        onChanged={() => void refresh()}
        onUse={() => startFrom(openTemplate)}
        onDelete={() => setTemplateDelete([openTemplate])}
        onMakeDefault={(isDefault) => makeDefault(openTemplate, isDefault)}
      />
    ) : (
      <EmptyRecord title="Template" icon={<LayoutTemplateIcon aria-hidden />} line="Click a template to see it here." hideLabel="Hide the template" />
    )
  ) : openId ? (
    <BroadcastRecord
      key={openId}
      broadcastId={openId}
      myAddress={myAddress}
      segments={segments}
      blockDefaults={blockDefaults}
      templates={() => loadBroadcastTemplates().then((read) => read.templates)}
      onListChanged={() => void refresh()}
      onCopy={(broadcastId) => void copy(broadcastId)}
      onDelete={(item) => setDeleteTargets([item])}
    />
  ) : (
    <EmptyRecord
      title="Broadcast"
      icon={<MailIcon aria-hidden />}
      line={broadcasts.length ? "Click a broadcast to write it here." : "Nothing here yet."}
      hideLabel="Hide the broadcast"
    />
  )

  const rightLabel = view === "templates" ? "Template" : "Broadcast"
  return frame({
    ids,
    showMiddleFor: view,
    showRightFor: openId,
    middle,
    right: { label: rightLabel, showLabel: `Show the ${rightLabel.toLowerCase()}`, content: right },
    windows: (
      <>
        <ConfirmDialog
          open={deleteTargets !== null}
          onOpenChange={(isOpen) => {
            if (!isOpen) setDeleteTargets(null)
          }}
          title={
            closingDeleteTargets && closingDeleteTargets.length === 1
              ? `Delete ${quoteOneLine(closingDeleteTargets[0]!.subject)}?`
              : `Delete ${closingDeleteTargets?.length ?? 0} broadcasts?`
          }
          description="The broadcast and everything in it goes for good. Anything already sent stays sent: this cannot unsend it."
          confirmLabel="Delete"
          loading={deleting}
          onConfirm={() => {
            const targets = deleteTargets
            if (!targets) return
            void runDelete(async () => {
              await deleteBroadcasts(targets.map((item) => item.id))
              setDeleteTargets(null)
              selection.clear()
              // The list first, then letting go of the open one, for the same
              // reason as `copy`: the other way round the row stayed on screen.
              await refresh()
              if (openId && targets.some((item) => item.id === openId)) setListSearch({ open: undefined })
            })
          }}
        />
        <ConfirmDialog
          open={templateDelete !== null}
          onOpenChange={(isOpen) => {
            if (!isOpen) setTemplateDelete(null)
          }}
          title={
            closingTemplateDelete && closingTemplateDelete.length === 1
              ? `Delete ${quoteOneLine(closingTemplateDelete[0]!.name)}?`
              : `Delete ${closingTemplateDelete?.length ?? 0} templates?`
          }
          description={
            closingTemplateDelete?.some((template) => template.isDefault)
              ? "The template goes for good. Broadcasts already started from it keep their words. New broadcasts will start from the starter blocks until another template is the default."
              : "The template goes for good. Broadcasts already started from it keep their words."
          }
          confirmLabel="Delete"
          loading={deletingTemplates}
          onConfirm={() => {
            const targets = templateDelete
            if (!targets) return
            void runTemplateDelete(async () => {
              await deleteBroadcastTemplates(targets.map((template) => template.id))
              setTemplateDelete(null)
              selection.clear()
              await refresh()
              if (openId && targets.some((template) => template.id === openId)) setListSearch({ open: undefined })
            })
          }}
        />
      </>
    ),
  })
}

/**
 * The header's one primary button: the subject and the template, then the
 * broadcast opens on the right to write (`useBroadcastForm`). Tyler, 13 Dec
 * 2026: "The '+ new newsletter' should be renamed to + new broadcast".
 */
function NewBroadcastDropdown({
  open,
  onOpenChange,
  form,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: ReturnType<typeof useBroadcastForm>
}) {
  return (
    <NewRecordDropdown
      label="New broadcast"
      open={open}
      onOpenChange={onOpenChange}
      submitLabel="Create broadcast"
      busy={form.saving}
      onSubmit={() => void form.submit()}
      trigger={
        <Button type="button" className="ml-1 @max-3xl:size-8 @max-3xl:px-0" aria-label="New broadcast">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:hidden">New broadcast</span>
        </Button>
      }
    >
      {form.fields}
    </NewRecordDropdown>
  )
}

/**
 * The Templates view's primary button: a name, then the template opens on
 * the right on the starter blocks, to edit (Tyler, 13 Dec 2026, picked "New
 * template button"). Before, the only way to make one was a broadcast's ⋮.
 */
function NewTemplateDropdown({ onCreated }: { onCreated: (templateId: string) => Promise<void> }) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [invalid, setInvalid] = React.useState(false)
  const [run, creating] = useAsyncAction(getBroadcastErrorMessage)
  return (
    <NewRecordDropdown
      label="New template"
      open={open}
      onOpenChange={setOpen}
      submitLabel="Create template"
      busy={creating}
      onSubmit={() =>
        void run(async () => {
          if (!name.trim()) {
            setInvalid(true)
            showErrorToast("Give the template a name first.")
            return
          }
          const made = await createBroadcastTemplate(name.trim())
          setName("")
          setInvalid(false)
          setOpen(false)
          await onCreated(made.id)
        })
      }
      trigger={
        <Button type="button" className="ml-1 @max-3xl:size-8 @max-3xl:px-0" aria-label="New template">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:hidden">New template</span>
        </Button>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="new-template-name">Name</Label>
        <Input
          id="new-template-name"
          autoFocus
          maxLength={255}
          placeholder="Weekly update"
          value={name}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            setName(event.target.value)
            if (event.target.value.trim()) setInvalid(false)
          }}
        />
      </div>
    </NewRecordDropdown>
  )
}

/**
 * The All view's sections: Drafts, Scheduled, then Sent (which holds a send
 * still going or paused), each a folding heading with its count. Another view
 * is one state already, so it has no heading.
 */
function sectionsOf(items: BroadcastListItem[], view: CrmBroadcastView) {
  if (view !== "all") return [{ key: view, label: null as string | null, items }]
  const sections = [
    { key: "drafts", label: "Drafts", items: items.filter((item) => item.status === "draft") },
    { key: "scheduled", label: "Scheduled", items: items.filter((item) => item.status === "scheduled") },
    {
      key: "sent",
      label: "Sent",
      items: items.filter((item) => item.status === "sending" || item.status === "paused" || item.status === "sent"),
    },
  ]
  return sections.filter((section) => section.items.length > 0)
}
