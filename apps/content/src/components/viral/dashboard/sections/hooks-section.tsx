import * as React from "react"
import { FilmIcon, QuoteIcon } from "lucide-react"

import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { useLocalList } from "@/components/content-app/local-list"
import { PageList } from "@/components/content-app/page-list"
import { Chip } from "@/components/crm/crm-table"
import { EmptyRecord } from "@/components/crm/record-frame"
import { FilterPopover } from "@/components/shared/filter-popover"
import { SavedViewsControls, SaveViewDialog, type EditFields, type SavedViewsScreen } from "@/components/shared/saved-views"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { CoverImage } from "@/components/viral/cover-image"
import type { ViralLoaded } from "@/components/viral/dashboard/load-section"
import type { SectionProps } from "@/components/viral/dashboard/section-parts"
import { LibraryHookPanel } from "@/components/viral/library-hook-panel"
import { NewHookDropdown } from "@/components/viral/new-hook"
import type { SavedView } from "@/lib/api/saved-views"
import { getViralErrorMessage } from "@/lib/api/viral/viral"
import { deleteOwnHookFn, type LibraryHook } from "@/lib/api/viral/viral-library"
import { askedName } from "@/lib/content-app/asked-name"
import { deleteOneByOne } from "@/lib/content-app/delete-each"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { plural } from "@/lib/format/plural"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { SAVED_VIEW_ERRORS, savedViewScreen, type SavedViewValues } from "@/lib/saved-views"
import { showErrorToast } from "@/lib/toast/error-toast"
import { creatorPlatformLabels, formatCount } from "@/lib/viral/creators"
import { hookTypeChoices, hookTypeLabel, winnersByType, type HookTypeChoice } from "@/lib/viral/hook-types"
import { describeLibraryView, filterLibraryHooks, LIBRARY_SAVED_VIEW_KIND, libraryFilters } from "@/lib/viral/library"

type Data = Extract<ViralLoaded, { section: "hooks" }>
type HookColumn = "hook" | "type" | "views"
const HOOK_COLUMNS: readonly HookColumn[] = ["hook", "type", "views"]
/** Words sort A to Z first; views, most first. */
const hookStartsOn = (column: HookColumn) => (column === "views" ? ("desc" as const) : ("asc" as const))

const ANY = "any"

/**
 * The Hooks row (task features/03), which was Library → Hooks
 * (`workspace/docs/library.md`): the opening line of every analysed video,
 * across every project or the one a saved view holds, and your own hooks.
 * Filter has the tag and the type, each type with its winners. Select ticks
 * your own hooks only, since a video's hook belongs to its analysis.
 */
