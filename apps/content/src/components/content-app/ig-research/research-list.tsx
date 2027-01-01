import * as React from "react"
import { useNavigate } from "@tanstack/react-router"
import { CameraIcon, FolderOpenIcon, Loader2Icon, PlusIcon } from "lucide-react"

import { ProjectSelect } from "@/components/content-app/channel-tracker/tally-parts"
import { EmptyLine, EmptyLineButton, InView } from "@/components/content-app/empty-line"
import { ResearchRecord } from "@/components/content-app/ig-research/research-record"
import { useLocalList } from "@/components/content-app/local-list"
import { pinAction } from "@/components/content-app/pin-button"
import { PinnedMark } from "@/components/content-app/pinned-mark"
import { ProjectFilterMenu } from "@/components/content-app/project-filter-menu"
import { ProjectPictureTile } from "@/components/content-app/record-picture"
import { When } from "@/components/content-app/when"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { EmptyRecord } from "@/components/crm/record-frame"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import type { RecordAction } from "@/components/shared/record-footer"
import { NoneCell } from "@/components/shared/table-cells"
import { NO_MATCH_LINE, NoMatches } from "@/components/shared/three-panel/list-parts"
import { deleteAction, useRecordWork } from "@/components/shared/three-panel/record-actions"
import { RecordsList } from "@/components/shared/three-panel/records-list"
import { MiddleHeading } from "@/components/shared/three-panels"
import { NetworkIcon } from "@/components/social/network-icon"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { Textarea } from "@/components/ui/textarea"
import { createResearchFn, deleteResearchFn, getIgResearchErrorMessage, loadResearchList, pinResearchFn } from "@/lib/api/content-app/ig-research"
import type { ProjectRow } from "@/lib/api/social/projects"
import { askedName } from "@/lib/content-app/asked-name"
import { NO_PROJECT, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import type { IgReading, ResearchRow } from "@/lib/content-app/ig-research"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useLoad } from "@/lib/hooks/use-load"
import { sortRows } from "@/lib/hooks/use-table-sort"
import { useListSearchNavigate } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { showErrorToast } from "@/lib/toast/error-toast"
import { formatCount } from "@/lib/viral/creators"
import { splitKeywords } from "@/lib/viral/instagram"

type Column = "name" | "project" | "keywords" | "found" | "fresh" | "searched"
const COLUMNS: readonly Column[] = ["name", "project", "keywords", "found", "fresh", "searched"]
const sortStartsOn = (column: Column) => (column === "name" || column === "project" ? "asc" : "desc")

/** The list's read, kept between visits so coming back draws it at once. */
const LIST_READ = "content-ig-research-list"

type ListProps = { search: ToolSearch & { q?: string; open?: string; project?: string }; projects: ProjectRow[]; frame: CrmFrame }

/** What goes with these, for the question before Delete. */
export const researchDeleteWords = (many: boolean) =>
  many
    ? "Each one goes with its keywords and what they found. Ideas saved to a project's Vault from them stay there."
    : "It goes with its keywords and what they found. Ideas saved to a project's Vault from it stay there."

/**
 * IG Keyword Tracker's list of research projects
 * (`workspace/docs/ig-research.md`; Tyler, 30 Nov 2026: "add a new dashboard
 * that list projects. The flow would be: Create project > enter keywords").
 * One click shows a project on the right, a double click opens it. New project
 * asks for a name, the keywords and the Content project to link it to, and it
 * starts reading at once.
 */
export function ResearchList(props: ListProps) {
  const read = useLoad(loadResearchList, getIgResearchErrorMessage, { remember: LIST_READ })
  if (!read.data) {
    return props.frame({
      ids: [],
      middle: (
        <>
          <div className="flex min-h-14 shrink-0 items-center px-3">
            <MiddleHeading icon={CameraIcon} label={TOOL_LABELS[props.search.tool]} />
          </div>
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your projects" />}
        </>
      ),
      right: { label: "Project", showLabel: "Show the project", content: <EmptyRecord title="Project" icon={null} line="" loading hideLabel="Hide the project" /> },
    })
  }
  return (
    <Researches
      {...props}
      rows={read.data.projects}
      reading={read.data.reading}
      onRows={(next) => read.setData((was) => (was ? { ...was, projects: next(was.projects) } : was))}
      readAgain={async () => read.setData(await loadResearchList())}
    />
  )
}

