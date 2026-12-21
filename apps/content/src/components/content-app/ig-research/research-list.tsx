import * as React from "react"
import { isString, keptKey, useKept, useKeptOwner } from "@/lib/content-app/kept-in-browser"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  CameraIcon,
  FolderOpenIcon,
  Loader2Icon,
  PlusIcon,
  Trash2Icon,
  SearchIcon,
  UsersIcon,
} from "lucide-react"

import { pinRowButton } from "@/components/content-app/pin-button"
import { pinMenuItem, PinnedMark } from "@/components/content-app/pinned-mark"
import { pinnedFirst } from "@/lib/content-app/pinned-first"
import type { CrmFrame } from "@/components/crm/crm-frame"
import { CrmRowMenu, type RowMenuItem } from "@/components/crm/crm-row"
import { CrmTable, CrmTableRow, MainCell } from "@/components/crm/crm-table"
import { EmptyRecord, FooterState, RecordFrame } from "@/components/crm/record-frame"
import { EnterOnDoubleClick, rowMark } from "@/components/content-app/enter-on-double-click"
import { HeaderChoice, ListHeader } from "@/components/content-app/list-header"
import { ProjectFilterMenu } from "@/components/content-app/project-filter-menu"
import { ProjectSelect } from "@/components/content-app/channel-tracker/tally-parts"
import { TIGHT_COLUMN } from "@/components/content-app/tight-column"
import { DetailNote, DetailRow, DetailRows } from "@/components/dashboard-page/detail-rows"
import { DashboardToolbarButton } from "@/components/shared/dashboard-toolbar"
import { SelectedMenu, SelectedMenuRow } from "@/components/shared/mass-select"
import { NewRecordDropdown } from "@/components/shared/new-record-dropdown"
import { PanelCard } from "@/components/shared/panel-card"
import { SocialIcon } from "@/components/viral/social-icon"
import { MiddleHeading, PanelReopenButton } from "@/components/shared/three-panels"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { ErrorRow } from "@/components/ui/error-row"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LoadingRow } from "@/components/ui/loading-row"
import { TableCell } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { createResearchFn, deleteResearchFn, getIgResearchErrorMessage, loadResearchList, pinResearchFn } from "@/lib/api/content-app/ig-research"
import type { ProjectRow } from "@/lib/api/social/projects"
import { NO_PROJECT, TOOL_LABELS, type ToolSearch } from "@/lib/content-app/channel-tracker/tools-search"
import { readingWords, type IgReading, type ResearchRow } from "@/lib/content-app/ig-research"
import { useRememberedTableSort } from "@/lib/content-app/remembered-sort"
import { useAsyncAction } from "@/lib/hooks/use-async-action"
import { useClearSelectionOnListChange } from "@/lib/hooks/use-clear-selection"
import { useLastValue } from "@/lib/hooks/use-last-value"
import { useLoad } from "@/lib/hooks/use-load"
import { useSelection } from "@/lib/hooks/use-selection"
import { useListSearchNavigate, useOpenRecord } from "@/lib/nav/list-search"
import { useRememberedChoice } from "@/lib/remembered-choice"
import { postedDateText } from "@/lib/social/wording"
import { showErrorToast } from "@/lib/toast/error-toast"
import { cn } from "@/lib/utils"
import { formatCount } from "@/lib/viral/creators"
import { splitKeywords } from "@/lib/viral/instagram"

type Column = "name" | "project" | "keywords" | "found" | "fresh" | "searched"

/** Each column after the name is as wide as its figures, and comes in where it fits beside a name of 12 letters. */
const COLUMNS: ReadonlyArray<{ key: Exclude<Column, "name">; label: string; className: string }> = [
  { key: "project", label: "Project", className: "hidden md:hidden @2xl:table-cell" },
  // From a 1,024px middle: at 1440 it took the room "Sample: Desk workouts" needed (polish batch 11).
  { key: "keywords", label: "Keywords", className: "hidden md:hidden @5xl:table-cell" },
  { key: "found", label: "Found", className: "hidden md:hidden @lg:table-cell" },
  { key: "fresh", label: "New", className: "hidden md:hidden @xl:table-cell" },
  { key: "searched", label: "Last search", className: "hidden md:hidden @lg:table-cell" },
]
const ALL_COLUMNS: readonly Column[] = ["name", ...COLUMNS.map((column) => column.key)]
const sortStartsOn = (column: Column) => (column === "name" || column === "project" ? "asc" : "desc")

/** The list's read, kept between visits so coming back draws it at once. */
const LIST_READ = "content-ig-research-list"

