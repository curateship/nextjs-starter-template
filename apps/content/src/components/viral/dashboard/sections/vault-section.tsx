import * as React from "react"
import { CircleDotIcon, TagIcon, VaultIcon } from "lucide-react"

import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { When } from "@/components/content-app/when"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SavedViewsControls, SaveViewDialog, type EditFields, type SavedViewsScreen } from "@/components/shared/saved-views"
import { StatusLabel } from "@/components/shared/status-label"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { BulkPickRows } from "@/components/shared/three-panel/records-list"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { CoverImage } from "@/components/viral/cover-image"
import type { ViralLoaded } from "@/components/viral/dashboard/load-section"
import type { SectionProps } from "@/components/viral/dashboard/section-parts"
import { NewIdeaDropdown } from "@/components/viral/new-idea"
import { VaultBoard } from "@/components/viral/vault-board"
import { VaultFilterRows, vaultSearchPatch } from "@/components/viral/vault-filter-rows"
import { VaultIdeaIcon } from "@/components/viral/vault-idea-icon"
import { VAULT_TONES, VaultItemPanel } from "@/components/viral/vault-item-panel"
import { AddTagPage } from "@/components/viral/vault-tags"
import type { SavedView } from "@/lib/api/saved-views"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { changeVaultItemsFn, type VaultBulkChange, type VaultItem } from "@/lib/api/viral/viral-vault"
import type { BulkChange } from "@/lib/bulk-change"
import { askedName } from "@/lib/content-app/asked-name"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { SAVED_VIEW_ERRORS, savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { VAULT_STATUSES, vaultDeleteWords, vaultSourceLabel, vaultStatusLabels, type VaultStatus } from "@/lib/viral/vault"
import { describeVaultView, VAULT_SAVED_VIEW_KIND, vaultViewFilters } from "@/lib/viral/vault-saved-views"
import { filterVaultItems } from "@/lib/viral/vault-view"

type Data = Extract<ViralLoaded, { section: "vault" }>
const VAULT_COLUMNS = ["idea", "status", "views", "saved"] as const
type VaultColumn = (typeof VAULT_COLUMNS)[number]
/** Words sort A to Z first; views and the day saved, biggest and newest first. */
const startsOn = (column: VaultColumn) => (column === "idea" || column === "status" ? "asc" : "desc")

/**
 * The Vault row (task features/03), which was the Vault page: every
 * project's saved ideas, or one project's, picked in the Projects block on
 * a saved view that holds one. Filter has the status,
 * the tag and Show as, List or Board. Dropping a card on Sent in the Board
 * stays refused: Sent turns on by itself after Make a draft.
 */
export function VaultSection({ data, search, frame, onChanged, tabs }: SectionProps<Data>) {
  const setSearch = useListSearchNavigate()
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  const [newIdea, setNewIdea] = React.useState(false)
  const { projects, tags, views } = data

  // A notes, status or tag change on the right shows in the list at once; the
  // next read of the row replaces these.
  const [edited, setEdited] = React.useState<Record<string, VaultItem>>({})
  const [loadedFrom, setLoadedFrom] = React.useState(data.items)
  if (loadedFrom !== data.items) {
    setLoadedFrom(data.items)
    setEdited({})
  }
  const items = React.useMemo(() => data.items.map((item) => edited[item.id] ?? item), [edited, data.items])

  const project = search.project ? (projects.find((one) => one.id === search.project) ?? null) : null
  const projectId = project?.id
  const currentView = React.useMemo(
    () =>
      vaultViewFilters({
        ...(search.q ? { q: search.q } : {}),
        ...(search.status ? { status: search.status } : {}),
        ...(search.tag ? { tag: search.tag } : {}),
        ...(projectId ? { project: projectId } : {}),
        ...(search.show === "board" ? { show: "board" } : {}),
      }),
    [projectId, search.q, search.status, search.tag, search.show]
  )
  const shown = React.useMemo(() => filterVaultItems(items, currentView), [currentView, items])
  const openItem = search.open ? (items.find((item) => item.id === search.open) ?? null) : null

  // Every heading sorts, newest saved first to begin with (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<VaultColumn>("content-vault-list", VAULT_COLUMNS, { sort: "saved", direction: "desc" }, startsOn)
  const rows = sortRows(shown, { sort, direction }, {
    idea: (item) => item.title.toLowerCase(),
    status: (item) => vaultStatusLabels[item.status],
    views: (item) => item.stats.views ?? -1,
    saved: (item) => item.createdAt,
  })
  const work = useRecordWork({ describeError: getViralErrorMessage, refresh: onChanged })
  const { list, shown: onPage, pager } = useLocalList({
    noun: { one: "idea", many: "ideas" },
    rows,
    nameOf: (item) => item.title,
    search,
    known: openItem !== null,
    filterKey: JSON.stringify(currentView),
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getViralErrorMessage,
  })

  /** What the server did, as the list tells it. */
  const change = async (ids: string[], next: VaultBulkChange): Promise<BulkChange> => {
    const { completed, same, skipped } = await changeVaultItemsFn(ids, next)
    return { done: completed, same, kept: skipped }
  }
  const setOnTicked = (next: VaultBulkChange) => list.change(() => change(list.ticked, next))
  const deleteThese = (ids: string[], title: string, description: string) =>
    deleteAction({
      label: "Delete",
      confirmLabel: ids.length === 1 ? "Delete idea" : "Delete ideas",
      title,
      description: list.withElsewhere(description),
      describeError: getViralErrorMessage,
      work: () => list.changeMany(ids, () => change(ids, { kind: "delete" }), { leave: true, could: "could not be deleted" }),
    })
  const actionsOf = (item: VaultItem) => [deleteThese([item.id], `Delete ${askedName(item.title, "this idea")} from the vault?`, vaultDeleteWords(item))]

  /** A card dropped on another column. Sent is refused: it turns on only after Send to Video. */
  async function moveCard(item: VaultItem, status: VaultStatus) {
    if (status === "sent") {
      showErrorToast("Sent turns on by itself after Make a draft, so an idea can't be dragged there.")
      return
    }
    setEdited((was) => ({ ...was, [item.id]: { ...item, status } }))
    try {
      const result = await changeVaultItemsFn([item.id], { kind: "status", status })
      if (result.skipped.length) throw new Error(`VIRAL_SAYS: That idea is ${result.skipped[0].reason}.`)
      await onChanged()
    } catch (error) {
      setEdited((was) => ({ ...was, [item.id]: item }))
      showErrorToast(getViralErrorMessage(error))
    }
  }

  // ------------------------------------------------------- Saved views --

  const viewsHere: SavedViewsScreen = {
    screen: savedViewScreen(VAULT_SAVED_VIEW_KIND, ""),
    describe: (filters) => {
      const kept = vaultViewFilters(filters)
      const name = kept.project ? projects.find((one) => one.id === kept.project)?.name : null
      return [name, describeVaultView(kept)].filter(Boolean).join(" · ")
    },
    kept: (filters) => vaultViewFilters(filters) as SavedViewValues,
    describeError: (error) => {
      const message = error instanceof Error ? error.message : ""
      return (Object.values(SAVED_VIEW_ERRORS) as string[]).includes(message) ? message : getViralErrorMessage(error)
    },
  }

  /** A view's project or tag that has since gone is said, and the view opens without it. */
  function openView(saved: SavedView) {
    const filters = vaultViewFilters(saved.filters)
    if (filters.project && !projects.some((one) => one.id === filters.project)) {
      showErrorToast(`The project in "${saved.name}" is gone, so it opened on every project.`)
      delete filters.project
    }
    if (filters.tag && !tags.some((tag) => tag.toLowerCase() === filters.tag?.toLowerCase())) {
      showErrorToast(`No idea carries the tag "${filters.tag}" any more, so "${saved.name}" opened without it.`)
      delete filters.tag
    }
    setSearch({ q: filters.q, status: filters.status, tag: filters.tag, project: filters.project, show: filters.show, open: undefined, page: undefined })
  }

  function saveAsView() {
    setFilterOpen(false)
    if (Object.keys(currentView).length === 0) {
      showErrorToast("Search, pick a project or set a filter first, then save it as a view.")
      return
    }
    setSavingView(true)
  }

  const editViewFields: EditFields = ({ filters, change }) => (
    <>
      <div className="grid gap-2">
        <Label htmlFor="edit-vault-view-search">Search</Label>
        <Input
          id="edit-vault-view-search"
          value={typeof filters.q === "string" ? filters.q : ""}
          maxLength={200}
          placeholder="Words in the title, channel or notes"
          onChange={(event) => change({ q: event.target.value || undefined })}
        />
      </div>
      <VaultFilterRows idPrefix="edit-vault-view" values={vaultViewFilters(filters)} tags={tags} onChange={(patch) => change(vaultSearchPatch(patch))} />
    </>
  )

  // Show as (List or Board) sits in Filter but narrows nothing, so it is not counted and Clear leaves it.
  const filterCount = [search.status, search.tag].filter(Boolean).length
  const clearFilters = () => setSearch({ q: undefined, status: undefined, tag: undefined, project: undefined, page: undefined })

  const middle = (
    <PageList<VaultItem, VaultColumn>
      name="content-vault"
      list={list}
      rows={onPage}
      tabs={tabs}
      search={{ value: search.q ?? "", label: "Search ideas by title, channel or notes" }}
      filter={
        <FilterPopover
          contentClassName="w-60"
          count={filterCount}
          open={filterOpen}
          onOpenChange={setFilterOpen}
          onClear={() => setSearch({ status: undefined, tag: undefined, page: undefined })}
          save={
            <Button type="button" onClick={saveAsView}>
              Save as view
            </Button>
          }
        >
          <VaultFilterRows idPrefix="vault-filter" values={currentView} tags={tags} onChange={(patch) => setSearch({ ...vaultSearchPatch(patch), page: undefined })} />
        </FilterPopover>
      }
      view={
        <SavedViewsControls
          here={viewsHere}
          views={views}
          filters={currentView as SavedViewValues}
          onOpen={openView}
          onClose={() => setSearch({ q: undefined, status: undefined, tag: undefined, project: undefined, show: undefined, page: undefined })}
          editFields={editViewFields}
          saveButton={false}
          buttonVariant="ghost"
        />
      }
      primary={
        <NewIdeaDropdown
          open={newIdea}
          onOpenChange={setNewIdea}
          projectId={project?.id}
          onCreated={async (item) => {
            await onChanged()
            // A project a saved view holds that isn't the new idea's would hide it.
            setSearch({ open: item.id, ...(project && project.id !== item.projectId ? { project: item.projectId } : {}) })
          }}
        />
      }
      main={{
        key: "idea",
        label: "Idea",
        cell: (item) => ({
          name: item.title,
          lead: (
            <span className="size-7 shrink-0 overflow-hidden rounded-md bg-muted">
              <CoverImage src={item.thumbnailUrl} className="size-full object-cover" fallback={<VaultIdeaIcon item={item} />} />
            </span>
          ),
          line: [project ? null : item.projectName, item.channelName || vaultSourceLabel(item), ...item.tags.slice(0, 3)].filter(Boolean).join(" · "),
        }),
      }}
      columns={[
        {
          key: "status",
          label: "Status",
          className: "hidden md:hidden @lg:table-cell",
          cell: (item) => <StatusLabel tone={VAULT_TONES[item.status]}>{vaultStatusLabels[item.status]}</StatusLabel>,
        },
        {
          key: "views",
          label: "Views",
          className: "hidden md:hidden @xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (item) => (item.stats.views === null ? <NoneCell /> : formatCount(item.stats.views)),
        },
        { key: "saved", label: "Saved", className: "hidden md:hidden @2xl:table-cell", cell: (item) => <When at={item.createdAt} /> },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      bulk={{
        picks: [
          {
            key: "status",
            label: "Set status",
            icon: CircleDotIcon,
            content: (menu) => (
              <BulkPickRows
                menu={menu}
                rows={VAULT_STATUSES.map((status) => ({ key: status, label: vaultStatusLabels[status], value: status }))}
                onPick={(status) => setOnTicked({ kind: "status", status })}
              />
            ),
          },
          {
            key: "tag",
            label: "Add a tag",
            icon: TagIcon,
            content: (menu) => <AddTagPage menu={menu} tags={tags} onAdd={(name) => setOnTicked({ kind: "tag", name })} />,
          },
        ],
        actions: [
          deleteThese(
            list.ticked,
            `Delete ${list.these} from the vault?`,
            "Each one leaves the vault with its notes, its tags and any kept copy of its video. The originals stay where they were posted."
          ),
        ],
      }}
      instead={
        currentView.show === "board" && shown.length ? (
          <ScrollArea className="min-h-0 flex-1">
            <VaultBoard
              items={shown}
              selectedId={openItem?.id ?? null}
              showProject={!project}
              onPick={(item) => list.open(item.id)}
              onMove={(item, status) => void moveCard(item, status)}
            />
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        ) : undefined
      }
      empty={
        !items.length ? (
          <InView>
            <EmptyLine
              line="No ideas yet. Save a video or a post from Research, or type your own."
              action={<EmptyLineButton label="New idea" onClick={() => setNewIdea(true)} />}
            />
          </InView>
        ) : (
          <NoMatches words={search.q ?? ""} noun="ideas" onClear={clearFilters} />
        )
      }
      pager={pager}
    />
  )

  return frame({
    ids: list.ids,
    showMiddleFor: list.listKey,
    showRightFor: list.showRightFor,
    middle,
    right: {
      label: "Idea",
      showLabel: "Show the idea",
      content: openItem ? (
        <VaultItemPanel
          key={openItem.id}
          item={openItem}
          tags={tags}
          actions={actionsOf(openItem)}
          onChanged={(item) => setEdited((was) => ({ ...was, [item.id]: item }))}
        />
      ) : (
        <EmptyRecord
          title="Idea"
          icon={<VaultIcon aria-hidden />}
          line={items.length ? NO_MATCH_LINE : "Make one with New idea to see it here."}
          loading={rows.length > 0}
          hideLabel="Hide the idea"
        />
      ),
    },
    windows: <SaveViewDialog open={savingView} here={viewsHere} filters={currentView as SavedViewValues} onClose={() => setSavingView(false)} />,
  })
}