function Researches({
  rows: all,
  reading,
  onRows,
  readAgain,
  search,
  projects,
  frame,
}: ListProps & {
  rows: ResearchRow[]
  reading: IgReading
  onRows: (change: (rows: ResearchRow[]) => ResearchRow[]) => void
  readAgain: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const [creating, setCreating] = React.useState(false)
  const q = search.q ?? ""
  const projectFilter = search.project
  const { sort, direction, toggleSort, usualSort, resetSort } = useRememberedTableSort<Column>("content-ig-research-list", COLUMNS, { sort: "searched", direction: "desc" }, sortStartsOn)

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const left = all
      .filter((row) => !projectFilter || (projectFilter === NO_PROJECT ? !row.contentProjectId : row.contentProjectId === projectFilter))
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
    const sorted = sortRows(left, { sort, direction }, {
      name: (row) => row.name.toLowerCase(),
      project: (row) => (row.contentProjectName ?? "").toLowerCase(),
      keywords: (row) => row.keywords,
      found: (row) => row.found,
      fresh: (row) => row.fresh,
      searched: (row) => (row.lastSearch ? Date.parse(row.lastSearch) : 0),
    })
    return pinnedFirst(sorted, (row) => row.pinned)
  }, [all, direction, projectFilter, q, sort])
  const openRow = all.find((row) => row.id === search.open) ?? null

  const work = useRecordWork({ describeError: getIgResearchErrorMessage, refresh: readAgain })
  const { list, shown, pager } = useLocalList({
    noun: { one: "project", many: "projects" },
    rows,
    nameOf: (row) => row.name,
    search,
    known: openRow !== null,
    filterKey: `${q}|${projectFilter ?? ""}`,
    sortKey: `${sort}|${direction}`,
    work,
    describeError: getIgResearchErrorMessage,
  })

  const goTo = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, research: id } })

  /** The row moves at once, and goes back if the save is refused. */
  function pin(row: ResearchRow) {
    const show = (pinned: boolean) => onRows((current) => current.map((each) => (each.id === row.id ? { ...each, pinned } : each)))
    show(!row.pinned)
    void work.run(async () => {
      try {
        await pinResearchFn(row.id, !row.pinned)
      } catch (error) {
        show(row.pinned)
        throw error
      }
    })
  }

  const deleteThese = (ids: string[], title: string) =>
    deleteAction({
      confirmLabel: ids.length === 1 ? "Delete project" : "Delete projects",
      title,
      description: list.withElsewhere(researchDeleteWords(ids.length !== 1)),
      describeError: getIgResearchErrorMessage,
      work: () =>
        list.deleteMany(async () => {
          const { deleted } = await deleteResearchFn(ids)
          return { done: deleted, kept: ids.filter((id) => !deleted.includes(id)) }
        }),
    })
  const actionsOf = (row: ResearchRow): RecordAction[] => [
    { tick: "open", label: "Open project", short: "Open", icon: FolderOpenIcon, primary: true, act: () => goTo(row.id) },
    pinAction(row.pinned, () => pin(row)),
    deleteThese([row.id], `Delete ${askedName(row.name, "this project")}?`),
  ]

  // The list's own dropdown: every project, the ones linked to none, or one Content project's.
  const counts = new Map<string, number>()
  for (const row of all) {
    const key = row.contentProjectId ?? NO_PROJECT
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const projectChoices = [
    { value: "", label: "All projects", count: all.length },
    { value: NO_PROJECT, label: "No project", count: counts.get(NO_PROJECT) ?? 0 },
    ...projects.filter((project) => counts.has(project.id)).map((project) => ({ value: project.id, label: project.name, count: counts.get(project.id) ?? 0 })),
  ]

  const middle = (
    <RecordsList<ResearchRow, Column>
      name="content-ig-research"
      list={list}
      rows={shown}
      heading={{ icon: CameraIcon, label: TOOL_LABELS[search.tool] }}
      search={{ value: q, label: "Search projects by name" }}
      view={<ProjectFilterMenu value={projectFilter ?? ""} choices={projectChoices} onPick={(next) => setListSearch({ project: next || undefined, page: undefined })} />}
      primary={<NewResearch open={creating} onOpenChange={setCreating} projects={projects} onMade={goTo} />}
      main={{
        key: "name",
        label: "Project",
        cell: (row) => ({
          name: row.name,
          lead: row.contentProjectId ? (
            <ProjectPictureTile projectId={row.contentProjectId} name={row.contentProjectName ?? row.name} size="sm" />
          ) : (
            <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-muted [&_svg]:size-4">
              <NetworkIcon network="instagram" />
            </span>
          ),
          line: row.sample ? "Sample" : undefined,
          children: row.pinned ? <PinnedMark /> : null,
        }),
      }}
      columns={[
        { key: "project", label: "Linked project", className: "hidden md:hidden @[51rem]:table-cell", cellClassName: "max-w-44 truncate", cell: (row) => row.contentProjectName ?? <NoneCell /> },
        // From a 1,024px middle: at 1440 it took the room "Sample: Desk workouts" needed (polish batch 11).
        { key: "keywords", label: "Keywords", className: "hidden md:hidden @5xl:table-cell", cellClassName: "tabular-nums", cell: (row) => row.keywords.toLocaleString("en-US") },
        { key: "found", label: "Found", className: "hidden md:hidden @lg:table-cell", cellClassName: "tabular-nums", cell: (row) => formatCount(row.found) },
        { key: "fresh", label: "New", className: "hidden md:hidden @2xl:table-cell", cellClassName: "tabular-nums", cell: (row) => (row.fresh ? formatCount(row.fresh) : <NoneCell />) },
        {
          key: "searched",
          label: "Last search",
          className: "hidden md:hidden @lg:table-cell",
          cell: (row) => (row.searching ? "Reading now" : <When at={row.lastSearch} />),
        },
      ]}
      sort={sort}
      direction={direction}
      onSort={toggleSort}
      usualSort={usualSort}
      onSortReset={resetSort}
      actions={actionsOf}
      rowIcons={["pin"]}
      bulk={{ actions: [deleteThese(list.ticked, `Delete ${list.these}?`)] }}
      onEnter={goTo}
      empty={
        all.length ? (
          <NoMatches words={q} noun="projects" onClear={() => setListSearch({ q: undefined, project: undefined, page: undefined })} />
        ) : (
          <InView>
            <EmptyLine
              line="No projects yet. Name one and type its keywords, hashtags or @creators."
              action={<EmptyLineButton label="New project" onClick={() => setCreating(true)} />}
            />
          </InView>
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
      label: "Project",
      showLabel: "Show the project",
      content: openRow ? (
        <ResearchRecord key={openRow.id} row={openRow} reading={reading} projects={projects} actions={actionsOf(openRow)} onSaved={readAgain} />
      ) : (
        <EmptyRecord
          title="Project"
          icon={<CameraIcon aria-hidden />}
          line={all.length ? NO_MATCH_LINE : "Make one with New project to see it here."}
          loading={rows.length > 0}
          hideLabel="Hide the project"
        />
      ),
    },
  })
}