/**
 * IG Research's list of research projects (`workspace/docs/ig-research.md`;
 * Tyler, 30 Nov 2026: "add a new dashboard that list projects. The flow would
 * be: Create project > enter keywords"). One click shows a research project
 * on the right, a double click opens it (`one-click-two-clicks.md`). New
 * project is the one primary button: a name, the keywords and the Content
 * project to file it under, and it starts reading at once.
 */
export function ResearchList({ search, projects, frame }: { search: ToolSearch & { q?: string; open?: string; project?: string }; projects: ProjectRow[]; frame: CrmFrame }) {
  const read = useLoad(loadResearchList, getIgResearchErrorMessage, { remember: LIST_READ })
  if (!read.data) {
    return frame({
      ids: [],
      middle: (
        <>
          <ListHeader tabs={<MiddleHeading icon={CameraIcon} label={TOOL_LABELS[search.tool]} />} search={null} massSelect={null} menuLabel="More for research projects" />
          {read.error ? <ErrorRow message={read.error} onRetry={read.retry} className="p-4" /> : <LoadingRow label="Reading your research projects" />}
        </>
      ),
      right: { label: "Research", showLabel: "Show the research project", content: <EmptyRecord title="Research project" icon={null} line="" loading hideLabel="Hide the research project" /> },
    })
  }
  return (
    <Researches
      rows={read.data.projects}
      reading={read.data.reading}
      onRows={(next) => read.setData((was) => (was ? { ...was, projects: next(was.projects) } : was))}
      search={search}
      projects={projects}
      frame={frame}
    />
  )
}

