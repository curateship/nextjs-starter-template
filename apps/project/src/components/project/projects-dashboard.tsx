import * as React from "react"
import { useNavigate, useRouter } from "@tanstack/react-router"
import { ArchiveIcon, ArchiveRestoreIcon, CopyIcon, PinIcon, PinOffIcon, SettingsIcon } from "lucide-react"

import { ClientChoices } from "@/components/project/client-select"
import { DuplicateProjectView } from "@/components/project/duplicate-project"
import { NewProject } from "@/components/project/new-project"
import { PinButton } from "@/components/project/pin-button"
import { ProjectPaceMark } from "@/components/project/project-pace"
import { ProjectProgress } from "@/components/project/project-progress"
import { ProjectSettingsView } from "@/components/project/project-settings"
import { PersonAvatar, ProjectDot } from "@/components/project/task-bits"
import { DayCellMenu } from "@/components/project/task-cell-menus"
import { FilterRow } from "@/components/project/task-filter-popover"
import { TeamStart } from "@/components/project/team-start"
import { ViewDropdown } from "@/components/shared/clicked-dropdown"
import { FilterPopover } from "@/components/shared/filter-popover"
import type { ActionView, RecordAction } from "@/components/shared/record-footer"
import { ChoiceCell, LinkCell, NoneCell } from "@/components/shared/table-cells"
import { NoMatches } from "@/components/shared/three-panel/list-parts"
import { useRecordWork } from "@/components/shared/three-panel/record-actions"
import { type ListColumn, RecordsList, useRecordsList } from "@/components/shared/three-panel/records-list"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { WorkspacePanel } from "@/components/ui/resizable"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  archiveProject,
  saveProject,
  saveProjectClient,
  saveProjectLead,
  type ProjectListRow,
  type ProjectPage,
  type ProjectsPage,
} from "@/lib/api/project/projects"
import { starProject } from "@/lib/api/project/sorting"
import { changeOneAtATime } from "@/lib/bulk-change"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { useListSearchNavigate, useListSort } from "@/lib/nav/list-search"
import { clientChoices, matchesClient, NO_CLIENT_FILTER } from "@/lib/project/clients"
import { dayLabel } from "@/lib/project/days"
import { getProjectErrorMessage } from "@/lib/project/errors"
import { PROJECT_FOLDS_KEY } from "@/lib/project/panel-keys"
import { countLate, projectPace } from "@/lib/project/project-pace"
import { type ProjectsFilter, type ProjectsList, type ProjectsSort, useRememberedProjectsFilter } from "@/lib/project/projects-filter"
import { TeamScope } from "@/lib/project/team-scope"
import { useFoldedHeadings } from "@/lib/project/use-folded-headings"
import { useListPage } from "@/lib/project/use-list-page"
import { cn } from "@/lib/utils"

const USUAL = { sort: "name", direction: "asc" } as const

const openTasks = (row: ProjectListRow) => row.counts.todo + row.counts.doing + row.counts.stuck

/** Sorting by status puts Behind first, then the most late tasks; a "Just me" list has no status and goes last. */
const PACE_RANK = { behind: 3, slowing: 2, on_track: 1 } as const

/** The status from late tasks, counted on the reader's own clock. */
function paceOf(row: ProjectListRow) {
  if (row.personal) return null
  const late = countLate(row.dated)
  return { late, pace: projectPace(late, row) }
}

function paceRank(row: ProjectListRow) {
  const pace = paceOf(row)
  return pace ? PACE_RANK[pace.pace] * 1000 + pace.late : 0
}

const ALL = "all"

/**
 * The names offered and the one to show as picked. A pick spelled with other
 * capitals shows as the name in the list; one no project has any more (a
 * remembered filter or a pasted link) is added, so the choice never reads
 * blank and can still be cleared.
 */
function choicesWith(names: readonly string[], picked: string | undefined) {
  if (!picked || picked === NO_CLIENT_FILTER) return { names, value: picked ?? ALL }
  const known = names.find((name) => matchesClient(name, picked))
  return known ? { names, value: known } : { names: [...names, picked], value: picked }
}

/** A to Z, with the ones that have none last whichever way the list goes. */
function compareNames(a: string | null, b: string | null, sign = 1) {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a.localeCompare(b, undefined, { sensitivity: "base" }) * sign
}