/** No project, as kept in storage. */
const NO_PICK = "none"

/**
 * New project (Tyler, 30 Nov 2026: "One window, searches on Create"): the
 * name, the keywords typed several at once, one a line or split by commas,
 * and the Content project to file it under, opening on the one picked last.
 * Create makes it, opens it and starts reading.
 */
function NewResearch({
  open,
  onOpenChange: setOpen,
  projects,
  onMade,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  projects: ProjectRow[]
  onMade: (id: string) => void
}) {
  // A half-typed name and keywords wait until the research is made (coming-back.md).
  const owner = useKeptOwner()
  const [name, setName] = useKept(keptKey("new-ig-research-name", owner), "", isString)
  const [keywords, setKeywords] = useKept(keptKey("new-ig-research-keywords", owner), "", isString)
  const projectIds = React.useMemo(() => [NO_PICK, ...projects.map((project) => project.id)], [projects])
  const [lastProject, setLastProject] = useRememberedChoice<string>("content-ig-research-new-project", NO_PICK, projectIds)
  const projectId = lastProject === NO_PICK ? null : lastProject
  const [invalid, setInvalid] = React.useState<"name" | "keywords" | null>(null)
  const [run, busy] = useAsyncAction(getIgResearchErrorMessage)

  async function submit() {
    if (!name.trim()) {
      setInvalid("name")
      showErrorToast("Give the research project a name.")
      return
    }
    const { refused } = splitKeywords(keywords)
    if (refused.length) {
      setInvalid("keywords")
      showErrorToast(refused[0])
      return
    }
    setInvalid(null)
    await run(async () => {
      const made = await createResearchFn({ name, keywords, contentProjectId: projectId })
      setOpen(false)
      setName("")
      setKeywords("")
      onMade(made.id)
      // Made, but nothing read: no reading account, or none can read today. The project says so too.
      if (made.searchError) showErrorToast(made.searchError)
    })
  }

  return (
    <NewRecordDropdown
      label="New project"
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next)
      }}
      submitLabel="Create project"
      busy={busy}
      onSubmit={() => void submit()}
      trigger={
        <DashboardToolbarButton type="button" aria-label="New project">
          <PlusIcon className="size-4" />
          <span className="@max-3xl:sr-only">New project</span>
        </DashboardToolbarButton>
      }
    >
      <div className="grid gap-2">
        <Label htmlFor="ig-research-name">Name</Label>
        <Input
          id="ig-research-name"
          autoFocus
          value={name}
          maxLength={200}
          // Read as an example, never as a name already typed: "Desk workouts" in grey looked filled in, and Create
          // then asked for a name (polish batch 12).
          placeholder="For example, Desk workouts"
          className="placeholder:text-muted-foreground/60"
          aria-invalid={invalid === "name" || undefined}
          disabled={busy}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ig-research-keywords">Keywords</Label>
        <Textarea
          id="ig-research-keywords"
          value={keywords}
          rows={1}
          maxLength={4_000}
          placeholder="For example: desk stretches, #officeworkout, @deskfit.daily"
          className="placeholder:text-muted-foreground/60"
          aria-invalid={invalid === "keywords" || undefined}
          disabled={busy}
          onChange={(event) => setKeywords(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">One a line or split by commas. A word searches Instagram, #tag reads a hashtag, @handle watches a creator.</p>
      </div>
      <ProjectSelect id="ig-research-project" value={projectId} projects={projects} onChange={(next) => setLastProject(next ?? NO_PICK)} disabled={busy} />
      {busy ? (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden />
          Making the project and asking a reading account to read its keywords.
        </p>
      ) : null}
    </NewRecordDropdown>
  )
}