function Researches({
  rows: all,
  reading,
  onRows,
  search,
  projects,
  frame,
}: {
  rows: ResearchRow[]
  reading: IgReading
  onRows: (change: (rows: ResearchRow[]) => ResearchRow[]) => void
  search: ToolSearch & { q?: string; open?: string; project?: string }
  projects: ProjectRow[]
  frame: CrmFrame
}) {
  const navigate = useNavigate()
  const setListSearch = useListSearchNavigate()
  const setOpen = useOpenRecord()
  const q = search.q ?? ""
  const projectFilter = search.project
  const { sort, direction, toggleSort } = useRememberedTableSort<Column>("content-ig-research-list", ALL_COLUMNS, { sort: "searched", direction: "desc" }, sortStartsOn)
  const [massSelect, setMassSelect] = React.useState(false)
  const selection = useSelection()
  const [deleting, setDeleting] = React.useState<ResearchRow[] | null>(null)
  const closingDeleting = useLastValue(deleting)
  const shownDeleting = deleting ?? closingDeleting
  const [rightClick, setRightClick] = React.useState<{ id: string; x: number; y: number } | null>(null)
  const [run, busy] = useAsyncAction(getIgResearchErrorMessage)

  const rows = React.useMemo(() => {
    const needle = q.trim().toLowerCase()
    const sign = direction === "asc" ? 1 : -1
    const value = (row: ResearchRow): number | string => {
      if (sort === "name") return row.name.toLowerCase()
      if (sort === "project") return (row.contentProjectName ?? "").toLowerCase()
      if (sort === "keywords") return row.keywords
      if (sort === "found") return row.found
      if (sort === "fresh") return row.fresh
      return row.lastSearch ? Date.parse(row.lastSearch) : 0
    }
    const sorted = all
      .filter((row) => !projectFilter || (projectFilter === NO_PROJECT ? !row.contentProjectId : row.contentProjectId === projectFilter))
      .filter((row) => !needle || row.name.toLowerCase().includes(needle))
      .sort((a, b) => {
        const left = value(a)
        const right = value(b)
        const order = typeof left === "string" ? left.localeCompare(String(right)) : left - Number(right)
        return order * sign || a.name.localeCompare(b.name)
      })
    return pinnedFirst(sorted, (row) => row.pinned)
  }, [all, direction, projectFilter, q, sort])
  const ids = rows.map((row) => row.id)
  const openRow = all.find((row) => row.id === search.open) ?? null

  // The right panel is never empty: the first row opens while none of the list's is.
  const firstId = rows[0]?.id
  const openInList = Boolean(search.open && ids.includes(search.open))
  React.useEffect(() => {
    if (firstId && !openInList) setListSearch({ open: firstId })
  }, [firstId, openInList, setListSearch])
  const [pressedId, setPressedId] = React.useState<string>()
  const pick = (id: string) => {
    setPressedId(id)
    setOpen(id)
  }

  useClearSelectionOnListChange(selection.setSelected, `${q}|${projectFilter ?? ""}`)
  const selected = rows.filter((row) => selection.selected.has(row.id))
  const toggleMassSelect = (tickId?: string) => {
    if (massSelect) {
      selection.clear()
      setMassSelect(false)
      return
    }
    setMassSelect(true)
    if (tickId) selection.setSelected(new Set([tickId]))
  }

  const goTo = (id: string) => void navigate({ to: "/admin/projects", search: { tool: search.tool, research: id } })

  async function remove(list: ResearchRow[]) {
    const gone = new Set(list.map((row) => row.id))
    const ok = await run(async () => {
      await deleteResearchFn([...gone])
      onRows((current) => current.filter((row) => !gone.has(row.id)))
      selection.clear()
    })
    if (ok) setDeleting(null)
  }

  /** The row moves at once, and goes back if the save is refused. */
  function pin(row: ResearchRow) {
    const show = (pinned: boolean) => onRows((current) => current.map((each) => (each.id === row.id ? { ...each, pinned } : each)))
    show(!row.pinned)
    void run(async () => {
      try {
        await pinResearchFn(row.id, !row.pinned)
      } catch (error) {
        show(row.pinned)
        throw error
      }
    })
  }

  const actionsFor = (row: ResearchRow): RowMenuItem[] => [
    { label: "Open research project", icon: <FolderOpenIcon className="size-4" />, onSelect: () => goTo(row.id) },
    pinMenuItem(row.pinned, () => pin(row)),
    { label: "Delete", icon: <Trash2Icon className="size-4" />, destructive: true, onSelect: () => setDeleting([row]) },
  ]

  // The list's own dropdown: every project's research, the ones filed under none, or one project's.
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
    <>
      <ListHeader
        tabs={<MiddleHeading icon={CameraIcon} label={TOOL_LABELS[search.tool]} />}
        choices={
          <HeaderChoice>
            <ProjectFilterMenu value={projectFilter ?? ""} choices={projectChoices} onPick={(next) => setListSearch({ project: next || undefined, open: undefined })} />
          </HeaderChoice>
        }
        end={<PanelReopenButton side="right" label="Show the research project" />}
        selected={
          massSelect && selected.length ? (
            <SelectedMenu
              count={selected.length}
              busy={busy}
              onClear={selection.clear}
              pages={{}}
              main={(menu) => (
                <SelectedMenuRow
                  className="text-destructive"
                  onClick={() => {
                    menu.close()
                    setDeleting(selected)
                  }}
                >
                  <Trash2Icon className="size-4" />
                  Delete
                </SelectedMenuRow>
              )}
            />
          ) : null
        }
        menuLabel="More for research projects"
        search={{
          name: "ig-research-search",
          label: "Search research projects by name",
          placeholder: "Search research",
          value: q,
          onChange: (text) => setListSearch({ q: text.trim() ? text : undefined }),
        }}
        massSelect={{ on: massSelect, onToggle: () => toggleMassSelect() }}
        primary={<NewResearch projects={projects} onMade={goTo} />}
      />
      <EnterOnDoubleClick onEnter={goTo}>
        <CrmTable<Column>
          columns={[
            { key: "name", label: "Research", column: "main", className: "min-w-40" },
            ...COLUMNS.map(({ key, label, className }) => ({ key, label, column: "meta" as const, className: cn(TIGHT_COLUMN, className) })),
          ]}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          actions
          select={massSelect ? { noun: "research projects", disabled: ids.length === 0, checked: selection.selectAllState(ids), onToggle: () => selection.toggleVisible(ids) } : null}
          empty={
            rows.length > 0
              ? null
              : q || projectFilter
                ? "No research project matches that."
                : "No research projects yet. Press New project, name it and type its keywords, hashtags or @creators."
          }
        >
          {rows.map((row) => (
            <CrmTableRow
              key={row.id}
              open={row.id === search.open}
              label={row.name}
              tick={{ shown: massSelect, ticked: selection.selected.has(row.id), onToggle: () => selection.toggle(row.id) }}
              onOpen={() => pick(row.id)}
              cog={false}
              buttons={[pinRowButton(row.name, row.pinned, () => pin(row))]}
              onDelete={() => setDeleting([row])}
              onRightClick={(x, y) => setRightClick({ id: row.id, x, y })}
            >
              <MainCell name={row.name} line={row.sample ? "Sample" : (row.contentProjectName ?? "No project")}>
                {row.pinned ? <PinnedMark /> : null}
                <span hidden {...rowMark(row.id)} />
              </MainCell>
              {COLUMNS.map(({ key, className }) => (
                <TableCell key={key} column="mutedMeta" className={cn(TIGHT_COLUMN, "tabular-nums", className)}>
                  {key === "project"
                    ? (row.contentProjectName ?? "None")
                    : key === "keywords"
                      ? row.keywords.toLocaleString("en-US")
                      : key === "found"
                        ? formatCount(row.found)
                        : key === "fresh"
                          ? row.fresh
                            ? formatCount(row.fresh)
                            : "-"
                          : row.searching
                            ? "Reading now"
                            : row.lastSearch
                              ? postedDateText(new Date(row.lastSearch))
                              : "Not read yet"}
                </TableCell>
              ))}
            </CrmTableRow>
          ))}
        </CrmTable>
      </EnterOnDoubleClick>
      {rightClick ? (
        <CrmRowMenu
          key={`${rightClick.id}-${rightClick.x}-${rightClick.y}`}
          at={rightClick}
          massSelect={{ on: massSelect, onToggle: () => toggleMassSelect(!massSelect ? rightClick.id : undefined) }}
          items={(() => {
            const row = all.find((each) => each.id === rightClick.id)
            return row ? actionsFor(row) : []
          })()}
          onClose={() => setRightClick(null)}
        />
      ) : null}
    </>
  )

  return frame({
    ids,
    showMiddleFor: `${q}|${projectFilter ?? ""}`,
    showRightFor: pressedId && pressedId === search.open ? pressedId : undefined,
    middle,
    right: {
      label: "Research",
      showLabel: "Show the research project",
      content: openRow ? (
        <ResearchSummary key={openRow.id} row={openRow} reading={reading} onOpen={() => goTo(openRow.id)} />
      ) : (
        <EmptyRecord
          title="Research project"
          icon={<CameraIcon aria-hidden />}
          line={rows.length ? "Click a research project to see it here." : "Make a research project to see it here."}
          loading={Boolean(firstId)}
          hideLabel="Hide the research project"
        />
      ),
    },
    windows: (
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={shownDeleting && shownDeleting.length === 1 ? `Delete ${shownDeleting[0].name}?` : `Delete ${shownDeleting?.length ?? 0} research projects?`}
        description="Its keywords and what they found go. Ideas saved to a project's Vault from it stay there."
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => {
          if (deleting) void remove(deleting)
        }}
      />
    ),
  })
}