function compare(sort: ProjectsSort, a: ProjectListRow, b: ProjectListRow, sign: number) {
  switch (sort) {
    case "team":
      return compareNames(a.team.name, b.team.name, sign)
    case "client":
      return compareNames(a.client, b.client, sign)
    case "category":
      return compareNames(a.category, b.category, sign)
    case "due":
      return compareNames(a.dueDate, b.dueDate, sign)
    case "lead":
      return compareNames(a.lead?.name ?? null, b.lead?.name ?? null, sign)
    case "progress": {
      const done = (row: ProjectListRow) => row.counts.done / Math.max(1, openTasks(row) + row.counts.done)
      return (done(a) - done(b)) * sign
    }
    case "status":
      return (paceRank(a) - paceRank(b)) * sign
    case "open":
      return (openTasks(a) - openTasks(b)) * sign
    default:
      return a.name.localeCompare(b.name) * sign
  }
}

const NARROW = "hidden md:hidden @xl:table-cell"
const WIDE = "hidden md:hidden @3xl:table-cell"

/**
 * The Projects dashboard, one list the full width of the page: a row opens its
 * project's own page. Drawn with the shell's list since 1 Jan 2027. Making,
 * copying, changing and archiving projects are the site admin's alone (Tyler,
 * 16 Oct 2026: "only I create projects"), so employees get the list to read
 * and open, with pins. See `workspace/docs/projects-and-tasks.md`.
 */
export function ProjectsDashboard(props: {
  page: ProjectsPage
  /** The project whose settings are open (`?settings=<id>`), loaded by the route. */
  settings: ProjectPage | null
  /** Filter's choices, kept in the address and remembered by this browser. */
  filter: ProjectsFilter
  /** The search, the tab, the sort and the page, kept in the address. */
  list: ProjectsList
  /** Changes some of Filter; an undefined value clears that one. */
  onFilter: (patch: ProjectsFilter) => void
  /** Opens a project's settings, or shuts them with null; done once they have loaded. */
  onSettings: (projectId: string | null) => Promise<void>
}) {
  const { page } = props
  if (page.siteAdmin ? page.teams.length === 0 : !page.team) return <TeamStart />
  return <ProjectsTable {...props} />
}