export function HooksSection({ data, search, frame, onChanged, tabs }: SectionProps<Data>) {
  const setSearch = useListSearchNavigate()
  const [filterOpen, setFilterOpen] = React.useState(false)
  const [savingView, setSavingView] = React.useState(false)
  const [newHook, setNewHook] = React.useState(false)
  const { projects, views } = data
  const { tags, hookTypes, hookIdeasPrice } = data.library

  // A hook added or edited shows in the list at once;
  // the next read of the row replaces these.
  const [edits, setEdits] = React.useState<Record<string, LibraryHook>>({})
  const [added, setAdded] = React.useState<LibraryHook[]>([])
  const [loadedFrom, setLoadedFrom] = React.useState(data.library.hooks)
  if (loadedFrom !== data.library.hooks) {
    setLoadedFrom(data.library.hooks)
    setEdits({})
    setAdded([])
  }
  const hooks = React.useMemo(
    () => [...added, ...data.library.hooks].map((hook) => edits[hook.id] ?? hook),
    [added, edits, data.library.hooks]
  )
  const typeChoices = React.useMemo(() => hookTypeChoices(hookTypes), [hookTypes])
  const winners = React.useMemo(() => winnersByType(hooks), [hooks])
  const typeName = (id: string) => hookTypeLabel(id, typeChoices)

  const project = search.project ? (projects.find((one) => one.id === search.project) ?? null) : null
  const projectId = project?.id
  const currentView = React.useMemo(
    () =>
      libraryFilters({
        ...(search.q ? { q: search.q } : {}),
        ...(search.tag ? { tag: search.tag } : {}),
        ...(search.type ? { type: search.type } : {}),
        ...(projectId ? { project: projectId } : {}),
      }),
    [projectId, search.q, search.tag, search.type]
  )
  // Every heading sorts, kept in this browser (Tyler, 1 Dec 2026: "Every table header should be sortable").
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<HookColumn>("content-hooks-list", HOOK_COLUMNS, { sort: "hook", direction: "asc" }, hookStartsOn)
  const shown = React.useMemo(
    () =>
      sortRows(filterLibraryHooks(hooks, currentView), { sort, direction }, {
        hook: (hook) => hook.text.toLowerCase(),
        type: (hook) => hookTypeLabel(hook.typeId, typeChoices) ?? "~",
        views: (hook) => (hook.kind === "video" ? (hook.views ?? -1) : -1),
      }),
    [currentView, direction, hooks, sort, typeChoices]
  )
  const openHook = search.open ? (hooks.find((hook) => hook.id === search.open) ?? null) : null

  const work = useRecordWork({ describeError: getViralErrorMessage, refresh: onChanged })
  const { list, shown: onPage, pager } = useLocalList({
    noun: { one: "hook", many: "hooks" },
    rows: shown,
    nameOf: (hook) => hook.text,
    tickable: (hook) => hook.kind === "own",
    search,
    known: openHook !== null,
    filterKey: JSON.stringify(currentView),
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getViralErrorMessage,
  })
  const deleteThese = (ids: string[], title: string, description: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete hook" : "Delete hooks",
      title,
      description: list.withElsewhere(description),
      describeError: getViralErrorMessage,
      work: () => list.changeMany(ids, () => deleteOneByOne(ids, deleteOwnHookFn, getViralErrorMessage), { leave: true, could: "could not be deleted" }),
    })
  const actionsOf = (hook: LibraryHook) =>
    hook.kind === "own" ? [deleteThese([hook.id], `Delete ${askedName(hook.text, "this hook")}?`, "It goes with its tags and every hook written from it.")] : []

  // ------------------------------------------------------- Saved views --

  const viewsHere: SavedViewsScreen = {
    screen: savedViewScreen(LIBRARY_SAVED_VIEW_KIND, ""),
    describe: (filters) => {
      const kept = libraryFilters(filters)
      const name = kept.project ? projects.find((one) => one.id === kept.project)?.name : null
      return [name, describeLibraryView(kept, typeName)].filter(Boolean).join(" · ")
    },
    kept: (filters) => libraryFilters(filters) as SavedViewValues,
    describeError: (error) => {
      const message = error instanceof Error ? error.message : ""
      return (Object.values(SAVED_VIEW_ERRORS) as string[]).includes(message) ? message : getViralErrorMessage(error)
    },
  }

  function openView(saved: SavedView) {
    const filters = libraryFilters(saved.filters)
    if (filters.project && !projects.some((one) => one.id === filters.project)) {
      showErrorToast(`The project in "${saved.name}" is gone, so it opened on every project.`)
      delete filters.project
    }
    if (filters.tag && !tags.some((tag) => tag.toLowerCase() === filters.tag?.toLowerCase())) {
      showErrorToast(`No hook carries the tag "${filters.tag}" any more, so "${saved.name}" opened without it.`)
      delete filters.tag
    }
    if (filters.type && !typeName(filters.type)) {
      showErrorToast(`The hook type in "${saved.name}" was deleted, so it opened without it.`)
      delete filters.type
    }
    setSearch({ q: filters.q, tag: filters.tag, type: filters.type, project: filters.project, open: undefined, page: undefined })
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
        <Label htmlFor="edit-library-view-search">Search</Label>
        <Input
          id="edit-library-view-search"
          value={typeof filters.q === "string" ? filters.q : ""}
          maxLength={200}
          placeholder="Words in the hook, title or channel"
          onChange={(event) => change({ q: event.target.value || undefined })}
        />
      </div>
      <TagFilterRow id="edit-library-view-tag" value={libraryFilters(filters).tag} tags={tags} onChange={(tag) => change({ tag })} />
      <TypeFilterRow
        id="edit-library-view-type"
        value={libraryFilters(filters).type}
        choices={typeChoices}
        winners={winners}
        onChange={(type) => change({ type })}
      />
    </>
  )

  const filterCount = (search.tag ? 1 : 0) + (search.type ? 1 : 0)
  const ownProjects = projects.filter((one) => !one.sample)
  const writeFor = project && !project.sample ? project : (ownProjects[0] ?? null)

  const clear = { tag: undefined, type: undefined, page: undefined }

  const middle = (
    <PageList<LibraryHook, HookColumn>
      name="content-hooks"
      list={list}
      rows={onPage}
      tabs={tabs}
      search={{ value: search.q ?? "", label: "Search hooks" }}
      filter={
        <FilterPopover
          contentClassName="w-60"
          count={filterCount}
          open={filterOpen}
          onOpenChange={setFilterOpen}
          onClear={() => setSearch(clear)}
          save={
            <Button type="button" onClick={saveAsView}>
              Save as view
            </Button>
          }
        >
          <TagFilterRow id="library-filter-tag" value={search.tag} tags={tags} onChange={(tag) => setSearch({ tag, page: undefined })} />
          <TypeFilterRow
            id="library-filter-type"
            value={search.type}
            choices={typeChoices}
            winners={winners}
            onChange={(type) => setSearch({ type, page: undefined })}
          />
        </FilterPopover>
      }
      view={
        <SavedViewsControls
          here={viewsHere}
          views={views}
          filters={currentView as SavedViewValues}
          onOpen={openView}
          onClose={() => setSearch({ ...clear, q: undefined, project: undefined })}
          editFields={editViewFields}
          saveButton={false}
          buttonVariant="ghost"
        />
      }
      primary={
        <NewHookDropdown
          open={newHook}
          onOpenChange={setNewHook}
          choices={typeChoices}
          tags={tags}
          onCreated={(hook) => {
            setAdded((was) => [hook, ...was])
            // A new hook is nobody's project's, so it shows with nothing filtering it out.
            setSearch({ ...clear, project: undefined, q: undefined, open: hook.id })
          }}
        />
      }
      main={{
        key: "hook",
        label: "Hook",
        cell: (hook) => ({
          name: `"${hook.text}"`,
          lead: (
            <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
              {hook.kind === "video" ? (
                <CoverImage src={hook.thumbnailUrl} className="size-full object-cover" fallback={<FilmIcon className="size-3.5 text-muted-foreground" />} />
              ) : (
                <QuoteIcon className="size-3.5 text-muted-foreground" aria-hidden />
              )}
            </span>
          ),
          line: (hook.kind === "video"
            ? [hook.projects[0]?.name, hook.channelName || creatorPlatformLabels[hook.platform], ...hook.tags.slice(0, 2)]
            : ["Your hook", ...hook.tags.slice(0, 2)]
          )
            .filter(Boolean)
            .join(" · "),
        }),
      }}
      columns={[
        {
          key: "type",
          label: "Type",
          className: "hidden md:hidden @lg:table-cell",
          cell: (hook) => {
            const type = typeName(hook.typeId ?? "")
            return type ? <Chip>{type}</Chip> : <NoneCell />
          },
        },
        {
          key: "views",
          label: "Views",
          className: "hidden md:hidden @xl:table-cell",
          cellClassName: "tabular-nums",
          cell: (hook) => (hook.kind === "video" && hook.views !== null ? formatCount(hook.views) : <NoneCell />),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`, "Each one goes with its tags and every hook written from it.")] }}
      empty={
        !hooks.length ? (
          <InView>
            <EmptyLine
              line="No hooks yet. Analyse a project's videos and their hooks gather here, or add one you heard."
              action={<EmptyLineButton label="New hook" onClick={() => setNewHook(true)} />}
            />
          </InView>
        ) : (
          <NoMatches words={search.q ?? ""} noun="hooks" onClear={() => setSearch({ ...clear, q: undefined, project: undefined })} />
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
      label: "Hook",
      showLabel: "Show the hook",
      content: openHook ? (
        <LibraryHookPanel
          key={openHook.id}
          hook={openHook}
          tags={tags}
          choices={typeChoices}
          projects={ownProjects}
          writeForId={writeFor?.id ?? null}
          ideasPrice={hookIdeasPrice}
          actions={actionsOf(openHook)}
          onChanged={(hook) => setEdits((was) => ({ ...was, [hook.id]: hook }))}
        />
      ) : (
        <EmptyRecord
          title="Hook"
          icon={<QuoteIcon aria-hidden />}
          line={hooks.length ? NO_MATCH_LINE : "Make one with New hook to see it here."}
          loading={shown.length > 0}
          hideLabel="Hide the hook"
        />
      ),
    },
    windows: <SaveViewDialog open={savingView} here={viewsHere} filters={currentView as SavedViewValues} onClose={() => setSavingView(false)} />,
  })
}

function TagFilterRow({
  id,
  value,
  tags,
  onChange,
}: {
  id: string
  value: string | undefined
  tags: string[]
  onChange: (tag: string | undefined) => void
}) {
  // A tag kept in a view but no longer on any hook still shows, so it can be cleared.
  const choices = value && !tags.includes(value) ? [value, ...tags] : tags
  return (
    <FilterRow id={id} label="Tag">
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>All tags</SelectItem>
          {choices.map((tag) => (
            <SelectItem key={tag} value={tag}>
              {tag}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

/**
 * Type in Filter (task part 7): the fixed types, then the person's own, each
 * with how many winners it has, so the types that win stand out.
 */
function TypeFilterRow({
  id,
  value,
  choices,
  winners,
  onChange,
}: {
  id: string
  value: string | undefined
  choices: HookTypeChoice[]
  winners: Map<string, number>
  onChange: (type: string | undefined) => void
}) {
  // A type kept in a view but since deleted still shows, so it can be cleared.
  const all = value && !choices.some((one) => one.id === value) ? [{ id: value, label: "A deleted type", own: true }, ...choices] : choices
  return (
    <FilterRow id={id} label="Type">
      <Select value={value ?? ANY} onValueChange={(next) => onChange(next === ANY ? undefined : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>All types</SelectItem>
          {all.map((choice) => {
            const count = winners.get(choice.id) ?? 0
            return (
              <SelectItem key={choice.id} value={choice.id}>
                {choice.label}
                <span className="text-muted-foreground tabular-nums">
                  {count} {plural(count, "winner")}
                </span>
              </SelectItem>
            )
          })}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}