/** One research project on the right: what it reads, what it found, and Open at its foot. */
function ResearchSummary({ row, reading, onOpen }: { row: ResearchRow; reading: IgReading; onOpen: () => void }) {
  return (
    <RecordFrame
      avatar={<SocialIcon social="instagram" />}
      title={row.name}
      line={row.sample ? "Sample" : (row.contentProjectName ?? "No project")}
      hideLabel="Hide the research project"
      body={
        <div className="grid grid-cols-[minmax(0,1fr)]">
          <PanelCard icon={<SearchIcon />} storageId="ig-research-summary-finds" title="Found">
            <DetailRows>
              <DetailRow label="Reels and carousels" value={formatCount(row.found)} />
              <DetailRow label="New" value={formatCount(row.fresh)} />
              <DetailRow label="Keywords" value={row.keywords.toLocaleString("en-US")} />
              <DetailRow label="Last search" value={row.searching ? "Reading now" : row.lastSearch ? postedDateText(new Date(row.lastSearch)) : "Not read yet"} />
              <DetailRow label="Daily re-check" value={row.sample ? "Never, it is a sample" : row.paused ? "Paused" : "On"} />
            </DetailRows>
          </PanelCard>
          <PanelCard icon={<UsersIcon />} storageId="ig-research-summary-reading" title="Reading accounts">
            <DetailRows>
              <DetailRow label="Today" value={readingWords(reading)} />
            </DetailRows>
            <DetailNote>
              {reading.readers ? (
                "Every read counts the posts it showed a reading account. At the day's number it rests until midnight UTC."
              ) : (
                // A link, as the same words are inside a research project (polish batch 11).
                <>
                  Instagram shows its search to nobody signed out. Add a reading account under Instagram in{" "}
                  <Link to="/admin/settings/$tab" params={{ tab: "behaviour" }} className="font-medium text-foreground underline underline-offset-2">
                    Settings → Behaviour
                  </Link>
                  .
                </>
              )}
            </DetailNote>
          </PanelCard>
        </div>
      }
      footer={
        <>
          <FooterState>
            <span className="text-muted-foreground">{row.sample ? "Made-up posts" : (row.contentProjectName ?? "Filed under no project")}</span>
          </FooterState>
          <Button type="button" onClick={onOpen}>
            <FolderOpenIcon />
            Open research
          </Button>
        </>
      }
    />
  )
}

/** No project, as kept in storage. */
const NO_PICK = "none"

/**
 * New project (Tyler, 30 Nov 2026: "One window, searches on Create"): the
 * name, the keywords typed several at once, one a line or split by commas,
 * and the Content project to file it under, opening on the one picked last.
 * Create makes it, opens it and starts reading.
 */
function NewResearch({ projects, onMade }: { projects: ProjectRow[]; onMade: (id: string) => void }) {
  const [open, setOpen] = React.useState(false)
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
      submitLabel={busy ? "Making it…" : "Create project"}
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