function ProjectsTable({
  page: { projects, siteAdmin, teams, teamFilter },
  settings,
  filter,
  list: search,
  onFilter,
  onSettings,
}: React.ComponentProps<typeof ProjectsDashboard>) {
  const navigate = useNavigate()
  const router = useRouter()
  const setListSearch = useListSearchNavigate()
  useRememberedProjectsFilter(filter, onFilter)
  const { client, category } = filter
  const byClient = filter.group === "client"
  const archived = search.tab === "archived"
  const q = search.q ?? ""
  const sort: ProjectsSort = search.sort ?? USUAL.sort
  const direction = search.direction ?? "asc"
  const toggleSort = useListSort<ProjectsSort>({ sort, direction })
  const pick = (patch: ProjectsFilter) => onFilter(patch)
  // Grouping is not a filter, so it adds nothing to the count.
  const filterCount = [teamFilter, client, category].filter(Boolean).length
  const clearFilter = { team: undefined, client: undefined, category: undefined, group: undefined }

  // One list of each for the whole site, matched as client names are.
  const clients = React.useMemo(() => clientChoices(projects.map((row) => row.client)), [projects])
  const categories = React.useMemo(() => clientChoices(projects.map((row) => row.category)), [projects])
  const clientChoice = choicesWith(clients, client)
  const categoryChoice = choicesWith(categories, category)

  const found = React.useMemo(() => {
    const sign = direction === "asc" ? 1 : -1
    const words = q.trim().toLowerCase()
    return projects
      .filter(
        (row) =>
          row.archived === archived &&
          (!words || row.name.toLowerCase().includes(words) || (row.client ?? "").toLowerCase().includes(words)) &&
          (!client || matchesClient(row.client, client)) &&
          (!category || matchesClient(row.category, category))
      )
      .sort((a, b) => {
        // Grouped by client, the groups come first, then pinned projects inside each.
        const byGroup = byClient ? compareNames(a.client, b.client) : 0
        if (byGroup) return byGroup
        // Pinned projects come first whatever the sort, as each person's own shortcut.
        if (a.starred !== b.starred) return a.starred ? -1 : 1
        return compare(sort, a, b, sign) || a.name.localeCompare(b.name)
      })
  }, [archived, byClient, category, client, direction, projects, q, sort])
  const { rows, pager } = useListPage(found, search)

  const groups = React.useMemo(
    () =>
      byClient
        ? [...new Set(rows.map((row) => row.client))].map((name) => ({
            key: name ?? NO_CLIENT_FILTER,
            label: name ?? "No client",
            has: (row: ProjectListRow) => row.client === name,
          }))
        : undefined,
    [byClient, rows]
  )
  const folds = useFoldedHeadings(PROJECT_FOLDS_KEY)

  const work = useRecordWork({ describeError: getProjectErrorMessage, refresh: () => router.invalidate() })
  // The team filter too: ticks on another team's rows would be archived unseen.
  const filterKey = `${archived}|${q}|${client}|${category}|${teamFilter}`
  const state = useRecordsList({
    noun: { one: "project", many: "projects" },
    rows,
    // A row opens a page of its own, so none opens by itself.
    shownIds: [],
    // A "Just me" list can't be archived, so it can't be ticked either.
    tickable: rows.filter((row) => !row.personal).map((row) => row.id),
    openId: undefined,
    filterKey,
    listKey: `${filterKey}|${byClient}|${sort}|${direction}|${pager?.page}`,
    work,
    describeError: getProjectErrorMessage,
  })

  const archive = (ids: string[]) =>
    state.changeMany(ids, () => changeOneAtATime(ids, (id) => archiveProject(id, !archived), getProjectErrorMessage), {
      could: archived ? "could not be brought back" : "could not be archived",
    })
  const archiveAction = (act: () => void): RecordAction => ({
    tick: "archive",
    label: archived ? "Bring back" : "Archive",
    icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
    act,
  })

  /** Everything that can be done to a project from its row: its buttons and its right-click both read this. */
  const actionsOf = (row: ProjectListRow): RecordAction[] => [
    {
      tick: "pin",
      label: row.starred ? "Unpin" : "Pin to top",
      icon: row.starred ? PinOffIcon : PinIcon,
      act: () => work.act(row.id, () => starProject(row.id, !row.starred)),
    },
    ...(siteAdmin && !row.personal
      ? [
          { tick: "settings", label: "Settings", icon: SettingsIcon, act: () => void onSettings(row.id) },
          {
            tick: "copy",
            label: "Duplicate",
            icon: CopyIcon,
            view: (view: ActionView) => <DuplicateProjectView project={row} {...view} />,
          },
          archiveAction(() => void work.run(() => archive([row.id]))),
        ]
      : []),
  ]
  const canChange = (row: ProjectListRow) => siteAdmin && !row.personal && !row.archived

  /** A client or category in its cell, picked from the names in use or typed new. */
  const nameCell = (row: ProjectListRow, kind: "client" | "category") => {
    const name = row[kind]
    const words = name ? <span className="block max-w-40 truncate">{name}</span> : row.personal ? null : <NoneCell />
    if (!canChange(row)) return words
    return (
      <NameCell
        label={`${kind === "client" ? "Client" : "Category"} of ${row.name}: ${name ?? "none"}. Change it`}
        kind={kind}
        name={name}
        names={kind === "client" ? clients : categories}
        onPick={(next) =>
          void work.saves(row.id, () =>
            kind === "client" ? saveProjectClient(row.id, next) : saveProject({ projectId: row.id, category: next })
          )
        }
      >
        {words}
      </NameCell>
    )
  }

  const columns: ListColumn<ProjectListRow, ProjectsSort>[] = [
    // The site admin sees every team's projects, so each row names its team.
    ...(teams.length
      ? [
          {
            key: "team" as const,
            label: "Team",
            className: WIDE,
            cell: (row: ProjectListRow) => (
              <LinkCell to="/teams/$teamId" params={{ teamId: row.team.id }}>
                {row.team.name}
              </LinkCell>
            ),
          },
        ]
      : []),
    { key: "client", label: "Client", className: WIDE, cell: (row) => nameCell(row, "client") },
    // These two start hidden; the ⋮ at the end of the headings shows them (`arranged-project.tsx`).
    { key: "category", label: "Category", className: WIDE, cell: (row) => nameCell(row, "category") },
    {
      key: "due",
      label: "Due date",
      className: WIDE,
      cell: (row) => {
        const day = row.dueDate ? dayLabel(row.dueDate) : row.personal ? null : <NoneCell />
        if (!canChange(row)) return day
        return (
          <DayCellMenu
            label={`Due date of ${row.name}: ${row.dueDate ? dayLabel(row.dueDate) : "none"}. Change it`}
            day={row.dueDate}
            clearLabel="No due date"
            disabled={work.busy}
            onPick={(dueDate) => void work.saves(row.id, () => saveProject({ projectId: row.id, dueDate }))}
          >
            {day}
          </DayCellMenu>
        )
      },
    },
    { key: "progress", label: "Progress", className: NARROW, cell: (row) => <ProjectProgress counts={row.counts} /> },
    {
      key: "status",
      label: "Status",
      cell: (row) => {
        const pace = paceOf(row)
        return pace ? <ProjectPaceMark pace={pace.pace} late={pace.late} className="text-foreground" /> : null
      },
    },
    { key: "lead", label: "Lead", className: WIDE, cell: (row) => <LeadCell row={row} canChange={canChange(row)} onPick={(userId) => work.saves(row.id, () => saveProjectLead(row.id, userId))} /> },
    { key: "open", label: "Open tasks", className: NARROW, cell: (row) => <span className="tabular-nums">{openTasks(row)}</span> },
  ]

  const counts = {
    active: projects.filter((row) => !row.archived).length,
    archived: projects.filter((row) => row.archived).length,
  }
  const clearAll = () => {
    setListSearch({ ...clearFilter, q: undefined, page: undefined })
  }

  return (
    <>
      <WorkspacePanel
        // A pinned row is yellow, so the pins at the top read as a group (Tyler, 19 Oct 2026).
        className="min-h-96 flex-1 [&_tr:has([data-pinned])]:bg-amber-50 [&_tr:has([data-pinned])]:hover:bg-amber-100/70 dark:[&_tr:has([data-pinned])]:bg-amber-500/10 dark:[&_tr:has([data-pinned])]:hover:bg-amber-500/15"
      >
        <RecordsList<ProjectListRow, ProjectsSort>
          name="project-projects"
          list={{ ...state, open: (projectId) => void navigate({ to: "/projects/$projectId", params: { projectId } }) }}
          rows={rows}
          tabs={
            <Tabs value={archived ? "archived" : "active"} onValueChange={(tab) => setListSearch({ tab: tab === "archived" ? tab : undefined, page: undefined })}>
              <TabsList>
                <TabsTrigger value="active">
                  Active <TabsCount>{counts.active}</TabsCount>
                </TabsTrigger>
                <TabsTrigger value="archived">
                  Archived <TabsCount>{counts.archived}</TabsCount>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          }
          search={{ value: q, label: "Search projects by name or client" }}
          // Team, Client and Category sit in one Filter, as on the other dashboards (Tyler, 16 Nov 2026:
          // "change the 2 dropdown into a filter instead"). Shown while there is something to pick or
          // something is still set, so it can be turned off.
          filter={
            teams.length || clients.length || categories.length || filterCount || byClient ? (
              <FilterPopover contentClassName="w-72" count={filterCount} onClear={() => onFilter(clearFilter)} save={null}>
                <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
                  {teams.length ? (
                    <PickFilter
                      id="projects-filter-team"
                      label="Team"
                      value={teamFilter ?? ALL}
                      options={[{ value: ALL, label: "All teams" }, ...teams.map((team) => ({ value: team.id, label: team.name }))]}
                      onPick={(team) => pick({ team })}
                    />
                  ) : null}
                  {clients.length || client ? (
                    <PickFilter
                      id="projects-filter-client"
                      label="Client"
                      value={clientChoice.value}
                      options={[
                        { value: ALL, label: "All clients" },
                        ...clientChoice.names.map((name) => ({ value: name, label: name })),
                        { value: NO_CLIENT_FILTER, label: "No client" },
                      ]}
                      onPick={(next) => pick({ client: next })}
                    />
                  ) : null}
                  {/* Tyler, 2 Nov 2026: "Add category selection and creation for projects and add the filter dropdown". */}
                  {categories.length || category ? (
                    <PickFilter
                      id="projects-filter-category"
                      label="Category"
                      value={categoryChoice.value}
                      options={[
                        { value: ALL, label: "All categories" },
                        ...categoryChoice.names.map((name) => ({ value: name, label: name })),
                        { value: NO_CLIENT_FILTER, label: "No category" },
                      ]}
                      onPick={(next) => pick({ category: next })}
                    />
                  ) : null}
                </div>
                {/* Group by client is Filter's Group row, as on the task dashboards. */}
                {clients.length || byClient ? (
                  <>
                    <Separator className="-mx-3 w-auto" />
                    <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3">
                      <PickFilter
                        id="projects-filter-group"
                        label="Group"
                        value={byClient ? "client" : ALL}
                        options={[
                          { value: ALL, label: "No grouping" },
                          { value: "client", label: "By client" },
                        ]}
                        onPick={(group) => pick({ group: group ? "client" : undefined })}
                      />
                    </div>
                  </>
                ) : null}
              </FilterPopover>
            ) : null
          }
          primary={siteAdmin ? <NewProject teams={teams} startTeamId={teamFilter} /> : null}
          main={{
            label: "Project",
            key: "name",
            cell: (row) => ({
              name: row.name,
              lead: (
                <span data-pinned={row.starred ? "" : undefined} className="flex">
                  <ProjectDot color={row.color} />
                </span>
              ),
              children: <PinButton project={row} size="icon-xs" />,
            }),
          }}
          columns={columns}
          sort={sort}
          direction={direction}
          onSort={toggleSort}
          usualSort={USUAL}
          groups={groups}
          folds={folds}
          actions={actionsOf}
          bulk={siteAdmin ? { actions: [archiveAction(() => void work.run(() => archive(state.ticked)))] } : null}
          empty={
            q || filterCount ? (
              <NoMatches words={q} noun="projects" onClear={clearAll} />
            ) : archived ? (
              "No archived projects."
            ) : siteAdmin ? (
              "No projects yet. Make one with New project."
            ) : (
              "You aren't on any projects yet. The site admin adds you to them."
            )
          }
          pager={pager}
        />
      </WorkspacePanel>
      {settings ? (
        // The same rows as the ⋮ on the project's page, over the table (Tyler, 19 Oct 2026).
        <TeamScope teamId={settings.project.teamId}>
          <ViewDropdown
            key={settings.project.id}
            label={`${settings.project.name} settings`}
            onClose={() => void onSettings(null)}
            view={() => <ProjectSettingsView page={settings} />}
          />
        </TeamScope>
      ) : null}
    </>
  )
}

/** One row of Filter. "All" clears it. */
function PickFilter({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string
  label: string
  value: string
  options: { value: string; label: string }[]
  onPick: (value: string | undefined) => void
}) {
  return (
    <FilterRow id={id} label={label}>
      <Select value={value} onValueChange={(next) => onPick(next === ALL ? undefined : next)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}

function NameCell({
  label,
  kind,
  name,
  names,
  onPick,
  children,
}: {
  label: string
  kind: "client" | "category"
  name: string | null
  names: string[]
  onPick: (name: string | null) => void
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "-mx-1.5 flex min-h-7 max-w-[calc(100%+0.75rem)] cursor-pointer items-center rounded-md px-1.5 text-left hover:bg-muted aria-expanded:bg-muted",
            focusRingInset
          )}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-auto gap-0 p-0">
        <ClientChoices
          kind={kind}
          value={name}
          names={names}
          onPick={(next) => {
            setOpen(false)
            if (next !== name) onPick(next)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

const NO_LEAD = "none"

/** The lead, picked from the people on the project: nobody else can lead it. */
function LeadCell({ row, canChange, onPick }: { row: ProjectListRow; canChange: boolean; onPick: (userId: string | null) => Promise<unknown> }) {
  const draw = (person: { name: string; avatarUrl: string } | null | undefined) =>
    person ? (
      <span className="flex min-w-0 items-center gap-2">
        <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} />
        <span className="truncate">{person.name}</span>
      </span>
    ) : row.personal ? null : (
      <NoneCell />
    )
  if (!canChange) return draw(row.lead)
  return (
    <ChoiceCell
      label={`Lead of ${row.name}: ${row.lead?.name ?? "none"}. Change it`}
      value={row.lead?.id ?? NO_LEAD}
      empty={row.people.length ? undefined : "Nobody is on this project yet."}
      options={
        row.people.length
          ? [{ value: NO_LEAD, label: "No lead" }, ...row.people.map((person) => ({ value: person.id, label: draw(person) }))]
          : []
      }
      onPick={(next) => onPick(next === NO_LEAD ? null : next)}
    >
      {(shown) => draw(shown === row.lead?.id ? row.lead : row.people.find((person) => person.id === shown))}
    </ChoiceCell>
  )
}
